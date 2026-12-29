import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Put } from '@nestjs/common';
import { z } from 'zod';
import {
  CurrentCustomer,
  CurrentStaff,
  type CustomerActor,
  CustomerOnly,
  type StaffActor,
  StaffOnly,
} from '../access/auth.js';
import { chassisSchema, engineSchema, plateSchema } from '../common/contacts.js';
import { HistoryService } from './history.service.js';
import { VehiclesService } from './vehicles.service.js';

const id = { schema: z.uuid() };
const odometer = z.number().int().min(0).max(3_000_000);

export const vehicleSchema = z.strictObject({
  modelId: z.uuid(),
  year: z.number().int().min(1950).max(2100),
  plate: plateSchema,
  chassisNumber: chassisSchema,
  engineNumber: engineSchema,
  odometer,
});
const changesSchema = vehicleSchema.partial();
const verifySchema = vehicleSchema.pick({ chassisNumber: true, engineNumber: true });
const engineChangeSchema = z.strictObject({
  engineNumber: engineSchema,
  odometer,
  fittedAt: z.iso.date().transform((day) => new Date(`${day}T00:00:00Z`)),
});
const day = z.iso.date().nullable();
const documentsSchema = z.strictObject({ licenceEndsOn: day, insuranceEndsOn: day });
const transferSchema = z.strictObject({ customerId: z.uuid() });

@Controller('me/vehicles')
@CustomerOnly()
export class MyVehiclesController {
  constructor(
    private readonly vehicles: VehiclesService,
    private readonly history: HistoryService,
  ) {}

  @Get()
  list(@CurrentCustomer() { customer }: CustomerActor) {
    return this.vehicles.listOwned(customer.id);
  }

  /** Visits, parts and warranties, also from before this owner. */
  @Get(':id/history')
  readHistory(@CurrentCustomer() { customer }: CustomerActor, @Param('id', id) vehicleId: string) {
    return this.history.forOwner(customer.id, vehicleId);
  }

  @Post()
  add(
    @CurrentCustomer() { customer }: CustomerActor,
    @Body({ schema: vehicleSchema }) body: z.output<typeof vehicleSchema>,
  ) {
    return this.vehicles.add(customer.id, body);
  }

  @Patch(':id')
  update(
    @CurrentCustomer() { customer }: CustomerActor,
    @Param('id', id) vehicleId: string,
    @Body({ schema: changesSchema }) body: z.output<typeof changesSchema>,
  ) {
    return this.vehicles.updateOwn(customer.id, vehicleId, body);
  }

  @Put(':id/documents')
  setDocuments(
    @CurrentCustomer() { customer }: CustomerActor,
    @Param('id', id) vehicleId: string,
    @Body({ schema: documentsSchema }) body: z.output<typeof documentsSchema>,
  ) {
    return this.vehicles.setDocuments(vehicleId, body, customer.id);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@CurrentCustomer() { customer }: CustomerActor, @Param('id', id) vehicleId: string) {
    return this.vehicles.removeOwn(customer.id, vehicleId);
  }
}

/** Cars belong to no branch, so a permission in any branch is enough here. */
@Controller('vehicles')
export class VehiclesController {
  constructor(
    private readonly vehicles: VehiclesService,
    private readonly history: HistoryService,
  ) {}

  @Get(':id')
  @StaffOnly('customers.view')
  read(@Param('id', id) vehicleId: string) {
    return this.vehicles.readFull(vehicleId);
  }

  /** Shows the reception what is still under warranty. */
  @Get(':id/history')
  @StaffOnly('customers.view')
  readHistory(@Param('id', id) vehicleId: string) {
    return this.history.read(vehicleId);
  }

  @Post(':id/verify')
  @HttpCode(200)
  @StaffOnly('bookings.manage')
  verify(
    @CurrentStaff() actor: StaffActor,
    @Param('id', id) vehicleId: string,
    @Body({ schema: verifySchema }) body: z.output<typeof verifySchema>,
  ) {
    return this.vehicles.verify(actor, vehicleId, body.chassisNumber, body.engineNumber);
  }

  @Patch(':id')
  @StaffOnly('vehicles.change_identity')
  correct(
    @CurrentStaff() actor: StaffActor,
    @Param('id', id) vehicleId: string,
    @Body({ schema: changesSchema }) body: z.output<typeof changesSchema>,
  ) {
    return this.vehicles.correct(actor, vehicleId, body);
  }

  @Put(':id/documents')
  @StaffOnly('bookings.manage')
  setDocuments(
    @Param('id', id) vehicleId: string,
    @Body({ schema: documentsSchema }) body: z.output<typeof documentsSchema>,
  ) {
    return this.vehicles.setDocuments(vehicleId, body);
  }

  @Post(':id/engine')
  @StaffOnly('vehicles.change_identity')
  changeEngine(
    @CurrentStaff() actor: StaffActor,
    @Param('id', id) vehicleId: string,
    @Body({ schema: engineChangeSchema }) body: z.output<typeof engineChangeSchema>,
  ) {
    return this.vehicles.changeEngine(actor, vehicleId, body);
  }

  @Post(':id/transfer')
  @HttpCode(200)
  @StaffOnly('vehicles.change_identity')
  transfer(
    @CurrentStaff() actor: StaffActor,
    @Param('id', id) vehicleId: string,
    @Body({ schema: transferSchema }) body: z.output<typeof transferSchema>,
  ) {
    return this.vehicles.transfer(actor, vehicleId, body.customerId);
  }
}
