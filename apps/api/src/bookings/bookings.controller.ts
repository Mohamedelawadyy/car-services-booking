import { Body, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { z } from 'zod';
import {
  CurrentCustomer,
  CurrentStaff,
  type CustomerActor,
  CustomerOnly,
  type StaffActor,
  StaffOnly,
} from '../access/auth.js';
import type { Permission } from '../access/permissions.js';
import { daySchema } from '../common/time.js';
import { BookingsService } from './bookings.service.js';

const id = { schema: z.uuid() };
const serviceIds = z
  .array(z.uuid())
  .min(1)
  .max(10)
  .refine((list) => new Set(list).size === list.length, 'repeated_service');
const startsAt = z.iso.datetime({ offset: true }).transform((v) => new Date(v));

const slotQuery = {
  schema: z.object({
    branchId: z.uuid(),
    day: daySchema,
    /** Separated by commas. */
    serviceIds: z
      .string()
      .transform((v) => v.split(','))
      .pipe(serviceIds),
  }),
};
type SlotQuery = z.output<typeof slotQuery.schema>;

const ownSchema = z.strictObject({
  vehicleId: z.uuid(),
  branchId: z.uuid(),
  serviceIds,
  startsAt,
  expectedTotal: z.number().min(0),
  offerId: z.uuid().optional(),
});
const staffSchema = ownSchema
  .omit({ expectedTotal: true, offerId: true })
 .extend({ customerId: z.uuid() });
const moveSchema = z.strictObject({ startsAt });
const dayQuery = { schema: z.object({ branchId: z.uuid(), day: daySchema }) };

@Controller('me/bookings')
@CustomerOnly()
export class MyBookingsController {
  constructor(private readonly bookings: BookingsService) {}

  @Get('slots')
  slots(@Query(slotQuery) query: SlotQuery) {
    return this.bookings.slots(query, 'customer');
  }

  @Get()
  list(@CurrentCustomer() { customer }: CustomerActor) {
    return this.bookings.listOwn(customer.id);
  }

  @Get(':id')
  read(@CurrentCustomer() { customer }: CustomerActor, @Param('id', id) bookingId: string) {
    return this.bookings.readOwn(customer.id, bookingId);
  }

  @Post()
  async create(
    @CurrentCustomer() { customer }: CustomerActor,
    @Body({ schema: ownSchema }) body: z.output<typeof ownSchema>,
  ) {
    const created = await this.bookings.create({ ...body, customerId: customer.id }, 'customer');
    return this.bookings.readOwn(customer.id, created);
  }

  @Post(':id/reschedule')
  @HttpCode(200)
  async reschedule(
    @CurrentCustomer() { customer }: CustomerActor,
    @Param('id', id) bookingId: string,
    @Body({ schema: moveSchema }) body: z.output<typeof moveSchema>,
  ) {
    await this.bookings.readOwn(customer.id, bookingId);
    await this.bookings.reschedule(bookingId, body.startsAt, 'customer');
    return this.bookings.readOwn(customer.id, bookingId);
  }

  @Post(':id/cancel')
  @HttpCode(200)
  async cancel(@CurrentCustomer() { customer }: CustomerActor, @Param('id', id) bookingId: string) {
    await this.bookings.readOwn(customer.id, bookingId);
    await this.bookings.cancel(bookingId, 'customer');
    return this.bookings.readOwn(customer.id, bookingId);
  }
}

@Controller('bookings')
export class BookingsController {
  constructor(private readonly bookings: BookingsService) {}

  @Get('slots')
  @StaffOnly('bookings.manage')
  slots(@CurrentStaff() { access }: StaffActor, @Query(slotQuery) query: SlotQuery) {
    access.require('bookings.manage', query.branchId);
    return this.bookings.slots(query, 'staff');
  }

  @Get()
  @StaffOnly('bookings.view')
  list(
    @CurrentStaff() { access }: StaffActor,
    @Query(dayQuery) { branchId, day }: z.output<typeof dayQuery.schema>,
  ) {
    access.require('bookings.view', branchId);
    return this.bookings.listDay(branchId, day);
  }

  @Get(':id')
  @StaffOnly('bookings.view')
  read(@CurrentStaff() actor: StaffActor, @Param('id', id) bookingId: string) {
    return this.allowed(actor, bookingId, 'bookings.view');
  }

  @Post()
  @StaffOnly('bookings.manage')
  async create(
    @CurrentStaff() actor: StaffActor,
    @Body({ schema: staffSchema }) body: z.output<typeof staffSchema>,
  ) {
    actor.access.require('bookings.manage', body.branchId);
    return this.bookings.readForStaff(await this.bookings.create(body, 'staff', actor));
  }

  @Post(':id/reschedule')
  @HttpCode(200)
  @StaffOnly('bookings.manage')
  async reschedule(
    @CurrentStaff() actor: StaffActor,
    @Param('id', id) bookingId: string,
    @Body({ schema: moveSchema }) body: z.output<typeof moveSchema>,
  ) {
    await this.allowed(actor, bookingId, 'bookings.manage');
    await this.bookings.reschedule(bookingId, body.startsAt, 'staff', actor);
    return this.bookings.readForStaff(bookingId);
  }

  @Post(':id/cancel')
  @HttpCode(200)
  @StaffOnly('bookings.manage')
  async cancel(@CurrentStaff() actor: StaffActor, @Param('id', id) bookingId: string) {
    await this.allowed(actor, bookingId, 'bookings.manage');
    await this.bookings.cancel(bookingId, 'staff', actor);
    return this.bookings.readForStaff(bookingId);
  }

  @Post(':id/no-show')
  @HttpCode(200)
  @StaffOnly('bookings.manage')
  async noShow(@CurrentStaff() actor: StaffActor, @Param('id', id) bookingId: string) {
    await this.allowed(actor, bookingId, 'bookings.manage');
    await this.bookings.noShow(bookingId, actor);
    return this.bookings.readForStaff(bookingId);
  }

  private async allowed({ access }: StaffActor, bookingId: string, permission: Permission) {
    const booking = await this.bookings.readForStaff(bookingId);
    access.require(permission, booking.branch.id);
    return booking;
  }
}
