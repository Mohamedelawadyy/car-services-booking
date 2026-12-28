import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Put,
} from '@nestjs/common';
import { z } from 'zod';
import { CurrentStaff, type StaffActor, StaffOnly } from '../access/auth.js';
import { PERMISSIONS } from '../access/permissions.js';
import { emailSchema, nameSchema, phoneSchema } from '../common/contacts.js';
import { StaffService } from './staff.service.js';

const id = { schema: z.uuid() };
const assignments = z
  .array(z.strictObject({ roleId: z.uuid(), branchId: z.uuid().nullable() }))
  .min(1)
  .max(50)
  .refine((list) => new Set(list.map((a) => `${a.roleId}:${a.branchId}`)).size === list.length, {
    message: 'duplicate_role',
  });

const createSchema = z.strictObject({
  name: nameSchema,
  email: emailSchema,
  phone: phoneSchema.nullish(),
  roles: assignments,
});
const updateSchema = z.strictObject({
  name: nameSchema.optional(),
  phone: phoneSchema.nullish(),
  active: z.boolean().optional(),
});
const rolesSchema = z.strictObject({ roles: assignments });
const roleSchema = z.strictObject({
  nameAr: nameSchema,
  nameEn: nameSchema,
  permissions: z.array(z.enum(PERMISSIONS)).transform((list) => [...new Set(list)]),
});

@Controller('staff')
@StaffOnly('staff.manage')
export class StaffController {
  constructor(private readonly staff: StaffService) {}

  @Get()
  list(@CurrentStaff() actor: StaffActor) {
    return this.staff.list(actor);
  }

  @Post()
  create(
    @CurrentStaff() actor: StaffActor,
    @Body({ schema: createSchema }) body: z.output<typeof createSchema>,
  ) {
    return this.staff.create(actor, body);
  }

  @Patch(':id')
  update(
    @CurrentStaff() actor: StaffActor,
    @Param('id', id) staffId: string,
    @Body({ schema: updateSchema }) body: z.output<typeof updateSchema>,
  ) {
    return this.staff.update(actor, staffId, body);
  }

  @Put(':id/roles')
  setRoles(
    @CurrentStaff() actor: StaffActor,
    @Param('id', id) staffId: string,
    @Body({ schema: rolesSchema }) body: z.output<typeof rolesSchema>,
  ) {
    return this.staff.setRoles(actor, staffId, body.roles);
  }

  @Post(':id/reset-password')
  @HttpCode(200)
  resetPassword(@CurrentStaff() actor: StaffActor, @Param('id', id) staffId: string) {
    return this.staff.resetPassword(actor, staffId);
  }
}

@Controller('roles')
@StaffOnly('staff.manage')
export class RolesController {
  constructor(private readonly staff: StaffService) {}

  @Get()
  async list() {
    return { permissions: PERMISSIONS, roles: await this.staff.listRoles() };
  }

  @Post()
  create(
    @CurrentStaff() actor: StaffActor,
    @Body({ schema: roleSchema }) body: z.output<typeof roleSchema>,
  ) {
    return this.staff.createRole(actor, body);
  }

  @Put(':id')
  @HttpCode(204)
  update(
    @CurrentStaff() actor: StaffActor,
    @Param('id', id) roleId: string,
    @Body({ schema: roleSchema }) body: z.output<typeof roleSchema>,
  ) {
    return this.staff.updateRole(actor, roleId, body);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@CurrentStaff() actor: StaffActor, @Param('id', id) roleId: string) {
    return this.staff.deleteRole(actor, roleId);
  }
}
