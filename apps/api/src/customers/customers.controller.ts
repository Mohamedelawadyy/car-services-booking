import { Body, Controller, Get, Param, Post, Put, Query } from '@nestjs/common';
import { z } from 'zod';
import { CurrentStaff, type StaffActor, StaffOnly } from '../access/auth.js';
import { AuditService } from '../audit/audit.service.js';
import {
  emailSchema,
  nameSchema,
  normalizeChassis,
  normalizePhone,
  normalizePlate,
  phoneSchema,
} from '../common/contacts.js';
import { conflict, notFound } from '../common/errors.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { vehicleSchema } from '../vehicles/vehicles.controller.js';
import { vehicleInclude, VehiclesService, viewVehicle } from '../vehicles/vehicles.service.js';
import { viewCustomer } from './customer-auth.service.js';

const id = { schema: z.uuid() };
const searchSchema = z.string().trim().min(3).max(100);
const createSchema = z.strictObject({
  name: nameSchema,
  phone: phoneSchema,
  email: emailSchema.nullish(),
});

const marketingSchema = z.strictObject({ agreed: z.boolean() });

const include = {
  ownerships: { where: { to: null }, include: { vehicle: { include: vehicleInclude } } },
} satisfies Prisma.CustomerInclude;

/** Customers belong to the center, not to one branch. */
@Controller('customers')
export class CustomersController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly vehicles: VehiclesService,
    private readonly audit: AuditService,
  ) {}

  /** By name, phone, plate or chassis number. */
  @Get()
  @StaffOnly('customers.view')
  async search(@Query('search', { schema: searchSchema }) search: string) {
    const phone = normalizePhone(search);
    const chassis = normalizeChassis(search);
    const vehicles: Prisma.VehicleWhereInput[] = [{ plate: { contains: normalizePlate(search) } }];
    if (chassis) vehicles.push({ chassisNumber: { contains: chassis } });
    const rows = await this.prisma.customer.findMany({
      where: {
        deletedAt: null,
        OR: [
          { name: { contains: search, mode: 'insensitive' } },
          ...(phone ? [{ phone }] : []),
          { ownerships: { some: { to: null, vehicle: { OR: vehicles } } } },
        ],
      },
      include,
      orderBy: { name: 'asc' },
      take: 20,
    });
    return rows.map(view);
  }

  @Get(':id')
  @StaffOnly('customers.view')
  async read(@Param('id', id) customerId: string) {
    const customer = await this.prisma.customer.findFirst({
      where: { id: customerId, deletedAt: null },
      include,
    });
    if (!customer) throw notFound('Customer');
    return view(customer);
  }

  /**
   * For someone who calls or walks in. The account becomes theirs the first
   * time they sign in to the app with this phone or email.
   */
  @Post()
  @StaffOnly('bookings.manage')
  async create(
    @CurrentStaff() { staff }: StaffActor,
    @Body({ schema: createSchema }) body: z.output<typeof createSchema>,
  ) {
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`customer:${body.phone}`}, 0))::text`;
      const contacts: Prisma.CustomerWhereInput[] = [{ phone: body.phone }];
      if (body.email) contacts.push({ email: body.email });
      if ((await tx.customer.count({ where: { deletedAt: null, OR: contacts } })) > 0) {
        throw conflict('customer_exists', 'Search for this phone or email first');
      }
      const customer = await tx.customer.create({ data: body, include });
      await this.audit.log(tx, {
        staffId: staff.id,
        action: 'customer.created',
        entity: 'customer',
        entityId: customer.id,
      });
      return view(customer);
    });
  }

  /** What the customer said at the desk or on the phone. */
  @Put(':id/marketing')
  @StaffOnly('bookings.manage')
  async setMarketing(
    @CurrentStaff() { staff }: StaffActor,
    @Param('id', id) customerId: string,
    @Body({ schema: marketingSchema }) { agreed }: z.output<typeof marketingSchema>,
  ) {
    await this.read(customerId);
    await this.prisma.$transaction(async (tx) => {
      await tx.customer.update({
        where: { id: customerId },
        data: { marketingAt: agreed ? new Date() : null },
      });
      await this.audit.log(tx, {
        staffId: staff.id,
        action: agreed ? 'customer.offers_agreed' : 'customer.offers_refused',
        entity: 'customer',
        entityId: customerId,
      });
    });
    return this.read(customerId);
  }

  @Post(':id/vehicles')
  @StaffOnly('bookings.manage')
  async addVehicle(
    @Param('id', id) customerId: string,
    @Body({ schema: vehicleSchema }) body: z.output<typeof vehicleSchema>,
  ) {
    await this.read(customerId);
    return this.vehicles.add(customerId, body);
  }
}

const view = (customer: Prisma.CustomerGetPayload<{ include: typeof include }>) => ({
  ...viewCustomer(customer),
  vehicles: customer.ownerships.map((o) => viewVehicle(o.vehicle)),
});
