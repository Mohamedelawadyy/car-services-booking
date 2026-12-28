import { Body, Controller, Get, Patch } from '@nestjs/common';
import { z } from 'zod';
import { CurrentStaff, type StaffActor, StaffOnly } from '../access/auth.js';
import { AuditService } from '../audit/audit.service.js';
import { nameSchema } from '../common/contacts.js';
import type { BusinessSettings } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { CODE_LENGTH } from '../otp/otp.service.js';

const updateSchema = z.strictObject({
  nameAr: nameSchema.optional(),
  nameEn: nameSchema.optional(),
  vatRegistered: z.boolean().optional(),
  vatRate: z.number().min(0).max(100).multipleOf(0.01).optional(),
  taxNumber: z.string().trim().max(50).nullish(),
  ticketReplyHours: z.number().int().min(1).max(720).optional(),
});

/** Colors, logo and layout are in the app's brand file, not here. */
@Controller('settings/business')
@StaffOnly('settings.manage')
export class BusinessController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  @Get()
  async read() {
    return view(await this.prisma.businessSettings.findUniqueOrThrow({ where: { id: 1 } }));
  }

  @Patch()
  update(
    @CurrentStaff() { staff }: StaffActor,
    @Body({ schema: updateSchema }) data: z.output<typeof updateSchema>,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const settings = await tx.businessSettings.update({ where: { id: 1 }, data });
      await this.audit.log(tx, {
        staffId: staff.id,
        action: 'business_settings.changed',
        entity: 'business_settings',
        details: { ...data },
      });
      return view(settings);
    });
  }
}

const view = (settings: BusinessSettings) => ({
  brandId: settings.brandId,
  nameAr: settings.nameAr,
  nameEn: settings.nameEn,
  currency: settings.currency,
  vatRegistered: settings.vatRegistered,
  vatRate: settings.vatRate.toNumber(),
  taxNumber: settings.taxNumber,
  ticketReplyHours: settings.ticketReplyHours,
});

/** What the customer app needs before anyone signs in. */
@Controller('config')
export class PublicConfigController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async read() {
    const [business, otp] = await Promise.all([
      this.prisma.businessSettings.findUniqueOrThrow({ where: { id: 1 } }),
      this.prisma.otpSettings.findUnique({ where: { id: 1 } }),
    ]);
    return {
      brandId: business.brandId,
      nameAr: business.nameAr,
      nameEn: business.nameEn,
      currency: business.currency,
      signIn: {
        primary: otp?.primary ?? null,
        fallback: otp?.fallback ?? null,
        codeLength: CODE_LENGTH,
      },
    };
  }
}
