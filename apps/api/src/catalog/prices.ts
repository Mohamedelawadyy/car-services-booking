import type { Prisma, ServicePrice } from '../generated/prisma/client.js';

/**
 * The most specific price wins: model and branch, then the model, then the
 * branch, then the base price. null when the service has no price at all.
 */
export function priceFor(
  prices: readonly Pick<ServicePrice, 'modelId' | 'branchId' | 'price'>[],
  modelId: string | null,
  branchId: string | null,
): Prisma.Decimal | null {
  const find = (model: string | null, branch: string | null) =>
    prices.find((p) => p.modelId === model && p.branchId === branch)?.price;
  return (
    find(modelId, branchId) ?? find(modelId, null) ?? find(null, branchId) ?? find(null, null) ?? null
  );
}
