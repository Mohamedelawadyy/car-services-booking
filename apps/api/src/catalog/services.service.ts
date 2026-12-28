import { Injectable } from '@nestjs/common';
import type { StaffActor } from '../access/auth.js';
import { AuditService } from '../audit/audit.service.js';
import { badRequest, notFound } from '../common/errors.js';
import type { Prisma, ServiceKind } from '../generated/prisma/client.js';
import type { Db } from '../prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { priceFor } from './prices.js';

export interface ServiceInput {
  kind: ServiceKind;
  nameAr: string;
  nameEn: string;
  descriptionAr?: string;
  descriptionEn?: string;
  durationMinutes: number;
  warrantyDays: number;
  visible?: boolean;
}

/** A price for one model, one branch, or one model in one branch. */
export interface PriceException {
  modelId: string | null;
  branchId: string | null;
  price: number;
}

/** Remind after this distance or time. Without a model, for every model. */
export interface RuleInput {
  modelId: string | null;
  everyKm: number | null;
  everyMonths: number | null;
}

export interface CarModelInput {
  make: string;
  name: string;
  yearFrom: number;
  yearTo?: number | null;
}

const include = { prices: true, rules: true } satisfies Prisma.ServiceInclude;
type ServiceWithPrices = Prisma.ServiceGetPayload<{ include: typeof include }>;

/** Services, their prices, and the car models. The same for every branch. */
@Injectable()
export class ServicesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /** For customers: what they would pay for this model in this branch. */
  async listPublic(modelId: string | null, branchId: string | null) {
    const rows = await this.prisma.service.findMany({
      where: { visible: true },
      include,
      orderBy: { id: 'asc' },
    });
    return rows.flatMap((service) => {
      const price = priceFor(service.prices, modelId, branchId);
      return price ? [{ ...viewService(service), price: price.toNumber() }] : [];
    });
  }

  async list() {
    const rows = await this.prisma.service.findMany({ include, orderBy: { id: 'asc' } });
    return rows.map(viewManaged);
  }

  async create(actor: StaffActor, input: ServiceInput & { price: number }) {
    actor.access.require('catalog.manage', null);
    const { price, ...data } = input;
    return this.prisma.$transaction(async (tx) => {
      const service = await tx.service.create({
        data: { ...data, prices: { create: { price } } },
        include,
      });
      await this.log(tx, actor, 'service.created', 'service', service.id, { ...input });
      return viewManaged(service);
    });
  }

  async update(actor: StaffActor, id: string, changes: Partial<ServiceInput>) {
    actor.access.require('catalog.manage', null);
    return this.prisma.$transaction(async (tx) => {
      const service = await tx.service.update({ where: { id }, data: changes, include });
      await this.log(tx, actor, 'service.updated', 'service', id, { ...changes });
      return viewManaged(service);
    });
  }

  /** Bookings already made keep the price they were made with. */
  async setPrices(actor: StaffActor, id: string, price: number, exceptions: PriceException[]) {
    actor.access.require('catalog.manage', null);
    return this.prisma.$transaction(async (tx) => {
      const before = await tx.service.findUnique({ where: { id }, include });
      if (!before) throw notFound('Service');
      await this.checkScopes(tx, exceptions);
      const service = await tx.service.update({
        where: { id },
        data: { prices: { deleteMany: {}, create: [{ price }, ...exceptions] } },
        include,
      });
      await this.log(tx, actor, 'service.prices_changed', 'service', id, {
        from: viewPrices(before),
        to: viewPrices(service),
      });
      return viewManaged(service);
    });
  }

  async setRules(actor: StaffActor, id: string, rules: RuleInput[]) {
    actor.access.require('catalog.manage', null);
    return this.prisma.$transaction(async (tx) => {
      await this.checkScopes(
        tx,
        rules.map(({ modelId }) => ({ modelId, branchId: null })),
      );
      const service = await tx.service.update({
        where: { id },
        data: { rules: { deleteMany: {}, create: rules } },
        include,
      });
      await this.log(tx, actor, 'service.rules_changed', 'service', id, {
        rules: rules.map((r) => ({ ...r })),
      });
      return viewManaged(service);
    });
  }

  listModels(all: boolean) {
    return this.prisma.carModel.findMany({
      where: all ? {} : { active: true },
      orderBy: [{ make: 'asc' }, { name: 'asc' }, { yearFrom: 'asc' }],
    });
  }

  async createModel(actor: StaffActor, input: CarModelInput) {
    actor.access.require('catalog.manage', null);
    return this.prisma.$transaction(async (tx) => {
      const model = await tx.carModel.create({ data: input });
      await this.log(tx, actor, 'car_model.created', 'car_model', model.id, { ...input });
      return model;
    });
  }

  async updateModel(
    actor: StaffActor,
    id: string,
    changes: Partial<CarModelInput> & { active?: boolean },
  ) {
    actor.access.require('catalog.manage', null);
    return this.prisma.$transaction(async (tx) => {
      const model = await tx.carModel.update({ where: { id }, data: changes });
      if (model.yearTo !== null && model.yearTo < model.yearFrom) {
        throw badRequest('invalid_years', 'The last year is before the first');
      }
      await this.log(tx, actor, 'car_model.updated', 'car_model', id, { ...changes });
      return model;
    });
  }

  private async checkScopes(tx: Db, exceptions: Pick<PriceException, 'modelId' | 'branchId'>[]) {
    const models = [...new Set(exceptions.flatMap((e) => e.modelId ?? []))];
    const branches = [...new Set(exceptions.flatMap((e) => e.branchId ?? []))];
    if ((await tx.carModel.count({ where: { id: { in: models } } })) !== models.length) {
      throw badRequest('unknown_model', 'This car model does not exist');
    }
    if ((await tx.branch.count({ where: { id: { in: branches } } })) !== branches.length) {
      throw badRequest('unknown_branch', 'This branch does not exist');
    }
  }

  private log(
    tx: Db,
    actor: StaffActor,
    action: string,
    entity: string,
    entityId: string,
    details: Prisma.InputJsonObject,
  ) {
    return this.audit.log(tx, { staffId: actor.staff.id, action, entity, entityId, details });
  }
}

const viewService = (service: ServiceWithPrices) => ({
  id: service.id,
  kind: service.kind,
  nameAr: service.nameAr,
  nameEn: service.nameEn,
  descriptionAr: service.descriptionAr,
  descriptionEn: service.descriptionEn,
  durationMinutes: service.durationMinutes,
  warrantyDays: service.warrantyDays,
});

const viewPrices = (service: ServiceWithPrices) => ({
  price: priceFor(service.prices, null, null)?.toNumber() ?? null,
  exceptions: service.prices
    .filter((p) => p.modelId !== null || p.branchId !== null)
    .map((p) => ({ modelId: p.modelId, branchId: p.branchId, price: p.price.toNumber() })),
});

const viewManaged = (service: ServiceWithPrices) => ({
  ...viewService(service),
  visible: service.visible,
  ...viewPrices(service),
  rules: service.rules.map(({ modelId, everyKm, everyMonths }) => ({
    modelId,
    everyKm,
    everyMonths,
  })),
});
