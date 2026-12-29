import { Injectable } from '@nestjs/common';
import type { StaffActor } from '../access/auth.js';
import { AuditService } from '../audit/audit.service.js';
import { lockBranch } from '../catalog/branches.service.js';
import { priceFor } from '../catalog/prices.js';
import { badRequest, conflict, notFound } from '../common/errors.js';
import { addDays, addMinutes, atLocal, localDay, toDateColumn, weekdayOf } from '../common/time.js';
import { Prisma } from '../generated/prisma/client.js';
import { bookedOffer, discountOf, findOffers, type Offer, viewBookedOffer, visitDiscount } from '../marketing/offers.js';
import { notify } from '../notifications/notify.js';
import type { Db } from '../prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { lockVehicle, OPEN, vehicleInclude, viewVehicle } from '../vehicles/vehicles.service.js';
import { photosOf, viewInspection } from '../work-orders/inspection.js';
import { isAgreed, itemInclude, viewItem } from '../work-orders/items.js';
import { daySlots, type Slot, type Span, spanFrom } from './slots.js';

/** Customers book ahead. The reception may also take a car that just came in. */
const CUSTOMER_NOTICE_MINUTES = 60;
const STAFF_NOTICE_MINUTES = -30;
const DAYS_AHEAD = 60;
/** Keeps one account from filling the calendar. */
const MAX_OPEN_BOOKINGS = 5;

export type BookedBy = 'customer' | 'staff';

export interface NewBooking {
  customerId: string;
  vehicleId: string;
  branchId: string;
  serviceIds: string[];
  startsAt: Date;
  /** From `me/offers`. The reception gets the customer's best one by itself. */
  offerId?: string;
  /** What the customer was shown. A price that changed meanwhile is refused. */
  expectedTotal?: number;
}

export interface SlotQuery {
  branchId: string;
  serviceIds: string[];
  day: string;
}

const include = {
  branch: true,
  vehicle: { include: vehicleInclude },
  services: { include: { service: true } },
  ...bookedOffer,
  workOrder: {
    include: {
      items: { include: itemInclude, orderBy: { id: 'asc' } },
      invoice: true,
      attachments: { orderBy: { id: 'asc' } },
      inspection: true,
      rating: true,
    },
  },
} satisfies Prisma.BookingInclude;
const staffInclude = { ...include, customer: true } satisfies Prisma.BookingInclude;

const unavailable = () => conflict('slot_unavailable', 'This time was just taken');

@Injectable()
export class BookingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /** Empty when the branch is closed that day. */
  async slots({ branchId, serviceIds, day }: SlotQuery, by: BookedBy): Promise<Slot[]> {
    const services = await this.services(this.prisma, serviceIds, by);
    const branch = await this.prisma.branch.findFirst({ where: { id: branchId, active: true } });
    if (!branch) throw notFound('Branch');
    const plan = await this.dayOf(this.prisma, branch, day);
    if (!plan) return [];
    return daySlots({ ...plan, durationMinutes: total(services), notBefore: earliest(by) });
  }

  async create(input: NewBooking, by: BookedBy, actor?: StaffActor) {
    return this.prisma.$transaction(async (tx) => {
      const { customerId, vehicleId, branchId, startsAt } = input;
      const branch = await this.lockedBranch(tx, branchId);
      await lockVehicle(tx, vehicleId);
      const vehicle = await tx.vehicle.findFirst({
        where: { id: vehicleId, owners: { some: { customerId, to: null } } },
      });
      if (!vehicle) throw notFound('Car');

      const services = await this.services(tx, input.serviceIds, by);
      const lines = services.map((service) => {
        const price = priceFor(service.prices, vehicle.modelId, branchId);
        if (!price) throw badRequest('unknown_service', 'This service is not available');
        return { serviceId: service.id, price, durationMinutes: service.durationMinutes };
      });
      const offer = await this.offerFor(tx, input, by, lines);
      const offerDiscount = offer ? discountOf(offer, lines) : new Prisma.Decimal(0);
      const expectedTotal = lines
        .reduce((sum, l) => sum.add(l.price), new Prisma.Decimal(0))
        .sub(offerDiscount);
      if (input.expectedTotal !== undefined && !expectedTotal.equals(input.expectedTotal)) {
        throw conflict('price_changed', 'The price has changed. Show it again');
      }
      if (by === 'customer') {
        const open = await tx.booking.count({ where: { customerId, status: { in: OPEN } } });
        if (open >= MAX_OPEN_BOOKINGS) {
          throw conflict('too_many_bookings', `No more than ${MAX_OPEN_BOOKINGS} open bookings`);
        }
      }

      const span = await this.claim(tx, branch, vehicleId, startsAt, total(services), by);
      const booking = await tx.booking.create({
        data: {
          customerId,
          vehicleId,
          branchId,
          ...span,
          expectedTotal,
          offerId: offer?.id,
          offerDiscount,
          madeByStaff: by === 'staff',
          services: { create: lines },
        },
      });
      if (actor) await this.log(tx, actor, 'booking.created', booking);
      return booking.id;
    });
  }

  /** Same branch, services and price. Only the time moves. */
  async reschedule(id: string, startsAt: Date, by: BookedBy, actor?: StaffActor) {
    await this.prisma.$transaction(async (tx) => {
      const found = await tx.booking.findUniqueOrThrow({
        where: { id },
        include: { services: true },
      });
      const branch = await this.lockedBranch(tx, found.branchId);
      await lockVehicle(tx, found.vehicleId);
      const span = await this.claim(
        tx,
        branch,
        found.vehicleId,
        startsAt,
        total(found.services),
        by,
        id,
      );
      await this.change(tx, id, by, span);
      if (actor) {
        await this.log(tx, actor, 'booking.rescheduled', found, {
          from: found.startsAt.toISOString(),
          to: span.startsAt.toISOString(),
        });
        await notify(tx, found.customerId, 'BOOKING_MOVED', {
          bookingId: id,
          number: found.number,
          startsAt: span.startsAt.toISOString(),
        });
      }
    });
  }

  async cancel(id: string, by: BookedBy, actor?: StaffActor) {
    await this.prisma.$transaction(async (tx) => {
      await this.change(tx, id, by, { status: 'CANCELLED' });
      if (actor) {
        const booking = await this.head(tx, id);
        await this.log(tx, actor, 'booking.cancelled', booking);
        await notify(tx, booking.customerId, 'BOOKING_CANCELLED', {
          bookingId: id,
          number: booking.number,
        });
      }
    });
  }

  async noShow(id: string, actor: StaffActor) {
    await this.prisma.$transaction(async (tx) => {
      const booking = await this.head(tx, id);
      if (booking.startsAt > new Date()) {
        throw conflict('too_early', 'The appointment has not started yet');
      }
      await this.change(tx, id, 'staff', { status: 'NO_SHOW' });
      await this.log(tx, actor, 'booking.no_show', booking);
    });
  }

  async listOwn(customerId: string) {
    const rows = await this.prisma.booking.findMany({
      where: { customerId },
      include,
      orderBy: { startsAt: 'desc' },
      take: 200,
    });
    return rows.map(viewBooking);
  }

  async readOwn(customerId: string, id: string) {
    const booking = await this.prisma.booking.findFirst({ where: { id, customerId }, include });
    if (!booking) throw notFound('Booking');
    return viewBooking(booking);
  }

  /** One branch's day, in the order the cars come. */
  async listDay(branchId: string, day: string) {
    const rows = await this.prisma.booking.findMany({
      where: {
        branchId,
        startsAt: { gte: atLocal(day, 0), lt: atLocal(addDays(day, 1), 0) },
      },
      include: staffInclude,
      orderBy: [{ startsAt: 'asc' }, { number: 'asc' }],
    });
    return rows.map(viewForStaff);
  }

  async readForStaff(id: string) {
    const booking = await this.prisma.booking.findUnique({ where: { id }, include: staffInclude });
    if (!booking) throw notFound('Booking');
    return viewForStaff(booking);
  }

  private async offerFor(
    tx: Db,
    { customerId, offerId }: NewBooking,
    by: BookedBy,
    lines: { serviceId: string; price: Prisma.Decimal }[],
  ): Promise<Offer | undefined> {
    if (by === 'customer' && !offerId) return undefined;
    // Two bookings at once must not both use it.
    await tx.$queryRaw`SELECT id FROM customers WHERE id = ${customerId}::uuid FOR NO KEY UPDATE`;
    const offers = (await findOffers(tx, customerId)).filter((o) =>
      discountOf(o, lines).greaterThan(0),
    );
    if (by === 'customer') {
      const offer = offers.find((o) => o.id === offerId);
      if (!offer) throw conflict('offer_gone', 'This offer is over or was used');
      return offer;
    }
    return offers.sort((a, b) => discountOf(b, lines).comparedTo(discountOf(a, lines)))[0];
  }

  /** Checks a time while holding the branch's lock, and answers with its end. */
  private async claim(
    tx: Db,
    branch: { id: string; capacity: number },
    vehicleId: string,
    startsAt: Date,
    durationMinutes: number,
    by: BookedBy,
    movingId?: string,
  ): Promise<Span> {
    const day = localDay(startsAt);
    if (day > addDays(localDay(new Date()), DAYS_AHEAD)) {
      throw badRequest('too_far_ahead', `Bookings open ${DAYS_AHEAD} days ahead`);
    }
    const plan = await this.dayOf(tx, branch, day, movingId);
    const slot =
      plan &&
      daySlots({ ...plan, durationMinutes, notBefore: earliest(by) }).find(
        (s) => s.startsAt.getTime() === startsAt.getTime(),
      );
    if (!plan || !slot?.available) throw unavailable();

    const span = spanFrom(startsAt, plan.open, durationMinutes);
    const clash = await tx.booking.count({
      where: {
        vehicleId,
        status: { in: OPEN },
        startsAt: { lt: span.endsAt },
        endsAt: { gt: span.startsAt },
        ...(movingId ? { id: { not: movingId } } : {}),
      },
    });
    if (clash > 0) throw conflict('car_already_booked', 'This car has a booking at that time');
    return span;
  }

  /** null on a day off. */
  private async dayOf(
    db: Db,
    branch: { id: string; capacity: number },
    day: string,
    ignoreId?: string,
  ) {
    const hours = await db.branchHours.findUnique({
      where: { branchId_weekday: { branchId: branch.id, weekday: weekdayOf(day) } },
    });
    const closure = await db.branchClosure.findUnique({
      where: { branchId_date: { branchId: branch.id, date: toDateColumn(day) } },
    });
    if (!hours || closure) return null;
    const open = {
      startsAt: atLocal(day, hours.opensMinute),
      endsAt: atLocal(day, hours.closesMinute),
    };
    const taken = await db.booking.findMany({
      where: {
        branchId: branch.id,
        status: { in: OPEN },
        startsAt: { lt: open.endsAt },
        endsAt: { gt: open.startsAt },
        ...(ignoreId ? { id: { not: ignoreId } } : {}),
      },
      select: { startsAt: true, endsAt: true },
    });
    return { open, taken, capacity: branch.capacity };
  }

  /** Changes a booking only while it is still waiting for the car. */
  private async change(
    tx: Db,
    id: string,
    by: BookedBy,
    data: Prisma.BookingUpdateManyMutationInput,
  ) {
    const { count } = await tx.booking.updateMany({
      where: {
        id,
        status: 'CONFIRMED',
        // Once the time has come, only the reception can say what happened.
        ...(by === 'customer' ? { startsAt: { gt: new Date() } } : {}),
      },
      data,
    });
    if (count === 0) throw conflict('booking_closed', 'This booking can no longer be changed');
  }

  private async lockedBranch(tx: Db, id: string) {
    await lockBranch(tx, id);
    const branch = await tx.branch.findFirst({ where: { id, active: true } });
    if (!branch) throw notFound('Branch');
    return branch;
  }

  /** The reception can also book services that customers do not see. */
  private async services(db: Db, ids: string[], by: BookedBy) {
    const rows = await db.service.findMany({
      where: { id: { in: ids }, ...(by === 'customer' ? { visible: true } : {}) },
      include: { prices: true },
    });
    if (rows.length !== ids.length) {
      throw badRequest('unknown_service', 'This service is not available');
    }
    return rows;
  }

  private async head(tx: Db, id: string) {
    const booking = await tx.booking.findUnique({ where: { id } });
    if (!booking) throw notFound('Booking');
    return booking;
  }

  private log(
    tx: Db,
    actor: StaffActor,
    action: string,
    booking: { id: string; branchId: string; number: number },
    details: Prisma.InputJsonObject = {},
  ) {
    return this.audit.log(tx, {
      staffId: actor.staff.id,
      action,
      entity: 'booking',
      entityId: booking.id,
      branchId: booking.branchId,
      details: { number: booking.number, ...details },
    });
  }
}

const total = (services: readonly { durationMinutes: number }[]): number =>
  services.reduce((sum, s) => sum + s.durationMinutes, 0);

const earliest = (by: BookedBy): Date =>
  addMinutes(new Date(), by === 'customer' ? CUSTOMER_NOTICE_MINUTES : STAFF_NOTICE_MINUTES);

const viewBooking = (booking: Prisma.BookingGetPayload<{ include: typeof include }>) => {
  const { engines: _, ...vehicle } = viewVehicle(booking.vehicle);
  const order = booking.workOrder;
  const photos = photosOf(order?.attachments ?? []);
  const items = order?.items.map((i) => ({ ...viewItem(i), photos: photos.of(i.id) })) ?? [];
  const discount = order ? visitDiscount(booking, order.items) : booking.offerDiscount;
  return {
    id: booking.id,
    number: booking.number,
    status: booking.status,
    startsAt: booking.startsAt,
    endsAt: booking.endsAt,
    /** After the offer. */
    expectedTotal: booking.expectedTotal.toNumber(),
    offer: viewBookedOffer(booking, discount),
    /** Whether the customer may still move or cancel it. */
    canChange: booking.status === 'CONFIRMED' && booking.startsAt > new Date(),
    branch: {
      id: booking.branch.id,
      nameAr: booking.branch.nameAr,
      nameEn: booking.branch.nameEn,
    },
    vehicle,
    services: booking.services.map((s) => ({
      id: s.serviceId,
      kind: s.service.kind,
      nameAr: s.service.nameAr,
      nameEn: s.service.nameEn,
      price: s.price.toNumber(),
      durationMinutes: s.durationMinutes,
    })),
    /** null until the car arrives. */
    visit: order && {
      odometer: order.odometer,
      arrivedAt: order.arrivedAt,
      deliveredAt: order.deliveredAt,
      items,
      /** Only what was agreed on, after the offer. */
      total: items
        .filter(isAgreed)
        .reduce((sum, i) => sum.add(i.total), new Prisma.Decimal(0))
        .sub(discount)
        .toNumber(),
      invoiceId: order.invoice?.id ?? null,
      photos: photos.visit,
      inspection: viewInspection(order.inspection, order.attachments),
      stars: order.rating?.stars ?? null,
    },
  };
};

const viewForStaff = (booking: Prisma.BookingGetPayload<{ include: typeof staffInclude }>) => ({
  ...viewBooking(booking),
  workOrderId: booking.workOrder?.id ?? null,
  madeByStaff: booking.madeByStaff,
  customer: {
    id: booking.customer.id,
    name: booking.customer.name,
    phone: booking.customer.phone,
    phoneVerified: booking.customer.phoneVerifiedAt !== null,
  },
});
