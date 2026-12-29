import { Body, Controller, Delete, Get, HttpCode, Ip, Patch, Post } from '@nestjs/common';
import { z } from 'zod';
import { CurrentCustomer, type CustomerActor, CustomerOnly } from '../access/auth.js';
import { conflict } from '../common/errors.js';
import { nameSchema } from '../common/contacts.js';
import { Language, OtpMethod } from '../generated/prisma/client.js';
import { answerSchema } from '../otp/answer.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { SessionService } from '../sessions/session.service.js';
import { IN_CENTER } from '../vehicles/vehicles.service.js';
import { CustomerAuthService, viewCustomer } from './customer-auth.service.js';

const updateSchema = z.strictObject({
  name: nameSchema.optional(),
  language: z.enum(Language).optional(),
  /** Agrees to offers, or stops them. */
  marketing: z.boolean().optional(),
});
const contactSchema = z.strictObject({
  method: z.enum(OtpMethod),
  target: z.string().max(300),
});

@Controller('me')
@CustomerOnly()
export class MeController {
  constructor(
    private readonly auth: CustomerAuthService,
    private readonly prisma: PrismaService,
    private readonly sessions: SessionService,
  ) {}

  @Get()
  read(@CurrentCustomer() { customer }: CustomerActor) {
    return viewCustomer(customer);
  }

  @Patch()
  async update(
    @CurrentCustomer() { customer }: CustomerActor,
    @Body({ schema: updateSchema }) { marketing, ...details }: z.output<typeof updateSchema>,
  ) {
    const data = {
      ...details,
      // The first time they agreed is what counts.
      ...(marketing === undefined || marketing === (customer.marketingAt !== null)
        ? {}
        : { marketingAt: marketing ? new Date() : null }),
    };
    return viewCustomer(await this.prisma.customer.update({ where: { id: customer.id }, data }));
  }

  @Post('contacts/code')
  @HttpCode(200)
  requestContactCode(
    @CurrentCustomer() actor: CustomerActor,
    @Body({ schema: contactSchema }) body: z.output<typeof contactSchema>,
    @Ip() ip: string,
  ) {
    return this.auth.requestContactCode(actor, body.method, body.target, ip);
  }

  @Post('contacts/confirm')
  @HttpCode(200)
  confirmContact(
    @CurrentCustomer() actor: CustomerActor,
    @Body({ schema: answerSchema }) body: z.output<typeof answerSchema>,
  ) {
    return this.auth.confirmContact(actor, body);
  }

  /**
   * Both stores require this. Personal details go, while past invoices and the
   * car's service history stay without a name on them.
   */
  @Delete()
  @HttpCode(204)
  async remove(@CurrentCustomer() { customer }: CustomerActor) {
    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      const inCenter = await tx.booking.count({
        where: { customerId: customer.id, status: { in: [...IN_CENTER] } },
      });
      if (inCenter > 0) throw conflict('car_in_service', 'Pick up the car first');
      await tx.booking.updateMany({
        where: { customerId: customer.id, status: 'CONFIRMED', startsAt: { gt: now } },
        data: { status: 'CANCELLED' },
      });
      await tx.vehicleOwner.updateMany({
        where: { customerId: customer.id, to: null },
        data: { to: now },
      });
      await tx.notification.deleteMany({ where: { customerId: customer.id } });
      await this.sessions.endAll(tx, 'customer', customer.id);
      await tx.customer.update({
        where: { id: customer.id },
        data: {
          name: null,
          phone: null,
          phoneVerifiedAt: null,
          email: null,
          emailVerifiedAt: null,
          marketingAt: null,
          deletedAt: now,
        },
      });
    });
  }
}
