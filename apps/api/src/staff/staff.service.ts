import { Injectable } from '@nestjs/common';
import type { StaffActor } from '../access/auth.js';
import { GENERAL_MANAGER, type Permission } from '../access/permissions.js';
import { type Grant, permissionsOf } from '../access/staff-access.js';
import { AuditService } from '../audit/audit.service.js';
import { badRequest, conflict, forbidden, notFound } from '../common/errors.js';
import type { Prisma, Staff } from '../generated/prisma/client.js';
import { type Db, isUniqueViolation } from '../prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { SessionService } from '../sessions/session.service.js';
import { hashPassword, temporaryPassword } from './passwords.js';

export interface Assignment {
  roleId: string;
  /** null = every branch */
  branchId: string | null;
}

export interface NewStaff {
  name: string;
  email: string;
  phone?: string | null;
  roles: Assignment[];
}

export interface StaffChanges {
  name?: string;
  phone?: string | null;
  active?: boolean;
}

export interface RoleInput {
  nameAr: string;
  nameEn: string;
  permissions: Permission[];
}

const withRoles = {
  roles: { include: { role: { include: { permissions: true } }, branch: true } },
} satisfies Prisma.StaffInclude;
type StaffWithRoles = Prisma.StaffGetPayload<{ include: typeof withRoles }>;

const grantsOf = (staff: StaffWithRoles): Grant[] =>
  staff.roles.map((r) => ({ permissions: permissionsOf(r.role), branchId: r.branchId }));

/**
 * One rule runs through this file: nobody can give, change or take away more
 * than they have themselves.
 */
@Injectable()
export class StaffService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sessions: SessionService,
    private readonly audit: AuditService,
  ) {}

  async list(actor: StaffActor) {
    const branches = actor.access.branches('staff.manage');
    const staff = await this.prisma.staff.findMany({
      where: branches === 'all' ? {} : { roles: { some: { branchId: { in: branches } } } },
      include: withRoles,
      orderBy: { name: 'asc' },
    });
    return staff.map(viewWithRoles);
  }

  /** Answers with the temporary password. It is shown once and never stored. */
  async create(actor: StaffActor, input: NewStaff) {
    const password = temporaryPassword();
    const passwordHash = await hashPassword(password);
    try {
      return await this.prisma.$transaction(async (tx) => {
        await this.checkAssignments(tx, actor, input.roles);
        const staff = await tx.staff.create({
          data: {
            name: input.name,
            email: input.email,
            phone: input.phone,
            passwordHash,
            roles: { create: input.roles },
          },
          include: withRoles,
        });
        await this.log(tx, actor, 'staff.created', staff.id, { roles: describe(staff) });
        return { ...viewWithRoles(staff), temporaryPassword: password };
      });
    } catch (error) {
      if (isUniqueViolation(error)) throw conflict('email_in_use', 'Another user has this email');
      throw error;
    }
  }

  async update(actor: StaffActor, id: string, changes: StaffChanges) {
    return this.prisma.$transaction(async (tx) => {
      const before = await this.manageable(tx, actor, id);
      const staff = await tx.staff.update({ where: { id }, data: changes, include: withRoles });
      if (changes.active === false) {
        await this.sessions.endAll(tx, 'staff', id);
        await this.keepOneManager(tx);
      }
      await this.log(tx, actor, 'staff.updated', id, {
        fields: Object.keys(changes),
        ...(before.active === staff.active ? {} : { active: staff.active }),
      });
      return viewWithRoles(staff);
    });
  }

  async setRoles(actor: StaffActor, id: string, roles: Assignment[]) {
    return this.prisma.$transaction(async (tx) => {
      const before = await this.manageable(tx, actor, id);
      await this.checkAssignments(tx, actor, roles);
      const staff = await tx.staff.update({
        where: { id },
        data: { roles: { deleteMany: {}, create: roles } },
        include: withRoles,
      });
      await this.keepOneManager(tx);
      await this.log(tx, actor, 'staff.roles_changed', id, {
        from: describe(before),
        to: describe(staff),
      });
      return viewWithRoles(staff);
    });
  }

  async resetPassword(actor: StaffActor, id: string) {
    if (id === actor.staff.id) {
      throw badRequest('use_change_password', 'Change your own password instead');
    }
    const password = temporaryPassword();
    const passwordHash = await hashPassword(password);
    await this.prisma.$transaction(async (tx) => {
      await this.manageable(tx, actor, id);
      await tx.staff.update({
        where: { id },
        data: { passwordHash, mustChangePassword: true, failedLogins: 0, lockedUntil: null },
      });
      await this.sessions.endAll(tx, 'staff', id);
      await this.log(tx, actor, 'staff.password_reset', id);
    });
    return { temporaryPassword: password };
  }

  async listRoles() {
    const roles = await this.prisma.role.findMany({
      include: { permissions: true, _count: { select: { staff: true } } },
      orderBy: { createdAt: 'asc' },
    });
    return roles.map((role) => ({
      id: role.id,
      key: role.key,
      nameAr: role.nameAr,
      nameEn: role.nameEn,
      locked: role.locked,
      permissions: permissionsOf(role),
      people: role._count.staff,
    }));
  }

  async createRole(actor: StaffActor, input: RoleInput) {
    this.checkRoleEdit(actor, input.permissions);
    return this.prisma.$transaction(async (tx) => {
      const role = await tx.role.create({
        data: {
          nameAr: input.nameAr,
          nameEn: input.nameEn,
          permissions: { create: input.permissions.map((permission) => ({ permission })) },
        },
      });
      await this.logRole(tx, actor, 'role.created', role.id, { permissions: input.permissions });
      return { id: role.id };
    });
  }

  async updateRole(actor: StaffActor, id: string, input: RoleInput) {
    await this.prisma.$transaction(async (tx) => {
      const before = await this.editableRole(tx, id);
      const from = permissionsOf(before);
      this.checkRoleEdit(actor, [...from, ...input.permissions]);
      await tx.role.update({
        where: { id },
        data: {
          nameAr: input.nameAr,
          nameEn: input.nameEn,
          permissions: {
            deleteMany: {},
            create: input.permissions.map((permission) => ({ permission })),
          },
        },
      });
      await this.logRole(tx, actor, 'role.updated', id, { from: [...from], to: input.permissions });
    });
  }

  async deleteRole(actor: StaffActor, id: string) {
    await this.prisma.$transaction(async (tx) => {
      const role = await this.editableRole(tx, id);
      this.checkRoleEdit(actor, permissionsOf(role));
      if ((await tx.staffRole.count({ where: { roleId: id } })) > 0) {
        throw conflict('role_in_use', 'Move its people to another role first');
      }
      await tx.role.delete({ where: { id } });
      await this.logRole(tx, actor, 'role.deleted', id, { nameEn: role.nameEn });
    });
  }

  /** Editing a role changes it in every branch, so it needs every branch. */
  private checkRoleEdit(actor: StaffActor, permissions: readonly Permission[]) {
    if (
      !actor.access.has('staff.manage', null) ||
      !actor.access.covers({ permissions, branchId: null })
    ) {
      throw forbidden('above_your_access', 'You cannot give or take what you do not have');
    }
  }

  private async editableRole(tx: Db, id: string) {
    await tx.$queryRaw`SELECT id FROM roles WHERE id = ${id}::uuid FOR UPDATE`;
    const role = await tx.role.findUnique({ where: { id }, include: { permissions: true } });
    if (!role) throw notFound('Role');
    if (role.locked) throw forbidden('role_locked', 'This role cannot be changed');
    return role;
  }

  /** The person, if the actor may manage all of what that person can do. */
  private async manageable(tx: Db, actor: StaffActor, id: string): Promise<StaffWithRoles> {
    await tx.$queryRaw`SELECT id FROM staff WHERE id = ${id}::uuid FOR UPDATE`;
    const staff = await tx.staff.findUnique({ where: { id }, include: withRoles });
    if (!staff) throw notFound('User');
    this.checkGrants(actor, grantsOf(staff));
    return staff;
  }

  private async checkAssignments(tx: Db, actor: StaffActor, assignments: Assignment[]) {
    const roles = await tx.role.findMany({
      where: { id: { in: assignments.map((a) => a.roleId) } },
      include: { permissions: true },
    });
    const grants = assignments.map(({ roleId, branchId }) => {
      const role = roles.find((r) => r.id === roleId);
      if (!role) throw badRequest('unknown_role', 'This role does not exist');
      if (role.key === GENERAL_MANAGER && branchId !== null) {
        throw badRequest('manager_covers_all', 'The general manager covers every branch');
      }
      return { permissions: permissionsOf(role), branchId };
    });
    this.checkGrants(actor, grants);

    const branchIds = [...new Set(assignments.flatMap((a) => a.branchId ?? []))];
    if ((await tx.branch.count({ where: { id: { in: branchIds } } })) !== branchIds.length) {
      throw badRequest('unknown_branch', 'This branch does not exist');
    }
  }

  private checkGrants({ access }: StaffActor, grants: Grant[]) {
    const allowed =
      // Someone without any role belongs to no branch, so only a manager of
      // every branch may touch them.
      (grants.length > 0 || access.has('staff.manage', null)) &&
      grants.every((g) => access.has('staff.manage', g.branchId) && access.covers(g));
    if (!allowed) {
      throw forbidden('above_your_access', 'You cannot manage someone with more access than you');
    }
  }

  /** Runs after a change, inside its transaction. */
  private async keepOneManager(tx: Db) {
    // Two managers removing each other at once must wait for one another.
    await tx.$queryRaw`SELECT id FROM roles WHERE key = ${GENERAL_MANAGER} FOR UPDATE`;
    const managers = await tx.staff.count({
      where: { active: true, roles: { some: { role: { key: GENERAL_MANAGER } } } },
    });
    if (managers === 0) {
      throw conflict('last_manager', 'There must be at least one active general manager');
    }
  }

  private log(tx: Db, actor: StaffActor, action: string, id: string, details?: Prisma.InputJsonObject) {
    return this.audit.log(tx, {
      staffId: actor.staff.id,
      action,
      entity: 'staff',
      entityId: id,
      details,
    });
  }

  private logRole(tx: Db, actor: StaffActor, action: string, id: string, details: Prisma.InputJsonObject) {
    return this.audit.log(tx, {
      staffId: actor.staff.id,
      action,
      entity: 'role',
      entityId: id,
      details,
    });
  }
}

const describe = (staff: StaffWithRoles) =>
  staff.roles.map((r) => ({ role: r.role.nameEn, branchId: r.branchId }));

export const viewStaff = (staff: Staff) => ({
  id: staff.id,
  name: staff.name,
  email: staff.email,
  phone: staff.phone,
  active: staff.active,
  mustChangePassword: staff.mustChangePassword,
  lastLoginAt: staff.lastLoginAt,
});

const viewWithRoles = (staff: StaffWithRoles) => ({
  ...viewStaff(staff),
  roles: staff.roles.map(({ role, branch }) => ({
    roleId: role.id,
    nameAr: role.nameAr,
    nameEn: role.nameEn,
    branch: branch && { id: branch.id, nameAr: branch.nameAr, nameEn: branch.nameEn },
  })),
});
