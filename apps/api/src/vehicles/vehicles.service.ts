import { Injectable } from '@nestjs/common';
import type { StaffActor } from '../access/auth.js';
import { AuditService } from '../audit/audit.service.js';
import { badRequest, conflict, notFound } from '../common/errors.js';
import type { Prisma, Vehicle } from '../generated/prisma/client.js';
import { type Db, isUniqueViolation } from '../prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { fromDateColumn, toDateColumn } from '../common/time.js';
import { RecallsService } from '../recalls/recalls.service.js';
import { DueService } from './due.service.js';

export interface VehicleInput {
  modelId: string;
  year: number;
  plate: string;
  chassisNumber: string;
  engineNumber: string;
  odometer: number;
}

export interface Documents {
  licenceEndsOn: string | null;
  insuranceEndsOn: string | null;
}

const MAX_CARS = 10;

export const vehicleInclude = {
  model: true,
  engines: { include: { engine: true }, orderBy: { fittedAt: 'desc' } },
} satisfies Prisma.VehicleInclude;
export type VehicleWithEngines = Prisma.VehicleGetPayload<{ include: typeof vehicleInclude }>;

/** Bookings and changes of owner take this lock, so they never cross. */
export const lockVehicle = (tx: Db, id: string) =>
  tx.$queryRaw`SELECT id FROM vehicles WHERE id = ${id}::uuid FOR NO KEY UPDATE`;

const registered = () =>
  conflict('car_registered', 'This chassis number is registered. The center can sort it out');

/** Two people using one number at the same moment end up here. */
async function explainDuplicates<T>(work: Promise<T>): Promise<T> {
  try {
    return await work;
  } catch (error) {
    if (!isUniqueViolation(error)) throw error;
    throw JSON.stringify(error).includes('chassis') ? registered() : engineInUse();
  }
}
const engineInUse = () => conflict('engine_in_use', 'Another car has this engine number');

@Injectable()
export class VehiclesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly due: DueService,
    private readonly recalls: RecallsService,
  ) {}

  async listOwned(customerId: string) {
    const rows = await this.prisma.vehicle.findMany({
      where: { owners: { some: { customerId, to: null } } },
      include: vehicleInclude,
      orderBy: { createdAt: 'asc' },
    });
    const due = await this.due.forCars(rows);
    const recalls = await this.recalls.openFor(rows);
    return rows.map((r) => ({
      ...viewVehicle(r),
      due: due.get(r.id) ?? [],
      recalls: recalls.get(r.id) ?? [],
    }));
  }

  /** The last days of the car's papers, by the owner or, without one, by the reception. */
  async setDocuments(id: string, documents: Documents, customerId?: string) {
    return this.prisma.$transaction(async (tx) => {
      if (customerId) await this.owned(tx, customerId, id);
      else await this.locked(tx, id);
      const column = (day: string | null) => (day === null ? null : toDateColumn(day));
      await tx.vehicle.update({
        where: { id },
        data: {
          licenceEndsOn: column(documents.licenceEndsOn),
          insuranceEndsOn: column(documents.insuranceEndsOn),
        },
      });
      return this.read(tx, id);
    });
  }

  /** By the customer, or by the reception for someone on the phone. */
  add(customerId: string, input: VehicleInput) {
    return explainDuplicates(
      this.prisma.$transaction(async (tx) => {
        await this.checkModel(tx, input.modelId, input.year);
        const owned = await tx.vehicleOwner.count({ where: { customerId, to: null } });
        if (owned >= MAX_CARS) throw conflict('too_many_cars', `No more than ${MAX_CARS} cars`);

        const { engineNumber, ...details } = input;
        const existing = await tx.vehicle.findUnique({
          where: { chassisNumber: input.chassisNumber },
        });
        const vehicle =
          existing ??
          (await tx.vehicle.create({
            data: details,
          }));
        if (existing) await this.takeOver(tx, existing, customerId, details);

        const verified = Boolean(existing?.identityVerifiedAt);
        const current = await this.currentEngine(tx, vehicle.id);
        if (!current) {
          await tx.vehicleEngine.create({
            data: {
              vehicleId: vehicle.id,
              engineId: await this.engineId(tx, engineNumber),
              fittedAt: new Date(Date.UTC(input.year, 0, 1)),
              fittedOdometer: 0,
            },
          });
        } else if (!verified) {
          await this.correctEngine(tx, vehicle.id, engineNumber);
        }
        await tx.vehicleOwner.create({ data: { vehicleId: vehicle.id, customerId } });
        return this.read(tx, vehicle.id);
      }),
    );
  }

  /**
   * The owner may fix a mistake until the reception has matched the numbers
   * against the car. After that, only the center changes them.
   */
  updateOwn(customerId: string, id: string, changes: Partial<VehicleInput>) {
    return explainDuplicates(
      this.prisma.$transaction(async (tx) => {
        const vehicle = await this.owned(tx, customerId, id);
        const { plate, odometer, ...identity } = changes;
        if (vehicle.identityVerifiedAt) {
          if (Object.values(identity).some((v) => v !== undefined)) {
            throw conflict('car_verified', 'The center has confirmed these numbers');
          }
          if (odometer !== undefined && odometer < vehicle.odometer) {
            throw badRequest('odometer_too_low', 'The odometer cannot go back');
          }
        }
        await this.applyDetails(tx, vehicle, { plate, odometer, ...identity });
        return this.read(tx, id);
      }),
    );
  }

  /** The car keeps its history. Only the link to this customer ends. */
  async removeOwn(customerId: string, id: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await this.owned(tx, customerId, id);
      if ((await tx.booking.count({ where: { vehicleId: id, status: { in: OPEN } } })) > 0) {
        throw conflict('car_has_bookings', 'Cancel its bookings first');
      }
      await this.endOwnership(tx, id);
    });
  }

  /** For staff: the car with everyone who owned it. */
  async readFull(id: string) {
    const vehicle = await this.prisma.vehicle.findUnique({
      where: { id },
      include: {
        ...vehicleInclude,
        owners: { include: { customer: true }, orderBy: { from: 'desc' } },
      },
    });
    if (!vehicle) throw notFound('Car');
    return {
      ...viewVehicle(vehicle),
      owners: vehicle.owners.map((o) => ({
        customerId: o.customerId,
        name: o.customer.name,
        phone: o.customer.phone,
        from: o.from,
        to: o.to,
      })),
    };
  }

  /**
   * The reception types what is stamped on the car. Any difference goes to
   * someone who may change identities.
   */
  verify(actor: StaffActor, id: string, chassisNumber: string, engineNumber: string) {
    return this.prisma.$transaction(async (tx) => {
      const vehicle = await this.locked(tx, id);
      const engine = await this.currentEngine(tx, id);
      if (vehicle.chassisNumber !== chassisNumber || engine?.engine.number !== engineNumber) {
        throw conflict('numbers_differ', 'The numbers do not match what is registered');
      }
      if (!vehicle.identityVerifiedAt) {
        await tx.vehicle.update({ where: { id }, data: { identityVerifiedAt: new Date() } });
        await this.log(tx, actor, 'vehicle.verified', id);
      }
      return this.read(tx, id);
    });
  }

  /** Fixes what was typed wrong. A different engine is `changeEngine`. */
  correct(actor: StaffActor, id: string, changes: Partial<VehicleInput>) {
    return explainDuplicates(
      this.prisma.$transaction(async (tx) => {
        const vehicle = await this.locked(tx, id);
        const before = await this.read(tx, id);
        await this.applyDetails(tx, vehicle, changes);
        const after = await this.read(tx, id);
        const fields = Object.keys(changes) as (keyof VehicleInput)[];
        const pick = (view: VehicleView) =>
          Object.fromEntries(fields.map((f) => [f, f === 'modelId' ? view.model.id : view[f]]));
        await this.log(tx, actor, 'vehicle.corrected', id, {
          from: pick(before),
          to: pick(after),
        });
        return after;
      }),
    );
  }

  /** For an engine fitted somewhere else. Ours is recorded by its work order. */
  changeEngine(
    actor: StaffActor,
    id: string,
    input: { engineNumber: string; odometer: number; fittedAt: Date },
  ) {
    return explainDuplicates(
      this.prisma.$transaction(async (tx) => {
        const vehicle = await this.locked(tx, id);
        await this.fitEngine(tx, actor, id, input);
        if (input.odometer > vehicle.odometer) {
          await tx.vehicle.update({ where: { id }, data: { odometer: input.odometer } });
        }
        return this.read(tx, id);
      }),
    );
  }

  /** During a visit. The visit itself stays with the engine that came in. */
  fitDuringVisit(tx: Db, actor: StaffActor, id: string, engineNumber: string, workOrderId: string, odometer: number) {
    return explainDuplicates(
      this.locked(tx, id).then(() =>
        this.fitEngine(tx, actor, id, { engineNumber, odometer, fittedAt: new Date(), workOrderId }),
      ),
    );
  }

  private async fitEngine(
    tx: Db,
    actor: StaffActor,
    id: string,
    input: { engineNumber: string; odometer: number; fittedAt: Date; workOrderId?: string },
  ): Promise<void> {
    const current = await this.currentEngine(tx, id);
    if (current?.engine.number === input.engineNumber) {
      throw badRequest('same_engine', 'The car already has this engine');
    }
    if (input.fittedAt > new Date() || (current && input.fittedAt <= current.fittedAt)) {
      throw badRequest('invalid_date', 'The date must follow the last engine change');
    }
    if (current && input.odometer < current.fittedOdometer) {
      throw badRequest('odometer_too_low', 'The odometer cannot go back');
    }
    if (current) {
      await tx.vehicleEngine.update({
        where: { id: current.id },
        data: { removedAt: input.fittedAt, removedOdometer: input.odometer },
      });
    }
    await tx.vehicleEngine.create({
      data: {
        vehicleId: id,
        engineId: await this.engineId(tx, input.engineNumber),
        fittedAt: input.fittedAt,
        fittedOdometer: input.odometer,
        fittedElsewhere: input.workOrderId === undefined,
        workOrderId: input.workOrderId,
      },
    });
    await this.log(tx, actor, 'vehicle.engine_changed', id, {
      from: current?.engine.number ?? null,
      to: input.engineNumber,
      odometer: input.odometer,
    });
  }

  /** After the center has seen the papers. The service history follows the car. */
  async transfer(actor: StaffActor, id: string, customerId: string) {
    await this.prisma.$transaction(async (tx) => {
      await this.locked(tx, id);
      const buyer = await tx.customer.findFirst({ where: { id: customerId, deletedAt: null } });
      if (!buyer) throw notFound('Customer');
      const owner = await tx.vehicleOwner.findFirst({ where: { vehicleId: id, to: null } });
      if (owner?.customerId === customerId) {
        throw badRequest('same_owner', 'The car already belongs to this customer');
      }
      if ((await tx.booking.count({ where: { vehicleId: id, status: { in: [...IN_CENTER] } } })) > 0) {
        throw conflict('car_in_service', 'Hand the car over before moving it');
      }
      const cancelled = await tx.booking.updateMany({
        where: { vehicleId: id, status: 'CONFIRMED' },
        data: { status: 'CANCELLED' },
      });
      await this.endOwnership(tx, id);
      await tx.vehicleOwner.create({ data: { vehicleId: id, customerId } });
      await this.log(tx, actor, 'vehicle.transferred', id, {
        from: owner?.customerId ?? null,
        to: customerId,
        cancelledBookings: cancelled.count,
      });
    });
    return this.readFull(id);
  }

  /** An existing car that someone adds by its chassis number. */
  private async takeOver(
    tx: Db,
    vehicle: Vehicle,
    customerId: string,
    details: Omit<VehicleInput, 'engineNumber'>,
  ) {
    await lockVehicle(tx, vehicle.id);
    const last = await tx.vehicleOwner.findFirst({
      where: { vehicleId: vehicle.id },
      orderBy: { from: 'desc' },
    });
    if (last && last.to === null) {
      throw last.customerId === customerId
        ? conflict('car_already_added', 'This car is already in your list')
        : registered();
    }
    if (vehicle.identityVerifiedAt) {
      // Its history is real, and a chassis number can be read off the
      // windscreen. So only the last owner gets it back without the center.
      if (last?.customerId !== customerId) throw registered();
      return;
    }
    await tx.vehicle.update({ where: { id: vehicle.id }, data: details });
  }

  private async applyDetails(tx: Db, vehicle: Vehicle, changes: Partial<VehicleInput>) {
    const { engineNumber, ...details } = changes;
    if (details.modelId !== undefined || details.year !== undefined) {
      await this.checkModel(tx, details.modelId ?? vehicle.modelId, details.year ?? vehicle.year);
    }
    await tx.vehicle.update({ where: { id: vehicle.id }, data: details });
    if (engineNumber !== undefined) await this.correctEngine(tx, vehicle.id, engineNumber);
  }

  /** The car had this engine all along, under a wrong number. */
  private async correctEngine(tx: Db, vehicleId: string, number: string) {
    const current = await this.currentEngine(tx, vehicleId);
    if (!current || current.engine.number === number) return;
    const engineId = await this.engineId(tx, number);
    await tx.vehicleEngine.update({ where: { id: current.id }, data: { engineId } });
    await tx.workOrder.updateMany({
      where: { engineId: current.engineId, booking: { vehicleId } },
      data: { engineId },
    });
    await tx.engine.deleteMany({
      where: { id: current.engineId, fittings: { none: {} }, workOrders: { none: {} } },
    });
  }

  private async engineId(tx: Db, number: string): Promise<string> {
    const engine = await tx.engine.upsert({
      where: { number },
      create: { number },
      update: {},
      include: { fittings: { where: { removedAt: null } } },
    });
    if (engine.fittings.length > 0) throw engineInUse();
    return engine.id;
  }

  private currentEngine(tx: Db, vehicleId: string) {
    return tx.vehicleEngine.findFirst({
      where: { vehicleId, removedAt: null },
      include: { engine: true },
    });
  }

  private async checkModel(tx: Db, modelId: string, year: number) {
    const model = await tx.carModel.findFirst({ where: { id: modelId, active: true } });
    if (!model) throw badRequest('unknown_model', 'This car model does not exist');
    if (year < model.yearFrom || (model.yearTo !== null && year > model.yearTo)) {
      throw badRequest('year_not_in_model', 'This model was not made in that year');
    }
  }

  private async locked(tx: Db, id: string): Promise<Vehicle> {
    await lockVehicle(tx, id);
    const vehicle = await tx.vehicle.findUnique({ where: { id } });
    if (!vehicle) throw notFound('Car');
    return vehicle;
  }

  private async owned(tx: Db, customerId: string, id: string): Promise<Vehicle> {
    await lockVehicle(tx, id);
    const vehicle = await tx.vehicle.findFirst({
      where: { id, owners: { some: { customerId, to: null } } },
    });
    if (!vehicle) throw notFound('Car');
    return vehicle;
  }

  /** The papers are the owner's, so their dates go with them. */
  private async endOwnership(tx: Db, vehicleId: string) {
    await tx.vehicle.update({
      where: { id: vehicleId },
      data: { licenceEndsOn: null, insuranceEndsOn: null },
    });
    await tx.vehicleOwner.updateMany({
      where: { vehicleId, to: null },
      data: { to: new Date() },
    });
  }

  private async read(tx: Db, id: string) {
    return viewVehicle(
      await tx.vehicle.findUniqueOrThrow({ where: { id }, include: vehicleInclude }),
    );
  }

  private log(tx: Db, actor: StaffActor, action: string, id: string, details?: Prisma.InputJsonObject) {
    return this.audit.log(tx, {
      staffId: actor.staff.id,
      action,
      entity: 'vehicle',
      entityId: id,
      details,
    });
  }
}

/** The car is inside the center. */
export const IN_CENTER = ['ARRIVED', 'IN_SERVICE', 'AWAITING_APPROVAL', 'READY'] as const;
export const OPEN = ['CONFIRMED', ...IN_CENTER] as ('CONFIRMED' | (typeof IN_CENTER)[number])[];

export type VehicleView = ReturnType<typeof viewVehicle>;

/** Never says who owned the car before. */
export const viewVehicle = (vehicle: VehicleWithEngines) => ({
  id: vehicle.id,
  model: { id: vehicle.model.id, make: vehicle.model.make, name: vehicle.model.name },
  year: vehicle.year,
  plate: vehicle.plate,
  chassisNumber: vehicle.chassisNumber,
  engineNumber: vehicle.engines.find((e) => e.removedAt === null)?.engine.number ?? null,
  odometer: vehicle.odometer,
  /** The center matched the numbers against the car. */
  verified: vehicle.identityVerifiedAt !== null,
  licenceEndsOn: vehicle.licenceEndsOn && fromDateColumn(vehicle.licenceEndsOn),
  insuranceEndsOn: vehicle.insuranceEndsOn && fromDateColumn(vehicle.insuranceEndsOn),
  engines: vehicle.engines.map((e) => ({
    number: e.engine.number,
    fittedAt: e.fittedAt,
    fittedOdometer: e.fittedOdometer,
    removedAt: e.removedAt,
    removedOdometer: e.removedOdometer,
    fittedElsewhere: e.fittedElsewhere,
  })),
});
