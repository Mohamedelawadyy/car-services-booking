import { Body, Controller, Get, HttpCode, Param, Post, Query, StreamableFile } from '@nestjs/common';
import { z } from 'zod';
import {
  CurrentCustomer,
  CurrentStaff,
  type CustomerActor,
  CustomerOnly,
  type StaffActor,
  StaffOnly,
} from '../access/auth.js';
import { daySchema } from '../common/time.js';
import { PaymentMethod } from '../generated/prisma/client.js';
import { InvoicesService } from './invoices.service.js';
import { invoicePdf } from './pdf.js';

const id = { schema: z.uuid() };
const amount = z.number().positive().max(10_000_000).multipleOf(0.01);
const reason = z.string().trim().min(3).max(300);
const method = z.enum(PaymentMethod);

const paySchema = z.strictObject({ method, amount });
const refundSchema = paySchema.extend({ reason });
const creditSchema = z.strictObject({ amount, reason });
const listQuery = {
  schema: z.object({
    branchId: z.uuid().optional(),
    customerId: z.uuid().optional(),
    from: daySchema.optional(),
    to: daySchema.optional(),
  }),
};

const asFile = async (invoice: Parameters<typeof invoicePdf>[0]) =>
  new StreamableFile(await invoicePdf(invoice), {
    type: 'application/pdf',
    disposition: `inline; filename="invoice-${invoice.number}.pdf"`,
  });

@Controller('me/invoices')
@CustomerOnly()
export class MyInvoicesController {
  constructor(private readonly invoices: InvoicesService) {}

  @Get()
  list(@CurrentCustomer() { customer }: CustomerActor) {
    return this.invoices.listOwn(customer.id);
  }

  @Get(':id')
  read(@CurrentCustomer() { customer }: CustomerActor, @Param('id', id) invoiceId: string) {
    return this.invoices.readOwn(customer.id, invoiceId);
  }

  @Get(':id/pdf')
  async pdf(@CurrentCustomer() { customer }: CustomerActor, @Param('id', id) invoiceId: string) {
    return asFile(await this.invoices.readOwn(customer.id, invoiceId));
  }
}

@Controller('invoices')
export class InvoicesController {
  constructor(private readonly invoices: InvoicesService) {}

  @Get()
  @StaffOnly('invoices.view')
  list(@CurrentStaff() actor: StaffActor, @Query(listQuery) query: z.output<typeof listQuery.schema>) {
    return this.invoices.list(actor, query);
  }

  @Get(':id')
  @StaffOnly('invoices.view')
  read(@CurrentStaff() actor: StaffActor, @Param('id', id) invoiceId: string) {
    return this.invoices.read(actor, invoiceId);
  }

  @Get(':id/pdf')
  @StaffOnly('invoices.view')
  async pdf(@CurrentStaff() actor: StaffActor, @Param('id', id) invoiceId: string) {
    return asFile(await this.invoices.read(actor, invoiceId));
  }

  @Post(':id/payments')
  @HttpCode(200)
  @StaffOnly('invoices.issue')
  pay(
    @CurrentStaff() actor: StaffActor,
    @Param('id', id) invoiceId: string,
    @Body({ schema: paySchema }) body: z.output<typeof paySchema>,
  ) {
    return this.invoices.pay(actor, invoiceId, body.method, body.amount);
  }

  @Post(':id/refunds')
  @HttpCode(200)
  @StaffOnly('invoices.discount')
  refund(
    @CurrentStaff() actor: StaffActor,
    @Param('id', id) invoiceId: string,
    @Body({ schema: refundSchema }) body: z.output<typeof refundSchema>,
  ) {
    return this.invoices.refund(actor, invoiceId, body.method, body.amount, body.reason);
  }

  @Post(':id/credit-notes')
  @HttpCode(200)
  @StaffOnly('invoices.discount')
  credit(
    @CurrentStaff() actor: StaffActor,
    @Param('id', id) invoiceId: string,
    @Body({ schema: creditSchema }) body: z.output<typeof creditSchema>,
  ) {
    return this.invoices.credit(actor, invoiceId, body.amount, body.reason);
  }
}
