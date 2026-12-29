import { Body, Controller, Get, HttpCode, Param, Post, Put } from '@nestjs/common';
import { z } from 'zod';
import { CurrentStaff, type StaffActor, StaffOnly } from '../access/auth.js';
import { chassisSchema, nameSchema } from '../common/contacts.js';
import { RecallsService } from './recalls.service.js';

const id = { schema: z.uuid() };
const year = z.number().int().min(1950).max(2100).nullable().default(null);
const text = z.string().trim().min(2).max(1000);

const carsSchema = z.strictObject({
  modelIds: z
    .array(z.uuid())
    .min(1)
    .max(200)
    .transform((list) => [...new Set(list)]),
  yearFrom: year,
  yearTo: year,
  chassisNumbers: z.array(chassisSchema).max(20_000).default([]),
});
const createSchema = carsSchema.extend({
  titleAr: nameSchema,
  titleEn: nameSchema,
  bodyAr: text,
  bodyEn: text,
  serviceId: z.uuid().nullable().default(null),
});
const activeSchema = z.strictObject({ active: z.boolean() });

@Controller('recalls')
@StaffOnly('campaigns.manage')
export class RecallsController {
  constructor(private readonly recalls: RecallsService) {}

  @Get()
  list(@CurrentStaff() actor: StaffActor) {
    return this.recalls.list(actor);
  }

  @Post('count')
  @HttpCode(200)
  count(
    @CurrentStaff() actor: StaffActor,
    @Body({ schema: carsSchema }) body: z.output<typeof carsSchema>,
  ) {
    return this.recalls.count(actor, body);
  }

  @Post()
  create(
    @CurrentStaff() actor: StaffActor,
    @Body({ schema: createSchema }) body: z.output<typeof createSchema>,
  ) {
    return this.recalls.create(actor, body);
  }

  @Get(':id')
  read(@CurrentStaff() actor: StaffActor, @Param('id', id) recallId: string) {
    return this.recalls.read(actor, recallId);
  }

  @Put(':id/active')
  setActive(
    @CurrentStaff() actor: StaffActor,
    @Param('id', id) recallId: string,
    @Body({ schema: activeSchema }) body: z.output<typeof activeSchema>,
  ) {
    return this.recalls.setActive(actor, recallId, body.active);
  }
}
