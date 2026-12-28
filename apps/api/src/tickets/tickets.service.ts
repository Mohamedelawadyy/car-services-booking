import { Injectable } from '@nestjs/common';
import type { StaffActor } from '../access/auth.js';
import { permissionsOf, StaffAccess } from '../access/staff-access.js';
import { AuditService } from '../audit/audit.service.js';
import { badRequest, conflict, notFound } from '../common/errors.js';
import type { Prisma, Ticket, TicketStatus } from '../generated/prisma/client.js';
import { notify } from '../notifications/notify.js';
import type { Db } from '../prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

export interface NewTicket {
  customerId: string;
  subject: string;
  body: string;
  /** The visit it is about. */
  bookingId?: string;
  branchId?: string;
}

const include = {
  customer: true,
  branch: true,
  assignee: true,
  rating: true,
  workOrder: { include: { booking: true } },
  messages: { include: { staff: true }, orderBy: { id: 'asc' } },
} satisfies Prisma.TicketInclude;
type TicketRow = Prisma.TicketGetPayload<{ include: typeof include }>;

@Injectable()
export class TicketsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /** By the customer, or by the reception for them. */
  async open(input: NewTicket, actor?: StaffActor): Promise<string> {
    return this.prisma.$transaction(async (tx) => {
      const booking = input.bookingId
        ? await tx.booking.findFirst({
            where: { id: input.bookingId, customerId: input.customerId },
            include: { workOrder: true },
          })
        : null;
      if (input.bookingId && !booking) throw notFound('Booking');
      const branchId = booking?.branchId ?? input.branchId ?? null;
      actor?.access.require('tickets.open', branchId);
      const customer = await tx.customer.count({
        where: { id: input.customerId, deletedAt: null },
      });
      if (customer === 0) throw notFound('Customer');
      const ticket = await tx.ticket.create({
        data: {
          customerId: input.customerId,
          branchId,
          workOrderId: booking?.workOrder?.id,
          subject: input.subject,
          dueAt: await replyBy(tx),
          messages: { create: { body: input.body, staffId: actor?.staff.id } },
        },
      });
      return ticket.id;
    });
  }

  async listOwn(customerId: string) {
    const rows = await this.prisma.ticket.findMany({
      where: { customerId },
      include,
      orderBy: { updatedAt: 'desc' },
    });
    return rows.map(viewForCustomer);
  }

  async readOwn(customerId: string, id: string) {
    const ticket = await this.prisma.ticket.findFirst({ where: { id, customerId }, include });
    if (!ticket) throw notFound('Complaint');
    return viewForCustomer(ticket);
  }

  /** Writing on a solved complaint opens it again. */
  async writeOwn(customerId: string, id: string, body: string, fileKeys: string[] = []) {
    await this.prisma.$transaction(async (tx) => {
      const ticket = await this.locked(tx, id);
      if (ticket.customerId !== customerId) throw notFound('Complaint');
      await tx.ticketMessage.create({ data: { ticketId: id, body, fileKeys } });
      const waiting = ticket.status === 'WAITING_CUSTOMER' || ticket.status === 'RESOLVED';
      await tx.ticket.update({
        where: { id },
        data: {
          status: waiting ? (ticket.assigneeId ? 'IN_PROGRESS' : 'NEW') : ticket.status,
          // A second message does not give the center more time.
          ...(waiting ? { dueAt: await replyBy(tx), escalatedAt: null } : {}),
        },
      });
    });
  }

  /** The late ones first. */
  async list(actor: StaffActor, filter: { status?: TicketStatus; mine: boolean }) {
    const branches = actor.access.branches('tickets.reply');
    const rows = await this.prisma.ticket.findMany({
      where: {
        ...(branches === 'all' ? {} : { branchId: { in: branches } }),
        status: filter.status ?? { not: 'RESOLVED' },
        ...(filter.mine ? { assigneeId: actor.staff.id } : {}),
      },
      include,
      orderBy: [{ dueAt: { sort: 'asc', nulls: 'last' } }, { createdAt: 'asc' }],
      take: 200,
    });
    return rows.map(viewForStaff).map(({ messages, ...ticket }) => ({
      ...ticket,
      lastMessage: messages.at(-1)?.body ?? '',
    }));
  }

  async read(actor: StaffActor, id: string) {
    const ticket = await this.prisma.ticket.findUnique({ where: { id }, include });
    if (!ticket) throw notFound('Complaint');
    actor.access.require('tickets.reply', ticket.branchId);
    return viewForStaff(ticket);
  }

  async reply(actor: StaffActor, id: string, body: string, internal: boolean) {
    await this.change(actor, id, async (tx, ticket) => {
      await tx.ticketMessage.create({
        data: { ticketId: id, body, internal, staffId: actor.staff.id },
      });
      if (internal) return;
      await tx.ticket.update({
        where: { id },
        data: {
          status: 'WAITING_CUSTOMER',
          assigneeId: ticket.assigneeId ?? actor.staff.id,
          dueAt: null,
          escalatedAt: null,
        },
      });
      await notify(tx, ticket.customerId, 'TICKET_REPLY', { ticketId: id, number: ticket.number });
    });
  }

  /** Everyone who can answer in the complaint's branch. */
  async assignees(actor: StaffActor, id: string) {
    const ticket = await this.read(actor, id);
    return (await this.repliers(this.prisma, ticket.branch?.id ?? null)).map((s) => ({
      id: s.id,
      name: s.name,
    }));
  }

  async assign(actor: StaffActor, id: string, staffId: string) {
    await this.change(actor, id, async (tx, ticket) => {
      if (!(await this.repliers(tx, ticket.branchId)).some((s) => s.id === staffId)) {
        throw badRequest('unknown_assignee', 'This person cannot answer this complaint');
      }
      await tx.ticket.update({
        where: { id },
        data: {
          assigneeId: staffId,
          status: ticket.status === 'NEW' ? 'IN_PROGRESS' : ticket.status,
        },
      });
      await this.log(tx, actor, 'ticket.assigned', ticket, { to: staffId });
    });
  }

  /** To the branch that has to deal with it. */
  async move(actor: StaffActor, id: string, branchId: string) {
    await this.change(actor, id, async (tx, ticket) => {
      if ((await tx.branch.count({ where: { id: branchId } })) === 0) throw notFound('Branch');
      await tx.ticket.update({ where: { id }, data: { branchId, assigneeId: null } });
      await this.log(tx, actor, 'ticket.moved', ticket, { to: branchId });
    });
  }

  async resolve(actor: StaffActor, id: string) {
    await this.change(actor, id, async (tx, ticket) => {
      if (ticket.status === 'RESOLVED') return;
      await tx.ticket.update({
        where: { id },
        data: { status: 'RESOLVED', dueAt: null, escalatedAt: null },
      });
      await this.log(tx, actor, 'ticket.resolved', ticket);
    });
  }

  /** One or two stars open a complaint by themselves. */
  async rate(customerId: string, bookingId: string, stars: number, comment: string) {
    await this.prisma.$transaction(async (tx) => {
      const order = await tx.workOrder.findFirst({
        where: { bookingId, booking: { customerId, status: 'DELIVERED' } },
        include: { booking: true },
      });
      if (!order) throw conflict('not_delivered', 'Rate the visit after taking the car');
      const ticket =
        stars <= 2
          ? await tx.ticket.create({
              data: {
                customerId,
                branchId: order.booking.branchId,
                workOrderId: order.id,
                subject: `تقييم ${stars} من 5`,
                dueAt: await replyBy(tx),
                messages: { create: { body: comment || `تقييم ${stars} من 5` } },
              },
            })
          : null;
      const { count } = await tx.rating.createMany({
        data: { workOrderId: order.id, customerId, stars, comment, ticketId: ticket?.id },
        skipDuplicates: true,
      });
      if (count === 0) throw conflict('already_rated', 'This visit was rated before');
    });
  }

  /** The photo's place in storage, if this message holds it. */
  photoKey(ticket: { messages: { id: string; fileKeys: string[] }[] }, messageId: string, index: number) {
    const key = ticket.messages.find((m) => m.id === messageId)?.fileKeys[index];
    if (!key) throw notFound('Photo');
    return key;
  }

  async rowFor(where: Prisma.TicketWhereInput) {
    const ticket = await this.prisma.ticket.findFirst({ where, include });
    if (!ticket) throw notFound('Complaint');
    return ticket;
  }

  private async repliers(db: Db, branchId: string | null) {
    const rows = await db.staff.findMany({
      where: { active: true },
      include: { roles: { include: { role: { include: { permissions: true } } } } },
      orderBy: { name: 'asc' },
    });
    return rows.filter((s) =>
      new StaffAccess(
        s.roles.map((r) => ({ permissions: permissionsOf(r.role), branchId: r.branchId })),
      ).has('tickets.reply', branchId),
    );
  }

  private async change(
    actor: StaffActor,
    id: string,
    work: (tx: Db, ticket: Ticket) => Promise<void>,
  ) {
    await this.prisma.$transaction(async (tx) => {
      const ticket = await this.locked(tx, id);
      actor.access.require('tickets.reply', ticket.branchId);
      await work(tx, ticket);
    });
  }

  private async locked(tx: Db, id: string): Promise<Ticket> {
    await tx.$queryRaw`SELECT id FROM tickets WHERE id = ${id}::uuid FOR NO KEY UPDATE`;
    const ticket = await tx.ticket.findUnique({ where: { id } });
    if (!ticket) throw notFound('Complaint');
    return ticket;
  }

  private log(
    tx: Db,
    actor: StaffActor,
    action: string,
    ticket: Ticket,
    details: Prisma.InputJsonObject = {},
  ) {
    return this.audit.log(tx, {
      staffId: actor.staff.id,
      action,
      entity: 'ticket',
      entityId: ticket.id,
      branchId: ticket.branchId ?? undefined,
      details: { number: ticket.number, ...details },
    });
  }
}

async function replyBy(tx: Db): Promise<Date> {
  const { ticketReplyHours } = await tx.businessSettings.findUniqueOrThrow({ where: { id: 1 } });
  return new Date(Date.now() + ticketReplyHours * 3_600_000);
}

const base = (ticket: TicketRow) => ({
  id: ticket.id,
  number: ticket.number,
  subject: ticket.subject,
  status: ticket.status,
  bookingNumber: ticket.workOrder?.booking.number ?? null,
  createdAt: ticket.createdAt,
  updatedAt: ticket.updatedAt,
});

/** Internal notes never leave the center. */
const viewForCustomer = (ticket: TicketRow) => ({
  ...base(ticket),
  messages: ticket.messages
    .filter((m) => !m.internal)
    .map((m) => ({
      id: m.id,
      fromCenter: m.staffId !== null,
      body: m.body,
      photos: m.fileKeys.length,
      createdAt: m.createdAt,
    })),
});

const viewForStaff = (ticket: TicketRow) => ({
  ...base(ticket),
  branch: ticket.branch && {
    id: ticket.branch.id,
    nameAr: ticket.branch.nameAr,
    nameEn: ticket.branch.nameEn,
  },
  customer: {
    id: ticket.customer.id,
    name: ticket.customer.name,
    phone: ticket.customer.phone,
  },
  assignee: ticket.assignee && { id: ticket.assignee.id, name: ticket.assignee.name },
  workOrderId: ticket.workOrderId,
  stars: ticket.rating?.stars ?? null,
  dueAt: ticket.dueAt,
  late: ticket.dueAt !== null && ticket.dueAt < new Date(),
  messages: ticket.messages.map((m) => ({
    id: m.id,
    staff: m.staff?.name ?? null,
    internal: m.internal,
    body: m.body,
    photos: m.fileKeys.length,
    createdAt: m.createdAt,
  })),
});
