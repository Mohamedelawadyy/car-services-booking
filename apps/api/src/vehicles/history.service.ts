import { Injectable } from '@nestjs/common';
import { fromDateColumn, localDay } from '../common/time.js';
import { notFound } from '../common/errors.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { isAgreed, itemInclude, viewItem } from '../work-orders/items.js';

@Injectable()
export class HistoryService {
  constructor(private readonly prisma: PrismaService) {}

  async forOwner(customerId: string, vehicleId: string) {
    const owned = await this.prisma.vehicleOwner.count({
      where: { customerId, vehicleId, to: null },
    });
    if (owned === 0) throw notFound('Car');
    return this.read(vehicleId, customerId);
  }

  /**
   * Every visit of the car, whoever owned it. Prices and invoices belong to
   * the customer who paid, so a new owner sees the work without them.
   */
  async read(vehicleId: string, viewerId?: string) {
    const rows = await this.prisma.workOrder.findMany({
      where: { booking: { vehicleId, status: 'DELIVERED' } },
      include: {
        engine: true,
        invoice: true,
        booking: { include: { branch: true } },
        items: { include: itemInclude, orderBy: { id: 'asc' } },
      },
      orderBy: { deliveredAt: 'desc' },
    });
    const today = localDay(new Date());
    const visits = rows.map((visit) => {
      const mine = viewerId === undefined || visit.booking.customerId === viewerId;
      return {
        deliveredAt: visit.deliveredAt,
        odometer: visit.odometer,
        engineNumber: visit.engine?.number ?? null,
        branch: { nameAr: visit.booking.branch.nameAr, nameEn: visit.booking.branch.nameEn },
        items: visit.items.filter(isAgreed).map((item) => {
          const { kind, nameAr, nameEn, quantity } = viewItem(item);
          return { kind, nameAr, nameEn, quantity };
        }),
        bookingId: mine ? visit.bookingId : null,
        invoice:
          mine && visit.invoice
            ? {
                id: visit.invoice.id,
                number: visit.invoice.number,
                total: visit.invoice.total.toNumber(),
              }
            : null,
      };
    });
    const warranties = rows.flatMap((visit) =>
      visit.items.flatMap((item) => {
        if (!item.warranty) return [];
        const { kind, nameAr, nameEn } = viewItem(item);
        const endsOn = fromDateColumn(item.warranty.endsOn);
        return [
          {
            id: item.warranty.id,
            kind,
            nameAr,
            nameEn,
            startsOn: fromDateColumn(item.warranty.startsOn),
            endsOn,
            valid: endsOn >= today,
          },
        ];
      }),
    );
    return { visits, warranties };
  }
}
