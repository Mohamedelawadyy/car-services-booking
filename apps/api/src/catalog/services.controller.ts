import { Body, Controller, Get, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { z } from 'zod';
import { CurrentStaff, type StaffActor, StaffOnly } from '../access/auth.js';
import { nameSchema } from '../common/contacts.js';
import { ServiceKind } from '../generated/prisma/client.js';
import { BranchesService } from './branches.service.js';
import { ServicesService } from './services.service.js';

const id = { schema: z.uuid() };
const optionalId = { schema: z.uuid().optional() };
const money = z.number().min(0).max(10_000_000).multipleOf(0.01);
const text = z.string().trim().max(500).optional();

const serviceSchema = z.strictObject({
  kind: z.enum(ServiceKind),
  nameAr: nameSchema,
  nameEn: nameSchema,
  descriptionAr: text,
  descriptionEn: text,
  durationMinutes: z.number().int().min(5).max(10_080),
  warrantyDays: z.number().int().min(0).max(3650),
  visible: z.boolean().optional(),
});
const createSchema = serviceSchema.extend({ price: money });
const updateSchema = serviceSchema.partial();
const pricesSchema = z.strictObject({
  price: money,
  exceptions: z
    .array(
      z
        .strictObject({
          modelId: z.uuid().nullable(),
          branchId: z.uuid().nullable(),
          price: money,
        })
        .refine((e) => e.modelId !== null || e.branchId !== null, 'needs_model_or_branch'),
    )
    .max(1000)
    .refine(
      (list) => new Set(list.map((e) => `${e.modelId}:${e.branchId}`)).size === list.length,
      'repeated_exception',
    ),
});

const rulesSchema = z.strictObject({
  rules: z
    .array(
      z
        .strictObject({
          modelId: z.uuid().nullable(),
          everyKm: z.number().int().min(500).max(500_000).nullable(),
          everyMonths: z.number().int().min(1).max(120).nullable(),
        })
        .refine((r) => r.everyKm !== null || r.everyMonths !== null, 'needs_distance_or_months'),
    )
    .max(500)
    .refine((list) => new Set(list.map((r) => r.modelId)).size === list.length, 'repeated_model'),
});

const year = z.number().int().min(1950).max(2100);
const modelFields = z.strictObject({
  make: z.string().trim().min(1).max(60),
  name: z.string().trim().min(1).max(60),
  yearFrom: year,
  yearTo: year.nullish(),
});
const modelSchema = modelFields.refine((m) => !m.yearTo || m.yearTo >= m.yearFrom, 'invalid_years');
const modelUpdateSchema = modelFields.partial().extend({ active: z.boolean().optional() });

/** What the customer app shows. Nothing here needs signing in. */
@Controller('catalog')
export class CatalogController {
  constructor(
    private readonly services: ServicesService,
    private readonly branches: BranchesService,
  ) {}

  @Get('branches')
  listBranches() {
    return this.branches.listPublic();
  }

  @Get('car-models')
  listModels() {
    return this.services.listModels(false);
  }

  @Get('services')
  listServices(
    @Query('modelId', optionalId) modelId?: string,
    @Query('branchId', optionalId) branchId?: string,
  ) {
    return this.services.listPublic(modelId ?? null, branchId ?? null);
  }
}

@Controller('services')
@StaffOnly('catalog.manage')
export class ServicesController {
  constructor(private readonly services: ServicesService) {}

  @Get()
  list() {
    return this.services.list();
  }

  @Post()
  create(
    @CurrentStaff() actor: StaffActor,
    @Body({ schema: createSchema }) body: z.output<typeof createSchema>,
  ) {
    return this.services.create(actor, body);
  }

  @Patch(':id')
  update(
    @CurrentStaff() actor: StaffActor,
    @Param('id', id) serviceId: string,
    @Body({ schema: updateSchema }) body: z.output<typeof updateSchema>,
  ) {
    return this.services.update(actor, serviceId, body);
  }

  @Put(':id/prices')
  setPrices(
    @CurrentStaff() actor: StaffActor,
    @Param('id', id) serviceId: string,
    @Body({ schema: pricesSchema }) body: z.output<typeof pricesSchema>,
  ) {
    return this.services.setPrices(actor, serviceId, body.price, body.exceptions);
  }

  @Put(':id/rules')
  setRules(
    @CurrentStaff() actor: StaffActor,
    @Param('id', id) serviceId: string,
    @Body({ schema: rulesSchema }) body: z.output<typeof rulesSchema>,
  ) {
    return this.services.setRules(actor, serviceId, body.rules);
  }
}

@Controller('car-models')
@StaffOnly('catalog.manage')
export class CarModelsController {
  constructor(private readonly services: ServicesService) {}

  @Get()
  list() {
    return this.services.listModels(true);
  }

  @Post()
  create(
    @CurrentStaff() actor: StaffActor,
    @Body({ schema: modelSchema }) body: z.output<typeof modelSchema>,
  ) {
    return this.services.createModel(actor, body);
  }

  @Patch(':id')
  update(
    @CurrentStaff() actor: StaffActor,
    @Param('id', id) modelId: string,
    @Body({ schema: modelUpdateSchema }) body: z.output<typeof modelUpdateSchema>,
  ) {
    return this.services.updateModel(actor, modelId, body);
  }
}
