import { Controller, Get, HttpCode, Post } from '@nestjs/common';
import { CurrentCustomer, type CustomerActor, CustomerOnly } from '../access/auth.js';
import { PrismaService } from '../prisma/prisma.service.js';

@Controller('me/notifications')
@CustomerOnly()
export class NotificationsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async list(@CurrentCustomer() { customer }: CustomerActor) {
    const rows = await this.prisma.notification.findMany({
      where: { customerId: customer.id },
      orderBy: { id: 'desc' },
      take: 100,
    });
    return rows.map(({ id, kind, data, createdAt, readAt }) => ({
      id,
      kind,
      data,
      createdAt,
      read: readAt !== null,
    }));
  }

  @Post('read')
  @HttpCode(204)
  async markRead(@CurrentCustomer() { customer }: CustomerActor) {
    await this.prisma.notification.updateMany({
      where: { customerId: customer.id, readAt: null },
      data: { readAt: new Date() },
    });
  }
}
