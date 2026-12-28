import { Prisma } from '../generated/prisma/client.js';

export const invoiceInclude = {
  payments: { orderBy: { receivedAt: 'asc' } },
  creditNotes: { orderBy: { issuedAt: 'asc' } },
} satisfies Prisma.InvoiceInclude;

interface Money {
  total: Prisma.Decimal;
  payments: { amount: Prisma.Decimal; refund: boolean }[];
  creditNotes: { amount: Prisma.Decimal }[];
}

const sum = (rows: { amount: Prisma.Decimal }[]): Prisma.Decimal =>
  rows.reduce((total, r) => total.add(r.amount), new Prisma.Decimal(0));

export const creditedOf = (invoice: Money): Prisma.Decimal => sum(invoice.creditNotes);

/** What the center holds: payments less what it gave back. */
export const paidOf = (invoice: Money): Prisma.Decimal =>
  sum(invoice.payments.filter((p) => !p.refund)).sub(sum(invoice.payments.filter((p) => p.refund)));

/** Above zero the customer owes it. Below zero the center does. */
export const balanceOf = (invoice: Money): Prisma.Decimal =>
  invoice.total.sub(creditedOf(invoice)).sub(paidOf(invoice));
