import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Put } from '@nestjs/common';
import { z } from 'zod';
import { CurrentStaff, type StaffActor, StaffOnly } from '../access/auth.js';
import { nameSchema } from '../common/contacts.js';
import { daySchema } from '../common/time.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { BranchesService } from './branches.service.js';

const id = { schema: z.uuid() };
const day = { schema: daySchema };

const createSchema = z.strictObject({
  nameAr: nameSchema,
  nameEn: nameSchema,
  addressAr: z.string().trim().max(300).optional(),
  addressEn: z.string().trim().max(300).optional(),
  /** A landline or a short number is fine here. */
  phone: z.string().trim().max(30).nullish(),
  latitude: z.number().min(-90).max(90).nullish(),
  longitude: z.number().min(-180).max(180).nullish(),
  capacity: z.number().int().min(1).max(500),
});
const updateSchema = createSchema.partial().extend({ active: z.boolean().optional() });

const hoursSchema = z.strictObject({
  hours: z
    .array(
      z
        .strictObject({
          weekday: z.number().int().min(0).max(6),
          opensMinute: z.number().int().min(0),
          closesMinute: z.number().int().max(1440),
        })
        .refine((h) => h.closesMinute > h.opensMinute, 'closes_before_opening'),
    )
    .refine((list) => new Set(list.map((h) => h.weekday)).size === list.length, 'repeated_day'),
});
const closeSchema = z.strictObject({ reason: z.string().trim().max(200).default('') });

@Controller('branches')
export class BranchesController {
  constructor(
    private readonly branches: BranchesService,
    private readonly prisma: PrismaService,
  ) {}

  /** The branches that the signed-in person works in. */
  @Get('mine')
  @StaffOnly()
  mine(@CurrentStaff() { access }: StaffActor) {
    const branches = access.branches();
    return this.prisma.branch.findMany({
      where: { active: true, ...(branches === 'all' ? {} : { id: { in: branches } }) },
      select: { id: true, nameAr: true, nameEn: true, capacity: true },
      orderBy: { createdAt: 'asc' },
    });
  }

  @Get()
  @StaffOnly('settings.manage')
  list(@CurrentStaff() actor: StaffActor) {
    return this.branches.listManaged(actor);
  }

  @Post()
  @StaffOnly('settings.manage')
  create(
    @CurrentStaff() actor: StaffActor,
    @Body({ schema: createSchema }) body: z.output<typeof createSchema>,
  ) {
    return this.branches.create(actor, body);
  }

  @Patch(':id')
  @StaffOnly('settings.manage')
  update(
    @CurrentStaff() actor: StaffActor,
    @Param('id', id) branchId: string,
    @Body({ schema: updateSchema }) body: z.output<typeof updateSchema>,
  ) {
    return this.branches.update(actor, branchId, body);
  }

  @Put(':id/hours')
  @StaffOnly('settings.manage')
  setHours(
    @CurrentStaff() actor: StaffActor,
    @Param('id', id) branchId: string,
    @Body({ schema: hoursSchema }) body: z.output<typeof hoursSchema>,
  ) {
    return this.branches.setHours(actor, branchId, body.hours);
  }

  @Get(':id/closures')
  @StaffOnly('settings.manage')
  closures(@CurrentStaff() actor: StaffActor, @Param('id', id) branchId: string) {
    return this.branches.listClosures(actor, branchId);
  }

  @Put(':id/closures/:day')
  @StaffOnly('settings.manage')
  close(
    @CurrentStaff() actor: StaffActor,
    @Param('id', id) branchId: string,
    @Param('day', day) date: string,
    @Body({ schema: closeSchema }) body: z.output<typeof closeSchema>,
  ) {
    return this.branches.close(actor, branchId, date, body.reason);
  }

  @Delete(':id/closures/:day')
  @HttpCode(204)
  @StaffOnly('settings.manage')
  reopen(
    @CurrentStaff() actor: StaffActor,
    @Param('id', id) branchId: string,
    @Param('day', day) date: string,
  ) {
    return this.branches.reopen(actor, branchId, date);
  }
}
