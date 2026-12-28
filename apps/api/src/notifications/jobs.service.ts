import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import { addDays, atLocal, localDay } from '../common/time.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { DueService } from '../vehicles/due.service.js';
import { notify } from './notify.js';

const EVERY_MS = 5 * 60_000;
const PAGE = 200;

/**
 * Runs every few minutes. Each reminder has a key of its own, so running it
 * again, or on several servers, sends nothing twice.
 */
@Injectable()
export class JobsService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(JobsService.name);
  private timer?: NodeJS.Timeout;

  constructor(
    private readonly prisma: PrismaService,
    private readonly due: DueService,
  ) {}

  onApplicationBootstrap() {
    this.timer = setInterval(() => {
      this.run().catch((error: unknown) => this.logger.error(error));
    }, EVERY_MS);
    this.timer.unref();
  }

  onModuleDestroy() {
    clearInterval(this.timer);
  }

  async run(): Promise<void> {
    await this.escalateTickets();
    await this.remindOfBookings();
    await this.remindOfServices();
  }

  /** Late complaints are marked, and rise to the top of the manager's list. */
  private async escalateTickets() {
    const now = new Date();
    await this.prisma.ticket.updateMany({
      where: { dueAt: { lt: now }, escalatedAt: null, status: { in: ['NEW', 'IN_PROGRESS'] } },
      data: { escalatedAt: now },
    });
  }

  private async remindOfBookings() {
    const tomorrow = addDays(localDay(new Date()), 1);
    const rows = await this.prisma.booking.findMany({
      where: {
        status: 'CONFIRMED',
        startsAt: { gte: atLocal(tomorrow, 0), lt: atLocal(addDays(tomorrow, 1), 0) },
      },
    });
    for (const { id, number, startsAt, customerId } of rows) {
      const data = { bookingId: id, number, startsAt: startsAt.toISOString() };
      await notify(this.prisma, customerId, 'BOOKING_TOMORROW', data, `booking:${id}:${tomorrow}`);
    }
  }

  /** Not for a car that already has a booking. */
  private async remindOfServices() {
    let after: string | undefined;
    for (;;) {
      const cars = await this.prisma.vehicle.findMany({
        where: {
          identityVerifiedAt: { not: null },
          owners: { some: { to: null } },
          bookings: {
            none: {
              status: { in: ['CONFIRMED', 'ARRIVED', 'IN_SERVICE', 'AWAITING_APPROVAL', 'READY'] },
            },
          },
        },
        include: { owners: { where: { to: null } } },
        orderBy: { id: 'asc' },
        take: PAGE,
        ...(after ? { cursor: { id: after }, skip: 1 } : {}),
      });
      const due = await this.due.forCars(cars);
      for (const car of cars) {
        const next = due.get(car.id)?.find((d) => d.soon);
        const owner = car.owners[0];
        if (!next || !owner) continue;
        await notify(
          this.prisma,
          owner.customerId,
          'SERVICE_DUE',
          {
            vehicleId: car.id,
            plate: car.plate,
            serviceAr: next.nameAr,
            serviceEn: next.nameEn,
          },
          `service:${car.id}:${next.serviceId}:${next.onDay ?? ''}:${next.atOdometer ?? ''}`,
        );
      }
      if (cars.length < PAGE) return;
      after = cars.at(-1)?.id;
    }
  }
}
