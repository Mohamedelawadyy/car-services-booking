import type { StaffAccess } from '../access/staff-access.js';
import { conflict, forbidden } from '../common/errors.js';
import { Prisma, type PartStock, type StockMovementKind } from '../generated/prisma/client.js';
import type { Db } from '../prisma/client.js';

export interface StockKey {
  partId: string;
  warehouseId: string;
}

export interface Movement extends StockKey {
  kind: StockMovementKind;
  onHand?: number;
  reserved?: number;
  /** For goods coming in. Without it they come in at the current average. */
  unitCost?: Prisma.Decimal;
  /** Empty when the system did it. */
  staffId: string | null;
  workOrderId?: string;
  purchaseId?: string;
  transferId?: string;
  reason?: string;
}

export const available = (stock: Pick<PartStock, 'onHand' | 'reserved'>): number =>
  stock.onHand - stock.reserved;

/**
 * Locks the rows that a change will touch, always in the same order, so two
 * changes can wait for one another but never get stuck.
 */
export async function lockStock(tx: Db, keys: readonly StockKey[]): Promise<PartStock[]> {
  const unique = new Map(keys.map((k) => [`${k.partId}:${k.warehouseId}`, k]));
  const rows: PartStock[] = [];
  for (const [, key] of [...unique].sort(([a], [b]) => (a < b ? -1 : 1))) {
    const { partId, warehouseId } = key;
    const where = { partId_warehouseId: { partId, warehouseId } };
    // Not Prisma's upsert: with nothing to update it reads first, and two
    // first uses at the same moment would then collide.
    await tx.$executeRaw`
      INSERT INTO part_stock (part_id, warehouse_id) VALUES (${partId}::uuid, ${warehouseId}::uuid)
      ON CONFLICT DO NOTHING`;
    await tx.$queryRaw`
      SELECT 1 AS locked FROM part_stock
      WHERE part_id = ${partId}::uuid AND warehouse_id = ${warehouseId}::uuid FOR UPDATE`;
    rows.push(await tx.partStock.findUniqueOrThrow({ where }));
  }
  return rows;
}

/** The only way that a quantity changes: always with a row that says why. */
export async function moveStock(tx: Db, movement: Movement): Promise<PartStock> {
  const { partId, warehouseId, onHand = 0, reserved = 0 } = movement;
  const [before] = await lockStock(tx, [{ partId, warehouseId }]);
  if (!before) throw new Error('lockStock returned nothing');
  const after = { onHand: before.onHand + onHand, reserved: before.reserved + reserved };
  if (after.reserved < 0 || after.onHand < after.reserved) {
    throw conflict('not_enough_stock', 'There are not enough free pieces in this warehouse');
  }
  const unitCost = movement.unitCost ?? before.averageCost;
  const averageCost =
    onHand > 0
      ? before.averageCost
          .mul(before.onHand)
          .add(unitCost.mul(onHand))
          .div(after.onHand)
          .toDecimalPlaces(2)
      : before.averageCost;

  await tx.stockMovement.create({
    data: {
      partId,
      warehouseId,
      kind: movement.kind,
      onHandDelta: onHand,
      reservedDelta: reserved,
      onHandAfter: after.onHand,
      unitCost,
      staffId: movement.staffId,
      workOrderId: movement.workOrderId,
      purchaseId: movement.purchaseId,
      transferId: movement.transferId,
      reason: movement.reason,
    },
  });
  return tx.partStock.update({
    where: { partId_warehouseId: { partId, warehouseId } },
    data: { ...after, averageCost },
  });
}

/** Where a branch gets its parts: its own warehouse first, then the main one. */
export async function warehousesFor(tx: Db, branchId: string): Promise<string[]> {
  const rows = await tx.warehouse.findMany({
    where: { active: true, OR: [{ branchId }, { kind: 'MAIN' }] },
  });
  return rows.sort((a, b) => Number(a.branchId === null) - Number(b.branchId === null)).map((w) => w.id);
}

export interface ReservableItem {
  id: string;
  partId: string | null;
  quantity: number;
  workOrderId: string;
}

/**
 * Holds approved parts for this car. A part that is not in stock stays on the
 * storekeeper's list, because the customer's answer must never fail over it.
 */
export async function reserveParts(
  tx: Db,
  items: readonly ReservableItem[],
  warehouseIds: readonly string[],
  staffId: string | null,
): Promise<void> {
  const parts = items.flatMap((i) => (i.partId ? [{ ...i, partId: i.partId }] : []));
  await lockStock(
    tx,
    parts.flatMap(({ partId }) => warehouseIds.map((warehouseId) => ({ partId, warehouseId }))),
  );
  for (const { id, partId, quantity, workOrderId } of parts) {
    for (const warehouseId of warehouseIds) {
      const stock = await tx.partStock.findUniqueOrThrow({
        where: { partId_warehouseId: { partId, warehouseId } },
      });
      if (available(stock) < quantity) continue;
      await moveStock(tx, {
        partId,
        warehouseId,
        kind: 'RESERVE',
        reserved: quantity,
        staffId,
        workOrderId,
      });
      await tx.workOrderItem.update({
        where: { id },
        data: { warehouseId, reserved: quantity },
      });
      break;
    }
  }
}

export interface HeldItem extends ReservableItem {
  warehouseId: string | null;
  reserved: number;
}

export async function releaseItem(tx: Db, item: HeldItem, staffId: string | null, reason: string) {
  if (item.reserved === 0 || !item.partId || !item.warehouseId) return;
  await moveStock(tx, {
    partId: item.partId,
    warehouseId: item.warehouseId,
    kind: 'RELEASE',
    reserved: -item.reserved,
    staffId,
    workOrderId: item.workOrderId,
    reason,
  });
  await tx.workOrderItem.update({ where: { id: item.id }, data: { reserved: 0 } });
}

interface WarehouseScope {
  kind: 'MAIN' | 'BRANCH';
  branchId: string | null;
}

/**
 * The main warehouse belongs to every branch, so moving its stock takes a role
 * for every branch. Anyone who sees stock may see what it holds.
 */
export function requireWarehouse(
  access: StaffAccess,
  permission: 'stock.view' | 'stock.move' | 'stock.adjust',
  warehouse: WarehouseScope,
): void {
  if (permission === 'stock.view' && warehouse.kind === 'MAIN') {
    if (!access.hasAnywhere('stock.view')) throw forbidden();
    return;
  }
  access.require(permission, warehouse.branchId);
}
