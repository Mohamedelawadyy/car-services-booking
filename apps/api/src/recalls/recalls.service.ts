import { Injectable } from '@nestjs/common';
import type { StaffActor } from '../access/auth.js';
import { AuditService } from '../audit/audit.service.js';
import { badRequest, notFound } from '../common/errors.js';
import { Prisma } from '../generated/prisma/client.js';
import { notify } from '../notifications/notify.js';
import type { Db } from '../prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { isActive, requireFeature } from '../settings/features.js';

export interface NewRecall {
  titleAr: string;
  titleEn: string;
  bodyAr: string;
  bodyEn: string;
  modelIds: string[];
  yearFrom: number | null;
  yearTo: number | null;
  chassisNumbers: string[];
  serviceId: string | null;
}

type Cars = Pick<NewRecall, 'modelIds' | 'yearFrom' | 'yearTo' | 'chassisNumbers'>;

const include = {
  models: { include: { model: true } },
  service: true,
} satisfies Prisma.RecallInclude;
type RecallRow = Prisma.RecallGetPayload<{ include: typeof include }>;

/** The work was agreed on in a visit that was not called off. */
const FIX: Prisma.WorkOrderItemWhereInput = {
  approval: { in: ['INCLUDED', 'APPROVED'] },
};

const carsOf = ({ modelIds, yearFrom, yearTo, chassisNumbers }: Cars): Prisma.VehicleWhereInput => ({
  modelId: { in: modelIds },
  year: { gte: yearFrom ?? undefined, lte: yearTo ?? undefined },
  ...(chassisNumbers.length > 0 ? { chassisNumber: { in: chassisNumbers } } : {}),
});
const scopeOf = (recall: RecallRow): Cars => ({
  ...recall,
  modelIds: recall.models.map((m) => m.modelId),
});

/** Cars that their maker wants back for a free repair. */
@Injectable()
export class RecallsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /** How many registered cars a recall would reach, before it goes out. */
  async count({ access }: StaffActor, cars: Cars) {
    access.require('campaigns.manage', null);
    const where = carsOf(cars);
    return {
      cars: await this.prisma.vehicle.count({ where }),
      owned: await this.prisma.vehicle.count({ where: { ...where, owners: { some: { to: null } } } }),
    };
  }

  async create(actor: StaffActor, input: NewRecall) {
    actor.access.require('campaigns.manage', null);
    const id = await this.prisma.$transaction(async (tx) => {
      await requireFeature(tx, 'recalls');
      const { modelIds, ...data } = input;
      if (input.serviceId) {
        const service = await tx.service.findUnique({
          where: { id: input.serviceId },
          include: { prices: true },
        });
        if (!service) throw badRequest('unknown_service', 'This service is not available');
        if (service.prices.some((p) => p.price.greaterThan(0))) {
          throw badRequest('recall_not_free', 'Choose a service that costs nothing');
        }
      }
      if ((await tx.carModel.count({ where: { id: { in: modelIds } } })) !== modelIds.length) {
        throw badRequest('unknown_model', 'This car model does not exist');
      }
      const recall = await tx.recall.create({
        data: { ...data, models: { create: modelIds.map((modelId) => ({ modelId })) } },
      });
      await this.log(tx, actor, 'recall.created', recall.id, { title: recall.titleAr });
      return recall.id;
    });
    await this.tellOwners();
    return this.read(actor, id);
  }

  async setActive(actor: StaffActor, id: string, active: boolean) {
    actor.access.require('campaigns.manage', null);
    await this.prisma.$transaction(async (tx) => {
      await tx.recall.update({ where: { id }, data: { active } });
      await this.log(tx, actor, active ? 'recall.opened' : 'recall.closed', id);
    });
    return this.read(actor, id);
  }

  async list({ access }: StaffActor) {
    access.require('campaigns.manage', null);
    const rows = await this.prisma.recall.findMany({ include, orderBy: { id: 'desc' } });
    return Promise.all(
      rows.map(async (recall) => {
        const where = carsOf(scopeOf(recall));
        const fixed = await this.prisma.vehicle.count({
          where: { ...where, ...fixedBy(recall.id) },
        });
        return { ...view(recall), cars: await this.prisma.vehicle.count({ where }), fixed };
      }),
    );
  }

  /** Every car, with what happened to it so far. */
  async read({ access }: StaffActor, id: string) {
    access.require('campaigns.manage', null);
    const recall = await this.prisma.recall.findUnique({ where: { id }, include });
    if (!recall) throw notFound('Recall');
    const cars = await this.prisma.vehicle.findMany({
      where: carsOf(scopeOf(recall)),
      include: {
        model: true,
        owners: { where: { to: null }, include: { customer: true } },
        bookings: {
          where: { status: { notIn: ['CANCELLED', 'NO_SHOW'] } },
          include: { workOrder: { include: { items: { where: { ...FIX, recallId: id } } } } },
          orderBy: { startsAt: 'desc' },
        },
      },
      orderBy: { id: 'asc' },
      take: 1000,
    });
    const told = new Set(
      (
        await this.prisma.notification.findMany({
          where: { onceKey: { startsWith: `recall:${id}:` } },
          select: { onceKey: true },
        })
      ).map((n) => n.onceKey),
    );
    return {
      ...view(recall),
      vehicles: cars.map((car) => {
        const owner = car.owners[0]?.customer;
        const fix = car.bookings.find((b) => b.workOrder && b.workOrder.items.length > 0);
        const open = car.bookings.find((b) => b.status !== 'DELIVERED');
        return {
          id: car.id,
          plate: car.plate,
          chassisNumber: car.chassisNumber,
          model: `${car.model.make} ${car.model.name}`,
          year: car.year,
          customer: owner ? { id: owner.id, name: owner.name, phone: owner.phone } : null,
          told: owner ? told.has(onceKey(id, car.id, owner.id)) : false,
          fixedAt: fix?.workOrder?.arrivedAt ?? null,
          bookedFor: fix ? null : (open?.startsAt ?? null),
        };
      }),
    };
  }

  /** What is still open for each car. */
  async openFor(cars: readonly { id: string; modelId: string; year: number; chassisNumber: string }[], db: Db = this.prisma) {
    const result = new Map<string, ReturnType<typeof viewForCar>[]>();
    if (cars.length === 0 || !(await isActive(db, 'recalls'))) return result;
    const recalls = await db.recall.findMany({
      where: { active: true, models: { some: { modelId: { in: cars.map((c) => c.modelId) } } } },
      include,
      orderBy: { id: 'asc' },
    });
    if (recalls.length === 0) return result;
    const fixes = await db.workOrderItem.findMany({
      where: {
        ...FIX,
        recallId: { in: recalls.map((r) => r.id) },
        workOrder: { booking: { vehicleId: { in: cars.map((c) => c.id) } } },
      },
      select: { recallId: true, workOrder: { select: { booking: { select: { vehicleId: true } } } } },
    });
    const done = new Set(fixes.map((f) => `${f.recallId}:${f.workOrder.booking.vehicleId}`));
    for (const car of cars) {
      const open = recalls.filter((r) => covers(scopeOf(r), car) && !done.has(`${r.id}:${car.id}`));
      if (open.length > 0) result.set(car.id, open.map(viewForCar));
    }
    return result;
  }

  /**
   * About the car's safety, so it does not wait for anyone to agree to offers.
   * New cars and new owners hear of it too.
   */
  async tellOwners(): Promise<void> {
    if (!(await isActive(this.prisma, 'recalls'))) return;
    const recalls = await this.prisma.recall.findMany({ where: { active: true }, include });
    for (const recall of recalls) {
      const cars = await this.prisma.vehicle.findMany({
        where: {
          ...carsOf(scopeOf(recall)),
          owners: { some: { to: null } },
          NOT: fixedBy(recall.id),
        },
        include: { owners: { where: { to: null } } },
      });
      const keys = cars.map((car) => onceKey(recall.id, car.id, car.owners[0]?.customerId ?? ''));
      const known = new Set(
        (
          await this.prisma.notification.findMany({
            where: { onceKey: { startsWith: `recall:${recall.id}:` } },
            select: { onceKey: true },
          })
        ).map((n) => n.onceKey),
      );
      for (const [i, car] of cars.entries()) {
        const owner = car.owners[0];
        const key = keys[i];
        if (!owner || !key || known.has(key)) continue;
        await notify(
          this.prisma,
          owner.customerId,
          'RECALL',
          { vehicleId: car.id, plate: car.plate, titleAr: recall.titleAr, titleEn: recall.titleEn },
          key,
        );
      }
    }
  }

  private log(tx: Db, { staff }: StaffActor, action: string, id: string, details?: Prisma.InputJsonObject) {
    return this.audit.log(tx, { staffId: staff.id, action, entity: 'recall', entityId: id, details });
  }
}

const onceKey = (recallId: string, vehicleId: string, customerId: string) =>
  `recall:${recallId}:${vehicleId}:${customerId}`;

const fixedBy = (recallId: string): Prisma.VehicleWhereInput => ({
  bookings: { some: { workOrder: { items: { some: { ...FIX, recallId } } } } },
});

const covers = (
  { modelIds, yearFrom, yearTo, chassisNumbers }: Cars,
  car: { modelId: string; year: number; chassisNumber: string },
): boolean =>
  modelIds.includes(car.modelId) &&
  car.year >= (yearFrom ?? 0) &&
  car.year <= (yearTo ?? Infinity) &&
  (chassisNumbers.length === 0 || chassisNumbers.includes(car.chassisNumber));

const viewForCar = (recall: RecallRow) => ({
  id: recall.id,
  titleAr: recall.titleAr,
  titleEn: recall.titleEn,
  bodyAr: recall.bodyAr,
  bodyEn: recall.bodyEn,
  /** null when it is arranged with the center. */
  serviceId: recall.service?.visible ? recall.serviceId : null,
});

const view = (recall: RecallRow) => ({
  ...viewForCar(recall),
  active: recall.active,
  createdAt: recall.createdAt,
  yearFrom: recall.yearFrom,
  yearTo: recall.yearTo,
  chassisNumbers: recall.chassisNumbers.length,
  models: recall.models.map(({ model }) => ({ id: model.id, make: model.make, name: model.name })),
});
