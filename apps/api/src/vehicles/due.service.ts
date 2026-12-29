import { Injectable } from '@nestjs/common';
import { localDay } from '../common/time.js';
import type { Db } from '../prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { dueFor, type LastDone, today } from './due.js';

interface Car {
  id: string;
  modelId: string;
  odometer: number;
}

@Injectable()
export class DueService {
  constructor(private readonly prisma: PrismaService) {}

  /** The services that each car needs next, the nearest first. */
  async forCars(cars: readonly Car[], db: Db = this.prisma) {
    const services = await db.service.findMany({
      where: { visible: true, rules: { some: {} } },
      include: { rules: true },
    });
    const done = await db.workOrderItem.findMany({
      where: {
        serviceId: { in: services.map((s) => s.id) },
        approval: { in: ['INCLUDED', 'APPROVED'] },
        workOrder: { booking: { vehicleId: { in: cars.map((c) => c.id) }, status: 'DELIVERED' } },
      },
      include: { workOrder: { include: { booking: true } } },
    });
    const last = new Map<string, LastDone>();
    for (const { serviceId, workOrder } of done) {
      if (!workOrder.deliveredAt) continue;
      const key = `${workOrder.booking.vehicleId}:${serviceId}`;
      const visit = { day: localDay(workOrder.deliveredAt), odometer: workOrder.odometer ?? 0 };
      const known = last.get(key);
      if (!known || visit.day > known.day) last.set(key, visit);
    }
    const ahead = await db.businessSettings.findUniqueOrThrow({ where: { id: 1 } });
    const now = today();
    return new Map(
      cars.map((car) => {
        const list = services.flatMap((service) => {
          const rule =
            service.rules.find((r) => r.modelId === car.modelId) ??
            service.rules.find((r) => r.modelId === null);
          if (!rule) return [];
          const visit = last.get(`${car.id}:${service.id}`) ?? null;
          const due = dueFor(rule, visit, car.odometer, now, ahead);
          return [
            { serviceId: service.id, nameAr: service.nameAr, nameEn: service.nameEn, ...due },
          ];
        });
        const distance = (d: (typeof list)[number]) =>
          d.atOdometer === null ? Infinity : d.atOdometer - car.odometer;
        list.sort((a, b) => Number(b.soon) - Number(a.soon) || distance(a) - distance(b));
        return [car.id, list] as const;
      }),
    );
  }
}
