import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import { addDays, atLocal, fromDateColumn, localDay, toDateColumn } from '../common/time.js';
import { CampaignsService } from '../marketing/campaigns.service.js';
import { doneSince } from '../marketing/audience.js';
import { RecallsService } from '../recalls/recalls.service.js';
import { activeFeatures } from '../settings/features.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { DueService } from '../vehicles/due.service.js';
import { notify } from './notify.js';

const EVERY_MS = 5 * 60_000;
const PAGE = 200;
/** Offers come when people are awake. */
const OFFERS_FROM = 10 * 60;
const OFFERS_TO = 20 * 60;
/** A center that switches this on does not remind anyone of last year's work. */
const FOLLOW_UP_WINDOW_DAYS = 14;
const DOCUMENT_DAYS = [7, 30];

/**
 * Runs every few minutes. Each reminder has a key of its own, so running it
 * again, or on several servers, sends nothing twice.
 */
@Injectable()
export class JobsService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(JobsService.name);
  private timer?: NodeJS.Timeout;

  constructor(
    private readonly prisma: PrismaService,
    private readonly due: DueService,
    private readonly recalls: RecallsService,
    private readonly campaigns: CampaignsService,
  ) {}

  onApplicationBootstrap() {
    this.timer = setInterval(() => {
      this.run().catch((error: unknown) => this.logger.error(error));
    }, EVERY_MS);
    this.timer.unref();
  }

  onModuleDestroy() {
    clearInterval(this.timer);
  }

  async run(): Promise<void> {
    await this.escalateTickets();
    await this.remindOfBookings();
    await this.remindOfServices();
    const features = await activeFeatures(this.prisma);
    if (features.includes('declined_follow_up')) await this.remindOfDeclinedWork();
    if (features.includes('documents')) await this.remindOfDocuments();
    await this.recalls.tellOwners();
    const now = new Date();
    const today = localDay(now);
    if (now >= atLocal(today, OFFERS_FROM) && now < atLocal(today, OFFERS_TO)) {
      await this.campaigns.sendRepeating();
    }
  }

  /**
   * Once for a visit, when the car is still theirs, has no open booking, and
   * the same part or service was not done since.
   */
  private async remindOfDeclinedWork() {
    const { followUpDays } = await this.prisma.businessSettings.findUniqueOrThrow({
      where: { id: 1 },
    });
    const today = localDay(new Date());
    const to = atLocal(addDays(today, 1 - followUpDays), 0);
    const from = atLocal(addDays(today, 1 - followUpDays - FOLLOW_UP_WINDOW_DAYS), 0);
    const rows = await this.prisma.$queryRaw<
      { bookingId: string; customerId: string; plate: string; itemsAr: string; itemsEn: string }[]
    >`
      SELECT b.id AS "bookingId", b.customer_id AS "customerId", v.plate,
        string_agg(coalesce(p.name_ar, s.name_ar, i.description), '، ' ORDER BY i.id) AS "itemsAr",
        string_agg(coalesce(p.name_en, s.name_en, i.description), ', ' ORDER BY i.id) AS "itemsEn"
      FROM work_order_items i
        JOIN work_orders w ON w.id = i.work_order_id JOIN bookings b ON b.id = w.booking_id
        JOIN vehicles v ON v.id = b.vehicle_id
        JOIN vehicle_owners o ON o.vehicle_id = v.id AND o."to" IS NULL AND o.customer_id = b.customer_id
        LEFT JOIN parts p ON p.id = i.part_id LEFT JOIN services s ON s.id = i.service_id
      WHERE i.approval = 'REJECTED' AND i.decided_at >= ${from} AND i.decided_at < ${to}
        AND b.status = 'DELIVERED'
        AND NOT EXISTS (SELECT 1 FROM bookings x WHERE x.vehicle_id = v.id
          AND x.status IN ('CONFIRMED', 'ARRIVED', 'IN_SERVICE', 'AWAITING_APPROVAL', 'READY'))
        AND NOT ${doneSince}
      GROUP BY b.id, v.plate`;
    for (const { customerId, ...data } of rows) {
      await notify(this.prisma, customerId, 'DECLINED_WORK', data, `declined:${data.bookingId}`);
    }
  }

  /** A month before, and again in the last week. */
  private async remindOfDocuments() {
    const today = localDay(new Date());
    const last = toDateColumn(addDays(today, Math.max(...DOCUMENT_DAYS)));
    const range = { gte: toDateColumn(today), lte: last };
    const cars = await this.prisma.vehicle.findMany({
      where: {
        owners: { some: { to: null } },
        OR: [{ licenceEndsOn: range }, { insuranceEndsOn: range }],
      },
      include: { owners: { where: { to: null } } },
    });
    for (const car of cars) {
      const owner = car.owners[0];
      if (!owner) continue;
      for (const [document, date] of [
        ['LICENCE', car.licenceEndsOn],
        ['INSURANCE', car.insuranceEndsOn],
      ] as const) {
        const endsOn = date && fromDateColumn(date);
        const step = endsOn && DOCUMENT_DAYS.find((days) => endsOn <= addDays(today, days));
        if (!endsOn || !step || endsOn < today) continue;
        await notify(
          this.prisma,
          owner.customerId,
          'DOCUMENT_ENDS',
          { vehicleId: car.id, plate: car.plate, document, endsOn },
          `document:${car.id}:${owner.customerId}:${document}:${endsOn}:${step}`,
        );
      }
    }
  }

  /** Late complaints are marked, and rise to the top of the manager's list. */
  private async escalateTickets() {
    const now = new Date();
    await this.prisma.ticket.updateMany({
      where: { dueAt: { lt: now }, escalatedAt: null, status: { in: ['NEW', 'IN_PROGRESS'] } },
      data: { escalatedAt: now },
    });
  }

  private async remindOfBookings() {
    const tomorrow = addDays(localDay(new Date()), 1);
    const rows = await this.prisma.booking.findMany({
      where: {
        status: 'CONFIRMED',
        startsAt: { gte: atLocal(tomorrow, 0), lt: atLocal(addDays(tomorrow, 1), 0) },
      },
    });
    for (const { id, number, startsAt, customerId } of rows) {
      const data = { bookingId: id, number, startsAt: startsAt.toISOString() };
      await notify(this.prisma, customerId, 'BOOKING_TOMORROW', data, `booking:${id}:${tomorrow}`);
    }
  }

  /** Not for a car that already has a booking. */
  private async remindOfServices() {
    let after: string | undefined;
    for (;;) {
      const cars = await this.prisma.vehicle.findMany({
        where: {
          identityVerifiedAt: { not: null },
          owners: { some: { to: null } },
          bookings: {
            none: {
              status: { in: ['CONFIRMED', 'ARRIVED', 'IN_SERVICE', 'AWAITING_APPROVAL', 'READY'] },
            },
          },
        },
        include: { owners: { where: { to: null } } },
        orderBy: { id: 'asc' },
        take: PAGE,
        ...(after ? { cursor: { id: after }, skip: 1 } : {}),
      });
      const due = await this.due.forCars(cars);
      for (const car of cars) {
        const next = due.get(car.id)?.find((d) => d.soon);
        const owner = car.owners[0];
        if (!next || !owner) continue;
        await notify(
          this.prisma,
          owner.customerId,
          'SERVICE_DUE',
          {
            vehicleId: car.id,
            plate: car.plate,
            serviceAr: next.nameAr,
            serviceEn: next.nameEn,
          },
          `service:${car.id}:${next.serviceId}:${next.onDay ?? ''}:${next.atOdometer ?? ''}`,
        );
      }
      if (cars.length < PAGE) return;
      after = cars.at(-1)?.id;
    }
  }
}
