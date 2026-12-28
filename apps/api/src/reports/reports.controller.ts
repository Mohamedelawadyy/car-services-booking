import { Controller, Get, Query } from '@nestjs/common';
import { z } from 'zod';
import { CurrentStaff, type StaffActor, StaffOnly } from '../access/auth.js';
import { badRequest } from '../common/errors.js';
import { addDays, atLocal, daySchema } from '../common/time.js';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

const MAX_DAYS = 366;

const query = {
  schema: z.object({ from: daySchema, to: daySchema, branchId: z.uuid().optional() }),
};

@Controller('reports')
@StaffOnly('reports.view')
export class ReportsController {
  constructor(private readonly prisma: PrismaService) {}

  /** One line per branch, for bookings and invoices dated within the days. */
  @Get()
  async read(
    @CurrentStaff() { access }: StaffActor,
    @Query(query) { from, to, branchId }: z.output<typeof query.schema>,
  ) {
    if (to < from || addDays(from, MAX_DAYS) < to) {
      throw badRequest('invalid_period', 'Choose up to a year');
    }
    if (branchId) access.require('reports.view', branchId);
    const allowed = access.branches('reports.view');
    const ids = branchId ? [branchId] : allowed;
    const branches = await this.prisma.branch.findMany({
      where: ids === 'all' ? {} : { id: { in: ids } },
      orderBy: { createdAt: 'asc' },
    });
    const branchIds = Prisma.join(
      branches.length > 0 ? branches.map((b) => Prisma.sql`${b.id}::uuid`) : [Prisma.sql`NULL::uuid`],
    );
    const start = atLocal(from, 0);
    const end = atLocal(addDays(to, 1), 0);

    const bookings = await this.prisma.$queryRaw<
      { branchId: string; total: number; delivered: number; cancelled: number; noShow: number }[]
    >`
      SELECT branch_id AS "branchId", count(*)::int AS total,
        count(*) FILTER (WHERE status = 'DELIVERED')::int AS delivered,
        count(*) FILTER (WHERE status = 'CANCELLED')::int AS cancelled,
        count(*) FILTER (WHERE status = 'NO_SHOW')::int AS "noShow"
      FROM bookings
      WHERE starts_at >= ${start} AND starts_at < ${end} AND branch_id IN (${branchIds})
      GROUP BY branch_id`;
    const money = await this.prisma.$queryRaw<
      { branchId: string; invoices: number; revenue: number; partsCost: number }[]
    >`
      SELECT b.branch_id AS "branchId", count(*)::int AS invoices,
        sum(i.total)::float AS revenue,
        coalesce(sum((
          SELECT sum(w.unit_cost * w.issued) FROM work_order_items w WHERE w.work_order_id = o.id
        )), 0)::float AS "partsCost"
      FROM invoices i JOIN work_orders o ON o.id = i.work_order_id JOIN bookings b ON b.id = o.booking_id
      WHERE i.issued_at >= ${start} AND i.issued_at < ${end} AND b.branch_id IN (${branchIds})
      GROUP BY b.branch_id`;
    // Counted on the day of the credit note, which may be after the invoice.
    const credits = await this.prisma.$queryRaw<{ branchId: string; amount: number }[]>`
      SELECT b.branch_id AS "branchId", sum(c.amount)::float AS amount
      FROM credit_notes c JOIN invoices i ON i.id = c.invoice_id
        JOIN work_orders o ON o.id = i.work_order_id JOIN bookings b ON b.id = o.booking_id
      WHERE c.issued_at >= ${start} AND c.issued_at < ${end} AND b.branch_id IN (${branchIds})
      GROUP BY b.branch_id`;
    const ratings = await this.prisma.$queryRaw<
      { branchId: string; average: number; count: number }[]
    >`
      SELECT b.branch_id AS "branchId", avg(r.stars)::float AS average, count(*)::int AS count
      FROM ratings r JOIN work_orders o ON o.id = r.work_order_id JOIN bookings b ON b.id = o.booking_id
      WHERE r.created_at >= ${start} AND r.created_at < ${end} AND b.branch_id IN (${branchIds})
      GROUP BY b.branch_id`;
    const top = await this.prisma.$queryRaw<
      { nameAr: string; nameEn: string; count: number; revenue: number }[]
    >`
      SELECT s.name_ar AS "nameAr", s.name_en AS "nameEn", sum(t.quantity)::int AS count,
        sum(t.total)::float AS revenue
      FROM invoice_items t JOIN invoices i ON i.id = t.invoice_id
        JOIN work_order_items w ON w.id = t.work_order_item_id JOIN services s ON s.id = w.service_id
        JOIN work_orders o ON o.id = i.work_order_id JOIN bookings b ON b.id = o.booking_id
      WHERE i.issued_at >= ${start} AND i.issued_at < ${end} AND b.branch_id IN (${branchIds})
      GROUP BY s.id ORDER BY revenue DESC LIMIT 10`;

    return {
      from,
      to,
      branches: branches.map((branch) => {
        const count = bookings.find((r) => r.branchId === branch.id);
        const sales = money.find((r) => r.branchId === branch.id);
        const credited = credits.find((r) => r.branchId === branch.id)?.amount ?? 0;
        const rating = ratings.find((r) => r.branchId === branch.id);
        return {
          id: branch.id,
          nameAr: branch.nameAr,
          nameEn: branch.nameEn,
          bookings: {
            total: count?.total ?? 0,
            delivered: count?.delivered ?? 0,
            cancelled: count?.cancelled ?? 0,
            noShow: count?.noShow ?? 0,
          },
          invoices: sales?.invoices ?? 0,
          /** After discounts and credit notes. */
          revenue: round((sales?.revenue ?? 0) - credited),
          ...(access.has('stock.view_cost', branch.id) ? { partsCost: sales?.partsCost ?? 0 } : {}),
          rating: rating ? { average: round(rating.average), count: rating.count } : null,
        };
      }),
      topServices: top,
    };
  }
}

const round = (value: number): number => Math.round(value * 100) / 100;
