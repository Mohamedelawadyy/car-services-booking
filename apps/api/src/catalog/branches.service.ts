import { Injectable } from '@nestjs/common';
import type { StaffActor } from '../access/auth.js';
import { AuditService } from '../audit/audit.service.js';
import { notFound } from '../common/errors.js';
import { addDays, atLocal, fromDateColumn, localDay, toDateColumn } from '../common/time.js';
import type { Prisma } from '../generated/prisma/client.js';
import type { Db } from '../prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

export interface BranchInput {
  nameAr: string;
  nameEn: string;
  addressAr?: string;
  addressEn?: string;
  phone?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  capacity: number;
}

export interface OpenDay {
  weekday: number;
  opensMinute: number;
  closesMinute: number;
}

const include = { hours: { orderBy: { weekday: 'asc' } } } satisfies Prisma.BranchInclude;

/**
 * Everything that changes a branch's free times takes this lock first, so two
 * people can never get the last place.
 */
export const lockBranch = (tx: Db, id: string) =>
  tx.$queryRaw`SELECT id FROM branches WHERE id = ${id}::uuid FOR NO KEY UPDATE`;

@Injectable()
export class BranchesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /** For customers: open branches only. */
  listPublic() {
    return this.list({ active: true });
  }

  listManaged({ access }: StaffActor) {
    const branches = access.branches('settings.manage');
    return this.list(branches === 'all' ? {} : { id: { in: branches } });
  }

  /** Every branch comes with its own warehouse. */
  async create(actor: StaffActor, input: BranchInput) {
    actor.access.require('settings.manage', null);
    return this.prisma.$transaction(async (tx) => {
      const branch = await tx.branch.create({
        data: {
          ...input,
          warehouses: {
            create: {
              kind: 'BRANCH',
              nameAr: `مخزن ${input.nameAr}`,
              nameEn: `${input.nameEn} warehouse`,
            },
          },
        },
        include,
      });
      await this.log(tx, actor, 'branch.created', branch.id, { nameEn: input.nameEn });
      return view(branch);
    });
  }

  async update(actor: StaffActor, id: string, changes: Partial<BranchInput> & { active?: boolean }) {
    // Closing a branch for good is a decision about the whole business.
    actor.access.require('settings.manage', changes.active === undefined ? id : null);
    return this.prisma.$transaction(async (tx) => {
      await this.lockExisting(tx, id);
      const branch = await tx.branch.update({ where: { id }, data: changes, include });
      await this.log(tx, actor, 'branch.updated', id, { ...changes });
      return view(branch);
    });
  }

  async setHours(actor: StaffActor, id: string, hours: OpenDay[]) {
    actor.access.require('settings.manage', id);
    return this.prisma.$transaction(async (tx) => {
      await this.lockExisting(tx, id);
      const branch = await tx.branch.update({
        where: { id },
        data: { hours: { deleteMany: {}, create: hours } },
        include,
      });
      await this.log(tx, actor, 'branch.hours_changed', id, {
        hours: hours.map((h) => ({ ...h })),
      });
      return view(branch);
    });
  }

  async listClosures(actor: StaffActor, id: string) {
    actor.access.require('settings.manage', id);
    const rows = await this.prisma.branchClosure.findMany({
      where: { branchId: id, date: { gte: toDateColumn(localDay(new Date())) } },
      orderBy: { date: 'asc' },
    });
    return rows.map((r) => ({ day: fromDateColumn(r.date), reason: r.reason }));
  }

  /**
   * Bookings already made on that day stay. The answer says how many, so that
   * someone calls those customers.
   */
  async close(actor: StaffActor, id: string, day: string, reason: string) {
    actor.access.require('settings.manage', id);
    return this.prisma.$transaction(async (tx) => {
      await this.lockExisting(tx, id);
      const key = { branchId: id, date: toDateColumn(day) };
      await tx.branchClosure.upsert({
        where: { branchId_date: key },
        create: { ...key, reason },
        update: { reason },
      });
      const existingBookings = await tx.booking.count({
        where: {
          branchId: id,
          status: 'CONFIRMED',
          startsAt: { gte: atLocal(day, 0), lt: atLocal(addDays(day, 1), 0) },
        },
      });
      await this.log(tx, actor, 'branch.day_closed', id, { day, reason });
      return { day, reason, existingBookings };
    });
  }

  async reopen(actor: StaffActor, id: string, day: string) {
    actor.access.require('settings.manage', id);
    await this.prisma.$transaction(async (tx) => {
      await tx.branchClosure.deleteMany({ where: { branchId: id, date: toDateColumn(day) } });
      await this.log(tx, actor, 'branch.day_reopened', id, { day });
    });
  }

  private async list(where: Prisma.BranchWhereInput) {
    const rows = await this.prisma.branch.findMany({
      where,
      include,
      orderBy: { createdAt: 'asc' },
    });
    return rows.map(view);
  }

  private async lockExisting(tx: Db, id: string) {
    const found = (await lockBranch(tx, id)) as unknown[];
    if (found.length === 0) throw notFound('Branch');
  }

  private log(tx: Db, actor: StaffActor, action: string, id: string, details: Prisma.InputJsonObject) {
    return this.audit.log(tx, {
      staffId: actor.staff.id,
      action,
      entity: 'branch',
      entityId: id,
      branchId: id,
      details,
    });
  }
}

const view = (branch: Prisma.BranchGetPayload<{ include: typeof include }>) => ({
  id: branch.id,
  nameAr: branch.nameAr,
  nameEn: branch.nameEn,
  addressAr: branch.addressAr,
  addressEn: branch.addressEn,
  phone: branch.phone,
  latitude: branch.latitude?.toNumber() ?? null,
  longitude: branch.longitude?.toNumber() ?? null,
  capacity: branch.capacity,
  active: branch.active,
  hours: branch.hours.map(({ weekday, opensMinute, closesMinute }) => ({
    weekday,
    opensMinute,
    closesMinute,
  })),
});
