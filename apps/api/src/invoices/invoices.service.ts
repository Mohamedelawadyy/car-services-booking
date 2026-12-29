import { Injectable } from '@nestjs/common';
import type { StaffActor } from '../access/auth.js';
import { AuditService } from '../audit/audit.service.js';
import { badRequest, conflict, notFound } from '../common/errors.js';
import { addDays, atLocal, localDay } from '../common/time.js';
import { type PaymentMethod, Prisma } from '../generated/prisma/client.js';
import { bookedOffer, visitDiscount } from '../marketing/offers.js';
import { notify } from '../notifications/notify.js';
import type { Db } from '../prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { isAgreed, lineTotal } from '../work-orders/items.js';
import { lockWorkOrder } from '../work-orders/lock.js';
import { balanceOf, creditedOf, invoiceInclude, paidOf } from './balance.js';

const include = {
  ...invoiceInclude,
  customer: true,
  issuedBy: true,
  items: {
    include: { workOrderItem: { include: { part: true, service: true, warranty: true } } },
    orderBy: { id: 'asc' },
  },
  workOrder: {
    include: {
      engine: true,
      booking: { include: { branch: true, vehicle: { include: { model: true } } } },
    },
  },
} satisfies Prisma.InvoiceInclude;
type InvoiceRow = Prisma.InvoiceGetPayload<{ include: typeof include }>;

export interface InvoiceFilter {
  branchId?: string;
  customerId?: string;
  from?: string;
  to?: string;
}

@Injectable()
export class InvoicesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /** Only what the customer agreed to, at the price they agreed to. */
  async issue(actor: StaffActor, workOrderId: string, discountAmount: number) {
    const id = await this.prisma.$transaction(async (tx) => {
      await lockWorkOrder(tx, workOrderId);
      const order = await tx.workOrder.findUnique({
        where: { id: workOrderId },
        include: { booking: { include: bookedOffer }, invoice: true, items: { orderBy: { id: 'asc' } } },
      });
      if (!order) throw notFound('Work order');
      const { branchId, customerId } = order.booking;
      actor.access.require('invoices.issue', branchId);
      if (discountAmount > 0) actor.access.require('invoices.discount', branchId);
      if (order.invoice) throw conflict('invoiced', 'This visit has an invoice');
      if (order.booking.status !== 'READY') throw conflict('not_ready', 'The work is not finished');

      const lines = order.items.filter(isAgreed);
      if (lines.length === 0) throw conflict('nothing_to_charge', 'Nothing was agreed on');
      const subtotal = lines.reduce((sum, i) => sum.add(lineTotal(i)), new Prisma.Decimal(0));
      // The offer was promised to the customer, so it needs nobody's permission.
      const offer = visitDiscount(order.booking, order.items);
      const discount = offer.add(discountAmount);
      if (discount.greaterThan(subtotal)) {
        throw badRequest('discount_too_high', 'The discount is more than the invoice');
      }
      const total = subtotal.sub(discount);
      const { vatRegistered, vatRate } = await tx.businessSettings.findUniqueOrThrow({
        where: { id: 1 },
      });
      const invoice = await tx.invoice.create({
        data: {
          number: await this.nextNumber(tx, 'invoice'),
          workOrderId,
          customerId,
          issuedById: actor.staff.id,
          subtotal,
          discount,
          total,
          vatRate: vatRegistered ? vatRate : null,
          vatAmount: vatRegistered ? vatInside(total, vatRate) : 0,
          items: {
            create: lines.map((i) => ({
              workOrderItemId: i.id,
              kind: i.kind,
              description: i.description,
              quantity: i.quantity,
              unitPrice: i.unitPrice,
              total: lineTotal(i),
            })),
          },
        },
      });
      await this.log(tx, actor, 'invoice.issued', invoice.id, branchId, {
        number: invoice.number,
        total: total.toNumber(),
        discount: discountAmount,
        ...(offer.isZero() ? {} : { offer: offer.toNumber() }),
      });
      await notify(tx, customerId, 'INVOICE_ISSUED', {
        invoiceId: invoice.id,
        number: invoice.number,
      });
      return invoice.id;
    });
    return this.read(actor, id);
  }

  async pay(actor: StaffActor, id: string, method: PaymentMethod, amount: number) {
    await this.change(id, async (tx, invoice, branchId) => {
      actor.access.require('invoices.issue', branchId);
      if (balanceOf(invoice).lessThan(amount)) {
        throw conflict('more_than_due', 'This is more than what is left to pay');
      }
      await tx.payment.create({
        data: { invoiceId: id, method, amount, receivedById: actor.staff.id },
      });
    });
    return this.read(actor, id);
  }

  /** Money back: after a credit note, or for a payment typed by mistake. */
  async refund(actor: StaffActor, id: string, method: PaymentMethod, amount: number, reason: string) {
    await this.change(id, async (tx, invoice, branchId) => {
      actor.access.require('invoices.discount', branchId);
      if (paidOf(invoice).lessThan(amount)) {
        throw conflict('more_than_paid', 'This is more than the customer paid');
      }
      await tx.payment.create({
        data: { invoiceId: id, method, amount, refund: true, receivedById: actor.staff.id },
      });
      await this.log(tx, actor, 'invoice.refunded', id, branchId, {
        number: invoice.number,
        amount,
        reason,
      });
    });
    return this.read(actor, id);
  }

  /** An invoice is never edited. This is how it is corrected. */
  async credit(actor: StaffActor, id: string, amount: number, reason: string) {
    await this.change(id, async (tx, invoice, branchId) => {
      actor.access.require('invoices.discount', branchId);
      if (creditedOf(invoice).add(amount).greaterThan(invoice.total)) {
        throw conflict('more_than_invoice', 'This is more than the invoice');
      }
      const note = await tx.creditNote.create({
        data: {
          number: await this.nextNumber(tx, 'credit_note'),
          invoiceId: id,
          amount,
          reason,
          issuedById: actor.staff.id,
        },
      });
      await this.log(tx, actor, 'invoice.credited', id, branchId, {
        number: invoice.number,
        creditNote: note.number,
        amount,
        reason,
      });
    });
    return this.read(actor, id);
  }

  async read(actor: StaffActor, id: string) {
    const invoice = await this.prisma.invoice.findUnique({ where: { id }, include });
    if (!invoice) throw notFound('Invoice');
    actor.access.require('invoices.view', invoice.workOrder.booking.branchId);
    return this.view(invoice);
  }

  async list({ access }: StaffActor, filter: InvoiceFilter) {
    if (filter.branchId) access.require('invoices.view', filter.branchId);
    const branches = access.branches('invoices.view');
    const rows = await this.prisma.invoice.findMany({
      where: {
        customerId: filter.customerId,
        issuedAt: {
          ...(filter.from ? { gte: atLocal(filter.from, 0) } : {}),
          ...(filter.to ? { lt: atLocal(addDays(filter.to, 1), 0) } : {}),
        },
        workOrder: {
          booking: {
            branchId: filter.branchId ?? (branches === 'all' ? undefined : { in: branches }),
          },
        },
      },
      include,
      orderBy: { issuedAt: 'desc' },
      take: 200,
    });
    return rows.map((r) => ({ ...summary(r), customer: viewCustomerOf(r) }));
  }

  async listOwn(customerId: string) {
    const rows = await this.prisma.invoice.findMany({
      where: { customerId },
      include,
      orderBy: { issuedAt: 'desc' },
    });
    return rows.map(summary);
  }

  async readOwn(customerId: string, id: string) {
    const invoice = await this.prisma.invoice.findFirst({ where: { id, customerId }, include });
    if (!invoice) throw notFound('Invoice');
    return this.view(invoice);
  }

  /** Reads the invoice while nobody else can pay or correct it. */
  private async change(
    id: string,
    work: (tx: Db, invoice: InvoiceRow, branchId: string) => Promise<void>,
  ) {
    await this.prisma.$transaction(async (tx) => {
      const found = await tx.invoice.findUnique({ where: { id } });
      if (!found) throw notFound('Invoice');
      await lockWorkOrder(tx, found.workOrderId);
      const invoice = await tx.invoice.findUniqueOrThrow({ where: { id }, include });
      await work(tx, invoice, invoice.workOrder.booking.branchId);
    });
  }

  /** One after the other within the year, without gaps: 2026-1001, 2026-1002. */
  private async nextNumber(tx: Db, kind: 'invoice' | 'credit_note'): Promise<string> {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`number:${kind}`}, 0))::text`;
    const prefix = `${kind === 'invoice' ? '' : 'CN-'}${localDay(new Date()).slice(0, 4)}-`;
    const table = Prisma.raw(kind === 'invoice' ? 'invoices' : 'credit_notes');
    const [row] = await tx.$queryRaw<[{ last: number | null }]>`
      SELECT max(substr(number, ${prefix.length + 1}::int)::int) AS last FROM ${table}
      WHERE number LIKE ${`${prefix}%`}`;
    const last = row.last ?? 1000;
    return `${prefix}${last + 1}`;
  }

  private log(
    tx: Db,
    actor: StaffActor,
    action: string,
    id: string,
    branchId: string,
    details: Prisma.InputJsonObject,
  ) {
    return this.audit.log(tx, {
      staffId: actor.staff.id,
      action,
      entity: 'invoice',
      entityId: id,
      branchId,
      details,
    });
  }

  private async view(invoice: InvoiceRow) {
    const { workOrder } = invoice;
    const { booking } = workOrder;
    const business = await this.prisma.businessSettings.findUniqueOrThrow({ where: { id: 1 } });
    return {
      ...summary(invoice),
      business: {
        nameAr: business.nameAr,
        nameEn: business.nameEn,
        taxNumber: business.taxNumber,
        currency: business.currency,
      },
      customer: viewCustomerOf(invoice),
      vehicle: {
        make: booking.vehicle.model.make,
        model: booking.vehicle.model.name,
        year: booking.vehicle.year,
        plate: booking.vehicle.plate,
        chassisNumber: booking.vehicle.chassisNumber,
        engineNumber: workOrder.engine?.number ?? null,
        odometer: workOrder.odometer,
      },
      items: invoice.items.map((i) => ({
        kind: i.kind,
        nameAr: i.description,
        nameEn:
          i.workOrderItem.part?.nameEn ?? i.workOrderItem.service?.nameEn ?? i.description,
        quantity: i.quantity,
        unitPrice: i.unitPrice.toNumber(),
        total: i.total.toNumber(),
        warrantyDays: i.workOrderItem.warrantyDays,
        warrantyEndsOn: i.workOrderItem.warranty?.endsOn.toISOString().slice(0, 10) ?? null,
      })),
      subtotal: invoice.subtotal.toNumber(),
      discount: invoice.discount.toNumber(),
      /** null when the center is not registered for VAT. */
      vat:
        invoice.vatRate === null
          ? null
          : {
              rate: invoice.vatRate.toNumber(),
              beforeVat: invoice.total.sub(invoice.vatAmount).toNumber(),
              amount: invoice.vatAmount.toNumber(),
            },
      payments: invoice.payments.map((p) => ({
        method: p.method,
        amount: p.amount.toNumber(),
        refund: p.refund,
        receivedAt: p.receivedAt,
      })),
      creditNotes: invoice.creditNotes.map((n) => ({
        number: n.number,
        amount: n.amount.toNumber(),
        reason: n.reason,
        issuedAt: n.issuedAt,
      })),
      issuedBy: invoice.issuedBy.name,
    };
  }
}

/** Prices already include VAT, so the customer pays what they were shown. */
export const vatInside = (total: Prisma.Decimal, rate: Prisma.Decimal): Prisma.Decimal =>
  total.mul(rate).div(rate.add(100)).toDecimalPlaces(2);

const viewCustomerOf = ({ customer }: InvoiceRow) => ({
  id: customer.id,
  name: customer.name,
  phone: customer.phone,
});

const summary = (invoice: InvoiceRow) => {
  const { booking } = invoice.workOrder;
  return {
    id: invoice.id,
    number: invoice.number,
    issuedAt: invoice.issuedAt,
    bookingId: booking.id,
    bookingNumber: booking.number,
    branch: { id: booking.branch.id, nameAr: booking.branch.nameAr, nameEn: booking.branch.nameEn },
    plate: booking.vehicle.plate,
    total: invoice.total.toNumber(),
    credited: creditedOf(invoice).toNumber(),
    paid: paidOf(invoice).toNumber(),
    /** Above zero is left to pay. Below zero is owed to the customer. */
    balance: balanceOf(invoice).toNumber(),
  };
};
