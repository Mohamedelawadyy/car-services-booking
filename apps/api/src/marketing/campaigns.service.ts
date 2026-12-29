import { Injectable } from '@nestjs/common';
import type { StaffActor } from '../access/auth.js';
import { AuditService } from '../audit/audit.service.js';
import { badRequest, conflict, notFound } from '../common/errors.js';
import { addDays, atLocal, localDay } from '../common/time.js';
import { v7 as uuid } from '../common/uuid.js';
import { type CallOutcome, type Campaign, Prisma } from '../generated/prisma/client.js';
import type { NotificationKind } from '../notifications/notify.js';
import type { Db } from '../prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { isActive, requireFeature } from '../settings/features.js';
import { DueService } from '../vehicles/due.service.js';
import { type Audience, audienceSchema, findPeople, type Person } from './audience.js';

/** On screen. The export has everyone. */
const SHOWN = 200;
const BATCH = 1000;
/** A visit counts for a message only if it was booked this soon after it. */
const COUNTS_FOR_DAYS = 30;

export interface NewCampaign {
  name: string;
  audience: Audience;
  titleAr: string;
  titleEn: string;
  bodyAr: string;
  bodyEn: string;
  serviceId: string | null;
  offerPercent: number | null;
  offerDays: number;
  repeats: boolean;
  repeatDays: number;
  quietDays: number;
}

interface Result {
  campaignId: string;
  sent: number;
  read: number;
  booked: number;
  revenue: number;
  offersUsed: number;
}

/** Choosing customers and reaching them, by message or by phone. */
@Injectable()
export class CampaignsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly due: DueService,
  ) {}

  /** The list to call, and how many of them a message would reach. */
  async preview({ access }: StaffActor, audience: Audience, quietDays: number) {
    access.require('customers.follow_up', null);
    await requireFeature(this.prisma, 'campaigns');
    const people = await findPeople(this.prisma, this.due, audience);
    return { ...countPeople(people, quietDays), people: people.slice(0, SHOWN) };
  }

  /** Names and phones leave the system here, so the log keeps who took them. */
  async export({ access, staff }: StaffActor, audience: Audience) {
    access.require('customers.follow_up', null);
    await requireFeature(this.prisma, 'campaigns');
    const people = await findPeople(this.prisma, this.due, audience);
    await this.audit.log(this.prisma, {
      staffId: staff.id,
      action: 'customers.exported',
      entity: 'customer',
      details: { count: people.length, audience: json(audience) },
    });
    return people;
  }

  async recordCall(
    { access, staff }: StaffActor,
    customerId: string,
    outcome: CallOutcome,
    note: string,
  ) {
    access.require('customers.follow_up', null);
    const customer = await this.prisma.customer.findFirst({
      where: { id: customerId, deletedAt: null },
    });
    if (!customer) throw notFound('Customer');
    await this.prisma.customerCall.create({
      data: { customerId, staffId: staff.id, outcome, note },
    });
  }

  async list({ access }: StaffActor) {
    access.require('campaigns.manage', null);
    const rows = await this.prisma.campaign.findMany({
      include: { service: true, createdBy: true },
      orderBy: { id: 'desc' },
      take: 200,
    });
    const results = await this.results(rows.map((r) => r.id));
    return rows.map(({ service, createdBy, ...campaign }) => ({
      ...view(campaign),
      service: service && { id: service.id, nameAr: service.nameAr, nameEn: service.nameEn },
      createdBy: createdBy.name,
      results: results.get(campaign.id) ?? { sent: 0, read: 0, booked: 0, revenue: 0, offersUsed: 0 },
    }));
  }

  async create(actor: StaffActor, input: NewCampaign) {
    actor.access.require('campaigns.manage', null);
    return this.prisma.$transaction(async (tx) => {
      await requireFeature(tx, 'campaigns');
      if (input.serviceId) {
        const service = await tx.service.findUnique({ where: { id: input.serviceId } });
        if (!service?.visible) throw badRequest('unknown_service', 'This service is not available');
      }
      const campaign = await tx.campaign.create({
        data: { ...input, audience: json(input.audience), createdById: actor.staff.id },
      });
      await this.log(tx, actor, 'campaign.created', campaign);
      return { id: campaign.id };
    });
  }

  /** Sends it once, or starts sending to everyone who comes to match. */
  async start(actor: StaffActor, id: string) {
    actor.access.require('campaigns.manage', null);
    return this.prisma.$transaction(
      async (tx) => {
        await requireFeature(tx, 'campaigns');
        await lockSending(tx);
        const campaign = await tx.campaign.findUnique({ where: { id } });
        if (!campaign) throw notFound('Campaign');
        if (campaign.status !== 'DRAFT') throw conflict('already_sent', 'This was sent before');
        const sent = await this.send(tx, campaign);
        // An empty message round would close the campaign for nothing.
        if (sent === 0 && !campaign.repeats) {
          throw conflict('nobody_to_reach', 'No customer would get this message');
        }
        const now = new Date();
        await tx.campaign.update({
          where: { id },
          data: campaign.repeats
            ? { status: 'RUNNING', startedAt: now }
            : { status: 'ENDED', startedAt: now, endedAt: now },
        });
        await this.log(tx, actor, 'campaign.started', campaign, { sent });
        return { sent };
      },
      { timeout: 60_000 },
    );
  }

  /** Offers that went out stay valid: the customer was promised them. */
  async stop(actor: StaffActor, id: string) {
    actor.access.require('campaigns.manage', null);
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.campaign.updateMany({
        where: { id, status: 'RUNNING' },
        data: { status: 'ENDED', endedAt: new Date() },
      });
      if (count === 0) throw conflict('not_running', 'This is not running');
      await this.log(tx, actor, 'campaign.stopped', { id });
    });
  }

  /** Only a draft. What was sent stays on record. */
  async remove(actor: StaffActor, id: string) {
    actor.access.require('campaigns.manage', null);
    const { count } = await this.prisma.campaign.deleteMany({ where: { id, status: 'DRAFT' } });
    if (count === 0) throw conflict('already_sent', 'This was sent before');
  }

  /** The next round of every campaign that repeats. */
  async sendRepeating(): Promise<void> {
    if (!(await isActive(this.prisma, 'campaigns'))) return;
    const running = await this.prisma.campaign.findMany({ where: { status: 'RUNNING' } });
    for (const { id } of running) {
      await this.prisma.$transaction(
        async (tx) => {
          await lockSending(tx);
          const campaign = await tx.campaign.findFirst({ where: { id, status: 'RUNNING' } });
          if (campaign) await this.send(tx, campaign);
        },
        { timeout: 60_000 },
      );
    }
  }

  private async send(tx: Db, campaign: Campaign): Promise<number> {
    const audience = audienceSchema.parse(campaign.audience);
    let people = (await findPeople(tx, this.due, audience)).filter((p) =>
      wouldGet(p, campaign.quietDays),
    );
    if (campaign.repeats) {
      const before = await tx.campaignRecipient.findMany({
        where: {
          campaignId: campaign.id,
          sentAt: { gte: atLocal(addDays(localDay(new Date()), -campaign.repeatDays), 0) },
        },
        select: { customerId: true },
      });
      const had = new Set(before.map((r) => r.customerId));
      people = people.filter((p) => !had.has(p.id));
    }
    const { titleAr, titleEn, bodyAr, bodyEn, serviceId, offerPercent } = campaign;
    // To the end of that day, as anyone would read it.
    const offerEndsAt = offerPercent
      ? atLocal(addDays(localDay(new Date()), campaign.offerDays + 1), 0)
      : null;
    const data = {
      titleAr,
      titleEn,
      bodyAr,
      bodyEn,
      serviceId,
      offerPercent,
      offerEndsAt: offerEndsAt?.toISOString() ?? null,
    };
    const kind: NotificationKind = 'CAMPAIGN';
    for (let i = 0; i < people.length; i += BATCH) {
      const batch = people.slice(i, i + BATCH).map((p) => ({ customerId: p.id, notice: uuid() }));
      await tx.notification.createMany({
        data: batch.map(({ customerId, notice }) => ({ id: notice, customerId, kind, data })),
      });
      await tx.campaignRecipient.createMany({
        data: batch.map(({ customerId, notice }) => ({
          campaignId: campaign.id,
          customerId,
          notificationId: notice,
          offerEndsAt,
        })),
      });
    }
    return people.length;
  }

  private async results(ids: string[]): Promise<Map<string, Omit<Result, 'campaignId'>>> {
    if (ids.length === 0) return new Map();
    const rows = await this.prisma.$queryRaw<Result[]>`
      SELECT r.campaign_id AS "campaignId", count(*)::int AS sent, count(n.read_at)::int AS read,
        max(v.booked)::int AS booked, max(v.revenue)::float AS revenue,
        max(v.offers)::int AS "offersUsed"
      FROM campaign_recipients r
        LEFT JOIN notifications n ON n.id = r.notification_id
        CROSS JOIN LATERAL (
          SELECT count(DISTINCT b.customer_id) AS booked, coalesce(sum(i.total), 0) AS revenue,
            count(*) FILTER (WHERE b.offer_id IN (
              SELECT id FROM campaign_recipients WHERE campaign_id = r.campaign_id)) AS offers
          FROM bookings b
            LEFT JOIN work_orders w ON w.booking_id = b.id LEFT JOIN invoices i ON i.work_order_id = w.id
          WHERE b.status NOT IN ('CANCELLED', 'NO_SHOW') AND EXISTS (
            SELECT 1 FROM campaign_recipients q
            WHERE q.campaign_id = r.campaign_id AND q.customer_id = b.customer_id
              AND b.created_at BETWEEN q.sent_at AND q.sent_at + make_interval(days => ${COUNTS_FOR_DAYS}::int))
        ) v
      WHERE r.campaign_id = ANY(${ids}::uuid[])
      GROUP BY r.campaign_id`;
    return new Map(rows.map(({ campaignId, ...result }) => [campaignId, result]));
  }

  private log(
    tx: Db,
    { staff }: StaffActor,
    action: string,
    campaign: { id: string; name?: string },
    details: Prisma.InputJsonObject = {},
  ) {
    return this.audit.log(tx, {
      staffId: staff.id,
      action,
      entity: 'campaign',
      entityId: campaign.id,
      details: { ...(campaign.name ? { name: campaign.name } : {}), ...details },
    });
  }
}

/** One round at a time, so two campaigns never reach a person on the same day by accident. */
const lockSending = (tx: Db) =>
  tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended('campaigns', 0))::text`;

const isQuiet = ({ lastMessageAt }: Person, quietDays: number): boolean =>
  lastMessageAt === null || lastMessageAt < new Date(Date.now() - quietDays * 86_400_000);

const wouldGet = (person: Person, quietDays: number): boolean =>
  person.agreed && person.inApp && isQuiet(person, quietDays);

/** Each person is counted for the first thing that stops the message. */
function countPeople(people: Person[], quietDays: number) {
  const agreed = people.filter((p) => p.agreed);
  const inApp = agreed.filter((p) => p.inApp);
  return {
    total: people.length,
    reachable: inApp.filter((p) => isQuiet(p, quietDays)).length,
    notAgreed: people.length - agreed.length,
    notInApp: agreed.length - inApp.length,
    tooSoon: inApp.filter((p) => !isQuiet(p, quietDays)).length,
  };
}

const json = (audience: Audience) => audience as Prisma.InputJsonObject;

const view = (campaign: Campaign) => ({
  id: campaign.id,
  name: campaign.name,
  audience: campaign.audience,
  titleAr: campaign.titleAr,
  titleEn: campaign.titleEn,
  bodyAr: campaign.bodyAr,
  bodyEn: campaign.bodyEn,
  offerPercent: campaign.offerPercent,
  offerDays: campaign.offerDays,
  repeats: campaign.repeats,
  repeatDays: campaign.repeatDays,
  quietDays: campaign.quietDays,
  status: campaign.status,
  createdAt: campaign.createdAt,
  startedAt: campaign.startedAt,
  endedAt: campaign.endedAt,
});
