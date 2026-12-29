import { Body, Controller, Delete, Get, HttpCode, Param, Post } from '@nestjs/common';
import { z } from 'zod';
import {
  CurrentCustomer,
  CurrentStaff,
  type CustomerActor,
  CustomerOnly,
  type StaffActor,
  StaffOnly,
} from '../access/auth.js';
import { nameSchema } from '../common/contacts.js';
import { CallOutcome } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { audienceSchema } from './audience.js';
import { CampaignsService } from './campaigns.service.js';
import { findOffers } from './offers.js';

const id = { schema: z.uuid() };
const text = z.string().trim().min(2).max(500);
const quietDays = z.number().int().min(0).max(365).default(7);

const previewSchema = z.strictObject({ audience: audienceSchema, quietDays });
const exportSchema = z.strictObject({ audience: audienceSchema });
const createSchema = z.strictObject({
  name: nameSchema,
  audience: audienceSchema,
  titleAr: nameSchema,
  titleEn: nameSchema,
  bodyAr: text,
  bodyEn: text,
  serviceId: z.uuid().nullable().default(null),
  offerPercent: z.number().int().min(1).max(100).nullable().default(null),
  offerDays: z.number().int().min(1).max(365).default(14),
  repeats: z.boolean().default(false),
  repeatDays: z.number().int().min(1).max(3650).default(180),
  quietDays,
});
const callSchema = z.strictObject({
  outcome: z.enum(CallOutcome),
  note: z.string().trim().max(500).default(''),
});

@Controller('audience')
@StaffOnly('customers.follow_up')
export class AudienceController {
  constructor(private readonly campaigns: CampaignsService) {}

  @Post()
  @HttpCode(200)
  preview(
    @CurrentStaff() actor: StaffActor,
    @Body({ schema: previewSchema }) body: z.output<typeof previewSchema>,
  ) {
    return this.campaigns.preview(actor, body.audience, body.quietDays);
  }

  @Post('export')
  @HttpCode(200)
  export(
    @CurrentStaff() actor: StaffActor,
    @Body({ schema: exportSchema }) body: z.output<typeof exportSchema>,
  ) {
    return this.campaigns.export(actor, body.audience);
  }

  @Post(':id/calls')
  @HttpCode(204)
  recordCall(
    @CurrentStaff() actor: StaffActor,
    @Param('id', id) customerId: string,
    @Body({ schema: callSchema }) body: z.output<typeof callSchema>,
  ) {
    return this.campaigns.recordCall(actor, customerId, body.outcome, body.note);
  }
}

@Controller('campaigns')
@StaffOnly('campaigns.manage')
export class CampaignsController {
  constructor(private readonly campaigns: CampaignsService) {}

  @Get()
  list(@CurrentStaff() actor: StaffActor) {
    return this.campaigns.list(actor);
  }

  @Post()
  create(
    @CurrentStaff() actor: StaffActor,
    @Body({ schema: createSchema }) body: z.output<typeof createSchema>,
  ) {
    return this.campaigns.create(actor, body);
  }

  @Post(':id/start')
  @HttpCode(200)
  start(@CurrentStaff() actor: StaffActor, @Param('id', id) campaignId: string) {
    return this.campaigns.start(actor, campaignId);
  }

  @Post(':id/stop')
  @HttpCode(204)
  stop(@CurrentStaff() actor: StaffActor, @Param('id', id) campaignId: string) {
    return this.campaigns.stop(actor, campaignId);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@CurrentStaff() actor: StaffActor, @Param('id', id) campaignId: string) {
    return this.campaigns.remove(actor, campaignId);
  }
}

@Controller('me/offers')
@CustomerOnly()
export class MyOffersController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async list(@CurrentCustomer() { customer }: CustomerActor) {
    const offers = await findOffers(this.prisma, customer.id);
    return offers.map(({ id: offerId, offerEndsAt, campaign }) => ({
      id: offerId,
      titleAr: campaign.titleAr,
      titleEn: campaign.titleEn,
      bodyAr: campaign.bodyAr,
      bodyEn: campaign.bodyEn,
      percent: campaign.offerPercent,
      /** null when it covers every service of the booking. */
      serviceId: campaign.serviceId,
      endsAt: offerEndsAt,
    }));
  }
}
