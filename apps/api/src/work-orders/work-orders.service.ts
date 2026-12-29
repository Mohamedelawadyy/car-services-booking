import { Injectable } from '@nestjs/common';
import type { StaffActor } from '../access/auth.js';
import { type Permission } from '../access/permissions.js';
import { permissionsOf, StaffAccess } from '../access/staff-access.js';
import { AuditService } from '../audit/audit.service.js';
import { priceFor } from '../catalog/prices.js';
import { badRequest, conflict, forbidden, notFound } from '../common/errors.js';
import { addDays, localDay, toDateColumn } from '../common/time.js';
import { type BookingStatus, Prisma } from '../generated/prisma/client.js';
import { balanceOf, invoiceInclude } from '../invoices/balance.js';
import { bookedOffer, viewBookedOffer, visitDiscount } from '../marketing/offers.js';
import { notify } from '../notifications/notify.js';
import type { Db } from '../prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { RecallsService } from '../recalls/recalls.service.js';
import { isActive, requireFeature } from '../settings/features.js';
import { releaseItem, reserveParts, warehousesFor } from '../stock/stock.js';
import { IN_CENTER, lockVehicle, vehicleInclude, VehiclesService, viewVehicle } from '../vehicles/vehicles.service.js';
import { type InspectionInput, photosOf, viewInspection } from './inspection.js';
import { isAgreed, itemInclude, viewItem } from './items.js';
import { lockWorkOrder } from './lock.js';

export type NewItem = {
  quantity: number;
  reason: string;
  /** Repairs something that is still under warranty, so it costs nothing. */
  warrantyId?: string;
  /** Part of a repair that the maker called the car in for, so it costs nothing. */
  recallId?: string;
} & (
  | { kind: 'PART'; partId: string }
  | { kind: 'SERVICE'; serviceId: string }
  | { kind: 'LABOUR'; description: string; unitPrice: number; warrantyDays: number }
);

export interface NewPhoto {
  fileKey: string;
  caption: string;
  itemId?: string;
  arrival: boolean;
}

export interface Decision {
  itemId: string;
  approve: boolean;
}

const include = {
  technician: true,
  engine: true,
  attachments: { orderBy: { id: 'asc' } },
  items: { include: itemInclude, orderBy: { id: 'asc' } },
  invoice: { include: invoiceInclude },
  inspection: true,
  booking: { include: { ...bookedOffer, customer: true, branch: true, vehicle: { include: vehicleInclude } } },
} satisfies Prisma.WorkOrderInclude;
type Visit = Prisma.WorkOrderGetPayload<{ include: typeof include }>;

@Injectable()
export class WorkOrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly vehicles: VehiclesService,
    private readonly recalls: RecallsService,
  ) {}

  /** The car is here. Its booking becomes a work order. */
  async arrive(actor: StaffActor, bookingId: string, odometer: number) {
    return this.prisma.$transaction(async (tx) => {
      const found = await tx.booking.findUnique({ where: { id: bookingId } });
      if (!found) throw notFound('Booking');
      actor.access.require('bookings.manage', found.branchId);
      await lockVehicle(tx, found.vehicleId);
      const vehicle = await tx.vehicle.findUniqueOrThrow({
        where: { id: found.vehicleId },
        include: { engines: { where: { removedAt: null } } },
      });
      if (!vehicle.identityVerifiedAt) {
        throw conflict('verify_car_first', 'Match the chassis and engine numbers first');
      }
      if (odometer < vehicle.odometer) {
        throw badRequest('odometer_too_low', `The last reading was ${vehicle.odometer}`);
      }
      if (localDay(found.startsAt) !== localDay(new Date())) {
        throw conflict('wrong_day', 'Move the booking to today first');
      }
      const { count } = await tx.booking.updateMany({
        where: { id: bookingId, status: 'CONFIRMED' },
        data: { status: 'ARRIVED' },
      });
      if (count === 0) throw conflict('booking_closed', 'This booking can no longer be changed');

      await tx.vehicle.update({ where: { id: vehicle.id }, data: { odometer } });
      const lines = await tx.bookingService.findMany({
        where: { bookingId },
        include: { service: true },
      });
      const order = await tx.workOrder.create({
        data: {
          bookingId,
          odometer,
          engineId: vehicle.engines[0]?.engineId,
          arrivedAt: new Date(),
          items: {
            create: lines.map((l) => ({
              kind: 'SERVICE' as const,
              serviceId: l.serviceId,
              description: l.service.nameAr,
              unitPrice: l.price,
              warrantyDays: l.service.warrantyDays,
              approval: 'INCLUDED' as const,
            })),
          },
        },
      });
      await this.log(tx, actor, 'work_order.opened', order.id, found.branchId, { odometer });
      return order.id;
    });
  }

  /** Cars in the branch now. A technician sees only the ones given to them. */
  async list({ access, staff }: StaffActor, branchId: string) {
    const all = access.has('work_orders.view', branchId);
    if (!all) access.require('work_orders.update', branchId);
    const rows = await this.prisma.workOrder.findMany({
      where: {
        booking: { branchId, status: { in: [...IN_CENTER] } },
        ...(all ? {} : { technicianId: staff.id }),
      },
      include,
      orderBy: { arrivedAt: 'asc' },
    });
    return Promise.all(rows.map((r) => this.view(access, r)));
  }

  async read(actor: StaffActor, id: string) {
    return this.view(actor.access, await this.visible(this.prisma, actor, id));
  }

  /** Active people who can work on cars in this branch. */
  async technicians({ access }: StaffActor, branchId: string) {
    access.require('work_orders.view', branchId);
    const rows = await this.prisma.staff.findMany({
      where: { active: true },
      include: { roles: { include: { role: { include: { permissions: true } } } } },
      orderBy: { name: 'asc' },
    });
    return rows
      .filter((s) => canWork(s, branchId))
      .map(({ id, name }) => ({ id, name }));
  }

  async assign(actor: StaffActor, id: string, technicianId: string | null) {
    await this.change(actor, id, async (tx, visit) => {
      this.requireDesk(actor, visit);
      if (technicianId) {
        const person = await tx.staff.findFirst({
          where: { id: technicianId, active: true },
          include: { roles: { include: { role: { include: { permissions: true } } } } },
        });
        if (!person || !canWork(person, visit.booking.branchId)) {
          throw badRequest('unknown_technician', 'This person does not work on cars here');
        }
      }
      await tx.workOrder.update({ where: { id }, data: { technicianId } });
    });
  }

  async setNotes(actor: StaffActor, id: string, notes: string) {
    await this.change(actor, id, async (tx) => {
      await tx.workOrder.update({ where: { id }, data: { notes } });
    });
  }

  async start(actor: StaffActor, id: string) {
    await this.change(actor, id, async (tx, visit) => {
      if (visit.booking.status !== 'ARRIVED') {
        throw conflict('already_started', 'The work has started');
      }
      if (!visit.inspection && (await isActive(tx, 'check_in'))) {
        throw conflict('inspection_first', 'Record the condition of the car first');
      }
      await this.setStatus(tx, visit, pendingIn(visit) ? 'AWAITING_APPROVAL' : 'IN_SERVICE');
    });
  }

  /** Nothing is done, held or charged until the customer agrees. */
  async addItem(actor: StaffActor, id: string, input: NewItem) {
    await this.change(actor, id, async (tx, visit) => {
      if (visit.invoice) throw invoiced();
      const data = await this.describe(tx, visit, input);
      if (input.warrantyId) {
        await this.checkWarranty(tx, visit, input, input.warrantyId);
        data.unitPrice = new Prisma.Decimal(0);
      }
      if (input.recallId) {
        await this.recallOn(visit, input.recallId);
        data.unitPrice = new Prisma.Decimal(0);
      }
      await tx.workOrderItem.create({
        data: {
          ...data,
          workOrderId: id,
          reason: input.reason,
          quantity: input.quantity,
          recallId: input.recallId,
        },
      });
      await this.setStatus(tx, visit, 'AWAITING_APPROVAL');
      // One message is enough while the customer has not answered yet.
      if (!pendingIn(visit)) await this.tell(tx, visit, 'APPROVAL_NEEDED');
    });
  }

  /** The recall's repair is done. Removing the item opens the recall again. */
  async fixRecall(actor: StaffActor, id: string, recallId: string) {
    await this.change(actor, id, async (tx, visit) => {
      if (visit.invoice) throw invoiced();
      const recall = await this.recallOn(visit, recallId);
      if (visit.items.some((i) => i.recallId === recallId && i.kind === 'LABOUR')) {
        throw conflict('recall_done', 'This is already on the list');
      }
      await tx.workOrderItem.create({
        data: {
          workOrderId: id,
          recallId,
          kind: 'LABOUR',
          description: recall.titleAr,
          unitPrice: 0,
          approval: 'INCLUDED',
        },
      });
      await this.log(tx, actor, 'work_order.recall_done', id, visit.booking.branchId, { recallId });
    });
  }

  /** The car's condition on arrival. It stays open until the customer agrees. */
  async inspect(actor: StaffActor, id: string, input: InspectionInput) {
    await this.change(actor, id, async (tx, visit) => {
      await requireFeature(tx, 'check_in');
      if (visit.inspection?.confirmedAt) throw inspectionAgreed();
      const data = { ...input, recordedById: actor.staff.id, recordedAt: new Date() };
      await tx.inspection.upsert({
        where: { workOrderId: id },
        create: { ...data, workOrderId: id },
        update: data,
      });
      const { id: bookingId, number, customerId } = visit.booking;
      await notify(tx, customerId, 'CHECK_IN', { bookingId, number }, `check-in:${id}`);
    });
  }

  /** `recordedAt` is what was on the customer's screen. */
  async confirmOwnInspection(customerId: string, bookingId: string, recordedAt: Date) {
    const order = await this.prisma.workOrder.findFirst({
      where: { bookingId, booking: { customerId } },
    });
    if (!order) throw notFound('Booking');
    await this.prisma.$transaction(async (tx) => {
      const { inspection } = await this.locked(tx, order.id);
      if (!inspection) throw notFound('Inspection');
      if (inspection.confirmedAt) return;
      if (inspection.recordedAt.getTime() !== recordedAt.getTime()) {
        throw conflict('inspection_changed', 'The center changed it meanwhile. Read it again');
      }
      await tx.inspection.update({
        where: { workOrderId: order.id },
        data: { confirmedAt: new Date() },
      });
    });
  }

  /** For a customer at the desk. The log keeps who wrote it down. */
  async confirmInspectionFor(actor: StaffActor, id: string) {
    await this.change(actor, id, async (tx, visit) => {
      this.requireDesk(actor, visit);
      if (!visit.inspection) throw notFound('Inspection');
      if (visit.inspection.confirmedAt) throw inspectionAgreed();
      await tx.inspection.update({
        where: { workOrderId: id },
        data: { confirmedAt: new Date(), confirmedHere: true },
      });
      await this.log(tx, actor, 'work_order.inspection_agreed', id, visit.booking.branchId);
    });
  }

  /** Takes an item off, for example when its part cannot be found. */
  async removeItem(actor: StaffActor, id: string, itemId: string) {
    await this.change(actor, id, async (tx, visit) => {
      if (visit.invoice) throw invoiced();
      const item = visit.items.find((i) => i.id === itemId);
      if (!item) throw notFound('Item');
      if (item.approval !== 'PENDING') this.requireDesk(actor, visit);
      if (item.issued > 0) {
        throw conflict('part_issued', 'Return the part to the warehouse first');
      }
      await releaseItem(tx, item, actor.staff.id, 'Item removed');
      await tx.workOrderItem.delete({ where: { id: itemId } });
      await this.log(tx, actor, 'work_order.item_removed', id, visit.booking.branchId, {
        description: item.description,
        approval: item.approval,
        price: item.unitPrice.toNumber(),
      });
      await this.settle(tx, visit);
    });
  }

  /** From the app. */
  async decideOwn(customerId: string, bookingId: string, decisions: Decision[]) {
    const order = await this.prisma.workOrder.findFirst({
      where: { bookingId, booking: { customerId } },
    });
    if (!order) throw notFound('Booking');
    await this.prisma.$transaction(async (tx) => {
      await this.decide(tx, await this.locked(tx, order.id), decisions);
    });
  }

  /** For a customer who answers by phone. The log keeps who wrote it down. */
  async decideFor(actor: StaffActor, id: string, decisions: Decision[]) {
    await this.change(actor, id, async (tx, visit) => {
      this.requireDesk(actor, visit);
      await this.decide(tx, visit, decisions);
      await this.log(tx, actor, 'work_order.answer_recorded', id, visit.booking.branchId, {
        decisions: decisions.map((d) => ({ ...d })),
      });
    });
  }

  /** The center itself fits another engine. */
  async changeEngine(actor: StaffActor, id: string, engineNumber: string) {
    await this.change(actor, id, async (tx, visit) => {
      actor.access.require('vehicles.change_identity', visit.booking.branchId);
      await this.vehicles.fitDuringVisit(
        tx,
        actor,
        visit.booking.vehicleId,
        engineNumber,
        id,
        visit.odometer ?? visit.booking.vehicle.odometer,
      );
    });
  }

  async ready(actor: StaffActor, id: string) {
    await this.change(actor, id, async (tx, visit) => {
      if (visit.booking.status === 'READY') return;
      if (pendingIn(visit)) {
        throw conflict('waiting_for_customer', 'The customer has not answered yet');
      }
      if (visit.items.some((i) => i.kind === 'PART' && isAgreed(i) && i.issued < i.quantity)) {
        throw conflict('parts_not_issued', 'Some agreed parts were not issued');
      }
      await this.setStatus(tx, visit, 'READY');
      await this.tell(tx, visit, 'CAR_READY');
    });
  }

  /** The customer takes the car. Warranties start on this day. */
  async deliver(actor: StaffActor, id: string) {
    await this.change(actor, id, async (tx, visit) => {
      this.requireDesk(actor, visit);
      const { booking, invoice } = visit;
      if (booking.status !== 'READY') throw conflict('not_ready', 'The work is not finished');
      const agreed = visit.items.filter(isAgreed);
      if (agreed.length > 0 && !invoice) throw conflict('no_invoice', 'Issue the invoice first');
      if (invoice && balanceOf(invoice).greaterThan(0)) {
        throw conflict('not_paid', 'The invoice is not paid in full');
      }
      const today = localDay(new Date());
      await tx.warranty.createMany({
        data: agreed
          .filter((i) => i.warrantyDays > 0)
          .map((i) => ({
            workOrderItemId: i.id,
            vehicleId: booking.vehicleId,
            startsOn: toDateColumn(today),
            endsOn: toDateColumn(addDays(today, i.warrantyDays)),
          })),
      });
      await tx.workOrder.update({ where: { id }, data: { deliveredAt: new Date() } });
      await this.setStatus(tx, visit, 'DELIVERED');
      await this.tell(tx, visit, 'CAR_DELIVERED');
      await this.log(tx, actor, 'work_order.delivered', id, booking.branchId);
    });
  }

  /** What the customer sees too, such as the worn part. */
  async addPhoto(actor: StaffActor, id: string, photo: NewPhoto) {
    await this.change(actor, id, async (tx, visit) => {
      if (photo.itemId) {
        await requireFeature(tx, 'item_photos');
        if (!visit.items.some((i) => i.id === photo.itemId)) throw notFound('Item');
      }
      if (photo.arrival) {
        if (!visit.inspection) {
          throw conflict('inspection_first', 'Record the condition of the car first');
        }
        if (visit.inspection.confirmedAt) throw inspectionAgreed();
        await this.touchInspection(tx, id);
      }
      await tx.workOrderAttachment.create({ data: { ...photo, workOrderId: id } });
    });
  }

  /** A wrong photo. What the customer agreed to stays as it was. */
  async removePhoto(actor: StaffActor, id: string, photoId: string) {
    await this.change(actor, id, async (tx, visit) => {
      const photo = visit.attachments.find((a) => a.id === photoId);
      if (!photo) throw notFound('Photo');
      if (photo.arrival) {
        if (visit.inspection?.confirmedAt) throw inspectionAgreed();
        await this.touchInspection(tx, id);
      }
      await tx.workOrderAttachment.delete({ where: { id: photoId } });
      await this.log(tx, actor, 'work_order.photo_removed', id, visit.booking.branchId, {
        caption: photo.caption,
      });
    });
  }

  private touchInspection(tx: Db, workOrderId: string) {
    return tx.inspection.update({ where: { workOrderId }, data: { recordedAt: new Date() } });
  }

  /** Open on this car, or being repaired in this very visit. */
  private async recallOn({ booking, items }: Visit, recallId: string) {
    const open = (await this.recalls.openFor([booking.vehicle])).get(booking.vehicleId);
    const recall =
      open?.find((r) => r.id === recallId) ??
      (items.some((i) => i.recallId === recallId)
        ? await this.prisma.recall.findUnique({ where: { id: recallId } })
        : null);
    if (!recall) throw conflict('recall_not_open', 'This recall is not open on this car');
    return recall;
  }

  async photoKey(actor: StaffActor, id: string, photoId: string): Promise<string> {
    const visit = await this.visible(this.prisma, actor, id);
    return keyOf(visit.attachments.find((a) => a.id === photoId));
  }

  async ownPhotoKey(customerId: string, bookingId: string, photoId: string): Promise<string> {
    return keyOf(
      await this.prisma.workOrderAttachment.findFirst({
        where: { id: photoId, workOrder: { bookingId, booking: { customerId } } },
      }),
    );
  }

  private tell(tx: Db, { booking }: Visit, kind: 'APPROVAL_NEEDED' | 'CAR_READY' | 'CAR_DELIVERED') {
    return notify(tx, booking.customerId, kind, { bookingId: booking.id, number: booking.number });
  }

  private async decide(tx: Db, visit: Visit, decisions: Decision[]) {
    const approved = [];
    for (const { itemId, approve } of decisions) {
      const item = visit.items.find((i) => i.id === itemId);
      if (item?.approval !== 'PENDING') {
        throw conflict('already_answered', 'This item no longer needs an answer');
      }
      await tx.workOrderItem.update({
        where: { id: itemId },
        data: { approval: approve ? 'APPROVED' : 'REJECTED', decidedAt: new Date() },
      });
      if (approve) approved.push(item);
    }
    await reserveParts(tx, approved, await warehousesFor(tx, visit.booking.branchId), null);
    await this.settle(tx, visit);
  }

  /** Back to work once no item waits for an answer. */
  private async settle(tx: Db, visit: Visit) {
    const waiting = await tx.workOrderItem.count({
      where: { workOrderId: visit.id, approval: 'PENDING' },
    });
    if (waiting === 0 && visit.booking.status === 'AWAITING_APPROVAL') {
      await this.setStatus(tx, visit, 'IN_SERVICE');
    }
  }

  private async describe(tx: Db, visit: Visit, input: NewItem) {
    if (input.kind === 'LABOUR') {
      return {
        kind: input.kind,
        description: input.description,
        unitPrice: new Prisma.Decimal(input.unitPrice),
        warrantyDays: input.warrantyDays,
      };
    }
    const { modelId } = visit.booking.vehicle;
    if (input.kind === 'PART') {
      const part = await tx.part.findFirst({
        where: { id: input.partId, active: true },
        include: { fitments: true },
      });
      if (!part) throw badRequest('unknown_part', 'This part does not exist');
      if (part.fitments.length > 0 && !part.fitments.some((f) => f.modelId === modelId)) {
        throw badRequest('part_does_not_fit', 'This part does not fit this model');
      }
      return {
        kind: input.kind,
        partId: part.id,
        description: part.nameAr,
        unitPrice: part.salePrice,
        warrantyDays: part.warrantyDays,
      };
    }
    const service = await tx.service.findUnique({
      where: { id: input.serviceId },
      include: { prices: true },
    });
    const price = service && priceFor(service.prices, modelId, visit.booking.branchId);
    if (!price) throw badRequest('unknown_service', 'This service is not available');
    return {
      kind: input.kind,
      serviceId: service.id,
      description: service.nameAr,
      unitPrice: price,
      warrantyDays: service.warrantyDays,
    };
  }

  private async checkWarranty(tx: Db, visit: Visit, input: NewItem, warrantyId: string) {
    const warranty = await tx.warranty.findFirst({
      where: {
        id: warrantyId,
        vehicleId: visit.booking.vehicleId,
        endsOn: { gte: toDateColumn(localDay(new Date())) },
      },
      include: { item: true },
    });
    const covers =
      warranty &&
      (input.kind === 'LABOUR' ||
        (input.kind === 'PART' && input.partId === warranty.item.partId) ||
        (input.kind === 'SERVICE' && input.serviceId === warranty.item.serviceId));
    if (!covers) throw badRequest('not_under_warranty', 'No valid warranty covers this');
  }

  /** Reads the visit while nobody else can change it, then changes it. */
  private async change(
    actor: StaffActor,
    id: string,
    work: (tx: Db, visit: Visit) => Promise<void>,
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const visit = await this.locked(tx, id);
      this.requireVisible(actor, visit);
      actor.access.require('work_orders.update', visit.booking.branchId);
      if (!(IN_CENTER as readonly BookingStatus[]).includes(visit.booking.status)) {
        throw conflict('visit_closed', 'This visit is over');
      }
      await work(tx, visit);
    });
  }

  private async locked(tx: Db, id: string): Promise<Visit> {
    await lockWorkOrder(tx, id);
    const visit = await tx.workOrder.findUnique({ where: { id }, include });
    if (!visit) throw notFound('Work order');
    return visit;
  }

  private async visible(db: Db, actor: StaffActor, id: string): Promise<Visit> {
    const visit = await db.workOrder.findUnique({ where: { id }, include });
    if (!visit) throw notFound('Work order');
    this.requireVisible(actor, visit);
    return visit;
  }

  private requireVisible({ access, staff }: StaffActor, visit: Visit) {
    const { branchId } = visit.booking;
    const own = visit.technicianId === staff.id && access.has('work_orders.update', branchId);
    if (!own && !access.has('work_orders.view', branchId)) throw forbidden();
  }

  /** For the reception and managers, not for the technician of the car. */
  private requireDesk({ access }: StaffActor, visit: Visit) {
    access.require('work_orders.view', visit.booking.branchId);
  }

  private async setStatus(tx: Db, visit: Visit, status: BookingStatus) {
    await tx.booking.update({ where: { id: visit.bookingId }, data: { status } });
  }

  private log(
    tx: Db,
    actor: StaffActor,
    action: string,
    id: string,
    branchId: string,
    details?: Prisma.InputJsonObject,
  ) {
    return this.audit.log(tx, {
      staffId: actor.staff.id,
      action,
      entity: 'work_order',
      entityId: id,
      branchId,
      details,
    });
  }

  private async view(access: StaffAccess, visit: Visit) {
    const { booking, invoice } = visit;
    const seesCost = access.has('stock.view_cost', booking.branchId);
    const seesCustomer = access.has('customers.view', booking.branchId);
    const { engines: _, ...vehicle } = viewVehicle(booking.vehicle);
    const photos = photosOf(visit.attachments);
    const discount = visitDiscount(booking, visit.items);
    return {
      id: visit.id,
      bookingId: booking.id,
      number: booking.number,
      status: booking.status,
      branch: {
        id: booking.branch.id,
        nameAr: booking.branch.nameAr,
        nameEn: booking.branch.nameEn,
      },
      vehicle,
      /** The engine that came in with the car. */
      engineNumber: visit.engine?.number ?? null,
      odometer: visit.odometer,
      arrivedAt: visit.arrivedAt,
      deliveredAt: visit.deliveredAt,
      notes: visit.notes,
      technician: visit.technician && { id: visit.technician.id, name: visit.technician.name },
      customer: seesCustomer
        ? { id: booking.customerId, name: booking.customer.name, phone: booking.customer.phone }
        : null,
      items: visit.items.map((item) => ({
        ...viewItem(item),
        photos: photos.of(item.id),
        recallId: item.recallId,
        partId: item.partId,
        reserved: item.reserved,
        issued: item.issued,
        ...(seesCost ? { unitCost: item.unitCost?.toNumber() ?? null } : {}),
      })),
      total: visit.items
        .filter(isAgreed)
        .reduce((sum, i) => sum.add(i.unitPrice.mul(i.quantity)), new Prisma.Decimal(0))
        .sub(discount)
        .toNumber(),
      /** From a campaign. The invoice takes it off by itself. */
      offer: viewBookedOffer(booking, discount),
      photos: photos.visit,
      inspection: viewInspection(visit.inspection, visit.attachments),
      recalls: (await this.recalls.openFor([booking.vehicle])).get(booking.vehicleId) ?? [],
      invoice: invoice && {
        id: invoice.id,
        number: invoice.number,
        balance: balanceOf(invoice).toNumber(),
      },
    };
  }
}

const keyOf = (photo: { fileKey: string } | null | undefined): string => {
  if (!photo) throw notFound('Photo');
  return photo.fileKey;
};

const inspectionAgreed = () =>
  conflict('inspection_agreed', 'The customer agreed to it, so it stays as it is');

const invoiced = () => conflict('invoiced', 'The invoice is out. Use a credit note');

const pendingIn = (visit: Visit): boolean => visit.items.some((i) => i.approval === 'PENDING');

type StaffWithRoles = Prisma.StaffGetPayload<{
  include: { roles: { include: { role: { include: { permissions: true } } } } };
}>;

function canWork(staff: StaffWithRoles, branchId: string): boolean {
  const needed: Permission = 'work_orders.update';
  return new StaffAccess(
    staff.roles.map((r) => ({ permissions: permissionsOf(r.role), branchId: r.branchId })),
  ).has(needed, branchId);
}
