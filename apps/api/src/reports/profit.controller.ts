import { Controller, Get, Query } from '@nestjs/common';
import { z } from 'zod';
import { CurrentStaff, type StaffActor, StaffOnly } from '../access/auth.js';
import type { StaffAccess } from '../access/staff-access.js';
import { badRequest, forbidden } from '../common/errors.js';
import { addDays, atLocal, daySchema, localDay } from '../common/time.js';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

const MAX_DAYS = 366;
const ROWS = 100;

const profitQuery = {
  schema: z.object({ from: daySchema, to: daySchema, branchId: z.uuid().optional() }),
};
const slowQuery = {
  schema: z.object({
    days: z.coerce.number().int().min(1).max(3650).default(90),
    branchId: z.uuid().optional(),
  }),
};

/** Shows what things cost the center, so it takes two permissions. */
@Controller('reports')
@StaffOnly('reports.view')
export class ProfitController {
  constructor(private readonly prisma: PrismaService) {}

  /** Before salaries, rent and other expenses, which are not in the system. */
  @Get('profit')
  async profit(
    @CurrentStaff() { access }: StaffActor,
    @Query(profitQuery) { from, to, branchId }: z.output<typeof profitQuery.schema>,
  ) {
    if (to < from || addDays(from, MAX_DAYS) < to) {
      throw badRequest('invalid_period', 'Choose up to a year');
    }
    const allowed = branchesFor(access, branchId);
    const branches = await this.prisma.branch.findMany({
      where: allowed === 'all' ? {} : { id: { in: allowed } },
      orderBy: { createdAt: 'asc' },
    });
    const ids = branches.map((b) => b.id);
    const start = atLocal(from, 0);
    const end = atLocal(addDays(to, 1), 0);
    const inPeriod = Prisma.sql`FROM invoices i JOIN work_orders o ON o.id = i.work_order_id
      JOIN bookings b ON b.id = o.booking_id
      WHERE i.issued_at >= ${start} AND i.issued_at < ${end} AND b.branch_id = ANY(${ids}::uuid[])`;

    const sales = await this.prisma.$queryRaw<
      { branchId: string; parts: number; work: number; discount: number; vat: number; cost: number }[]
    >`
      SELECT b.branch_id AS "branchId",
        coalesce(sum((SELECT sum(t.total) FROM invoice_items t WHERE t.invoice_id = i.id AND t.kind = 'PART')), 0)::float AS parts,
        coalesce(sum((SELECT sum(t.total) FROM invoice_items t WHERE t.invoice_id = i.id AND t.kind <> 'PART')), 0)::float AS work,
        sum(i.discount)::float AS discount, sum(i.vat_amount)::float AS vat,
        coalesce(sum((SELECT sum(w.unit_cost * w.issued) FROM work_order_items w WHERE w.work_order_id = o.id)), 0)::float AS cost
      ${inPeriod} GROUP BY b.branch_id`;
    // On the day of the credit note. Its VAT goes back too.
    const credits = await this.prisma.$queryRaw<{ branchId: string; amount: number }[]>`
      SELECT b.branch_id AS "branchId",
        sum(c.amount - CASE WHEN i.total > 0 THEN round(c.amount * i.vat_amount / i.total, 2) ELSE 0 END)::float AS amount
      FROM credit_notes c JOIN invoices i ON i.id = c.invoice_id
        JOIN work_orders o ON o.id = i.work_order_id JOIN bookings b ON b.id = o.booking_id
      WHERE c.issued_at >= ${start} AND c.issued_at < ${end} AND b.branch_id = ANY(${ids}::uuid[])
      GROUP BY b.branch_id`;
    const parts = await this.prisma.$queryRaw<
      { sku: string; nameAr: string; nameEn: string; quantity: number; sales: number; cost: number }[]
    >`
      SELECT p.sku, p.name_ar AS "nameAr", p.name_en AS "nameEn", sum(t.quantity)::int AS quantity,
        sum(t.total)::float AS sales, coalesce(sum(w.unit_cost * w.issued), 0)::float AS cost
      FROM invoice_items t JOIN work_order_items w ON w.id = t.work_order_item_id
        JOIN parts p ON p.id = w.part_id
        JOIN invoices i ON i.id = t.invoice_id JOIN work_orders o ON o.id = i.work_order_id
        JOIN bookings b ON b.id = o.booking_id
      WHERE i.issued_at >= ${start} AND i.issued_at < ${end} AND b.branch_id = ANY(${ids}::uuid[])
      GROUP BY p.id ORDER BY sum(t.total) - coalesce(sum(w.unit_cost * w.issued), 0) DESC, p.sku
      LIMIT ${ROWS}`;

    return {
      from,
      to,
      branches: branches.map((branch) => {
        const row = sales.find((s) => s.branchId === branch.id);
        const { parts: partsSales, work, discount, vat, cost } = row ?? {
          parts: 0,
          work: 0,
          discount: 0,
          vat: 0,
          cost: 0,
        };
        const credited = credits.find((c) => c.branchId === branch.id)?.amount ?? 0;
        return {
          id: branch.id,
          nameAr: branch.nameAr,
          nameEn: branch.nameEn,
          partsSales: round(partsSales),
          /** Services and labour. */
          workSales: round(work),
          discounts: round(discount),
          /** Belongs to the tax office. */
          vat: round(vat),
          /** Without their VAT. */
          credited: round(credited),
          partsCost: round(cost),
          profit: round(partsSales + work - discount - vat - credited - cost),
        };
      }),
      /** Before discounts, which belong to the whole invoice. */
      parts: parts.map((p) => ({ ...p, profit: round(p.sales - p.cost) })),
    };
  }

  /** On the shelf, and none left it for this many days. */
  @Get('slow-parts')
  async slowParts(
    @CurrentStaff() { access }: StaffActor,
    @Query(slowQuery) { days, branchId }: z.output<typeof slowQuery.schema>,
  ) {
    const allowed = branchesFor(access, branchId);
    const before = atLocal(addDays(localDay(new Date()), 1 - days), 0);
    const rows = await this.prisma.$queryRaw<
      {
        partId: string;
        sku: string;
        nameAr: string;
        nameEn: string;
        warehouseAr: string;
        warehouseEn: string;
        onHand: number;
        value: number;
        lastOutAt: Date | null;
        since: Date;
      }[]
    >`
      SELECT p.id AS "partId", p.sku, p.name_ar AS "nameAr", p.name_en AS "nameEn",
        h.name_ar AS "warehouseAr", h.name_en AS "warehouseEn", s.on_hand AS "onHand",
        (s.on_hand * s.average_cost)::float AS value, m.out_at AS "lastOutAt",
        coalesce(m.out_at, m.first_at) AS since
      FROM part_stock s JOIN parts p ON p.id = s.part_id JOIN warehouses h ON h.id = s.warehouse_id
        CROSS JOIN LATERAL (
          SELECT max(created_at) FILTER (WHERE kind IN ('ISSUE', 'TRANSFER_OUT')) AS out_at,
            min(created_at) AS first_at
          FROM stock_movements WHERE part_id = s.part_id AND warehouse_id = s.warehouse_id
        ) m
      WHERE s.on_hand > 0 AND h.active AND coalesce(m.out_at, m.first_at) < ${before}
        AND ${allowed === 'all' ? Prisma.sql`true` : Prisma.sql`h.branch_id = ANY(${allowed}::uuid[])`}
      ORDER BY value DESC, p.sku`;
    return {
      days,
      count: rows.length,
      value: round(rows.reduce((sum, r) => sum + r.value, 0)),
      parts: rows.slice(0, 500),
    };
  }
}

/** Branches where the person may see both the reports and the costs. */
function branchesFor(access: StaffAccess, branchId: string | undefined): 'all' | string[] {
  if (branchId) {
    access.require('reports.view', branchId);
    access.require('stock.view_cost', branchId);
    return [branchId];
  }
  const reports = access.branches('reports.view');
  const costs = access.branches('stock.view_cost');
  const both =
    reports === 'all' ? costs : costs === 'all' ? reports : reports.filter((id) => costs.includes(id));
  if (both.length === 0) throw forbidden();
  return both;
}

const round = (value: number): number => Math.round(value * 100) / 100;
