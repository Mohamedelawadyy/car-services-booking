import type { ApprovalStatus, Prisma } from '../generated/prisma/client.js';

export const itemInclude = {
  part: true,
  service: true,
  warranty: true,
} satisfies Prisma.WorkOrderItemInclude;
export type ItemRow = Prisma.WorkOrderItemGetPayload<{ include: typeof itemInclude }>;

const AGREED: ApprovalStatus[] = ['INCLUDED', 'APPROVED'];

/** What will be done and paid for. */
export const isAgreed = (item: { approval: ApprovalStatus }): boolean =>
  AGREED.includes(item.approval);

export const lineTotal = (item: { unitPrice: Prisma.Decimal; quantity: number }): Prisma.Decimal =>
  item.unitPrice.mul(item.quantity);

/** The same for customers and staff. Costs and warehouses are added for staff. */
export const viewItem = (item: ItemRow) => ({
  id: item.id,
  kind: item.kind,
  /** Labour is typed by hand, so it has no translation. */
  nameAr: item.part?.nameAr ?? item.service?.nameAr ?? item.description,
  nameEn: item.part?.nameEn ?? item.service?.nameEn ?? item.description,
  reason: item.reason,
  quantity: item.quantity,
  unitPrice: item.unitPrice.toNumber(),
  total: lineTotal(item).toNumber(),
  warrantyDays: item.warrantyDays,
  warrantyEndsOn: item.warranty?.endsOn.toISOString().slice(0, 10) ?? null,
  approval: item.approval,
});
