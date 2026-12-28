import { randomInt } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { StaffActor } from '../access/auth.js';
import { AuditService } from '../audit/audit.service.js';
import { badRequest, conflict, forbidden, notFound } from '../common/errors.js';
import { v7 as uuid } from '../common/uuid.js';
import { Prisma, type Warehouse } from '../generated/prisma/client.js';
import { type Db, isUniqueViolation } from '../prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { lockWorkOrder } from '../work-orders/lock.js';
import {
  available,
  lockStock,
  moveStock,
  releaseItem,
  requireWarehouse,
  reserveParts,
} from './stock.js';

export interface PartInput {
  sku: string;
  barcode?: string;
  nameAr: string;
  nameEn: string;
  salePrice: number;
  warrantyDays: number;
  /** The models it fits. Empty = any. */
  modelIds: string[];
}

interface Line {
  partId: string;
  quantity: number;
}

export interface PurchaseInput {
  supplierId: string;
  warehouseId: string;
  /** The number on the supplier's own invoice. */
  supplierNumber: string;
  items: (Line & { unitCost?: number })[];
}

const partInclude = { fitments: true } satisfies Prisma.PartInclude;

@Injectable()
export class StockService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  // ---------------------------------------------------------------- Parts

  async searchParts(search: string) {
    const rows = await this.prisma.part.findMany({
      where: {
        active: true,
        OR: [
          { barcode: search },
          { sku: { contains: search, mode: 'insensitive' } },
          { nameAr: { contains: search, mode: 'insensitive' } },
          { nameEn: { contains: search, mode: 'insensitive' } },
        ],
      },
      include: partInclude,
      orderBy: { nameAr: 'asc' },
      take: 50,
    });
    return rows.map(viewPart);
  }

  /** How many pieces are free in every warehouse. Never the cost. */
  async availability(partId: string) {
    const rows = await this.prisma.partStock.findMany({
      where: { partId, warehouse: { active: true } },
      include: { warehouse: true },
    });
    return rows.map((r) => ({ warehouse: viewWarehouse(r.warehouse), available: available(r) }));
  }

  async createPart(actor: StaffActor, input: PartInput) {
    actor.access.require('catalog.manage', null);
    const { modelIds, barcode, ...data } = input;
    return this.explain(
      this.prisma.$transaction(async (tx) => {
        const part = await tx.part.create({
          data: {
            ...data,
            // Without one from the factory, the center prints its own label.
            barcode: barcode ?? ownBarcode(),
            fitments: { create: modelIds.map((modelId) => ({ modelId })) },
          },
          include: partInclude,
        });
        await this.log(tx, actor, 'part.created', 'part', part.id, null, { sku: part.sku });
        return viewPart(part);
      }),
    );
  }

  async updatePart(actor: StaffActor, id: string, input: Partial<PartInput> & { active?: boolean }) {
    actor.access.require('catalog.manage', null);
    const { modelIds, ...data } = input;
    return this.explain(
      this.prisma.$transaction(async (tx) => {
        const part = await tx.part.update({
          where: { id },
          data: {
            ...data,
            ...(modelIds
              ? { fitments: { deleteMany: {}, create: modelIds.map((modelId) => ({ modelId })) } }
              : {}),
          },
          include: partInclude,
        });
        await this.log(tx, actor, 'part.updated', 'part', id, null, { ...input });
        return viewPart(part);
      }),
    );
  }

  // ------------------------------------------------------------ Warehouses

  async listWarehouses({ access }: StaffActor) {
    const branches = access.branches('stock.view');
    const rows = await this.prisma.warehouse.findMany({
      where: {
        active: true,
        ...(branches === 'all' ? {} : { OR: [{ kind: 'MAIN' }, { branchId: { in: branches } }] }),
      },
      orderBy: { kind: 'asc' },
    });
    return rows.map(viewWarehouse);
  }

  /** With `low`, only what has come down to its alert level. */
  async list({ access }: StaffActor, warehouseId: string, search: string, low: boolean) {
    const warehouse = await this.warehouse(this.prisma, warehouseId);
    requireWarehouse(access, 'stock.view', warehouse);
    const rows = await this.prisma.partStock.findMany({
      where: {
        warehouseId,
        part: {
          active: true,
          ...(search
            ? {
                OR: [
                  { barcode: search },
                  { sku: { contains: search, mode: 'insensitive' } },
                  { nameAr: { contains: search, mode: 'insensitive' } },
                  { nameEn: { contains: search, mode: 'insensitive' } },
                ],
              }
            : {}),
        },
      },
      include: { part: true },
      orderBy: { part: { nameAr: 'asc' } },
    });
    const seesCost = access.has('stock.view_cost', warehouse.branchId);
    return rows
      .map((r) => ({
        partId: r.partId,
        sku: r.part.sku,
        barcode: r.part.barcode,
        nameAr: r.part.nameAr,
        nameEn: r.part.nameEn,
        salePrice: r.part.salePrice.toNumber(),
        onHand: r.onHand,
        reserved: r.reserved,
        available: available(r),
        alertAt: r.alertAt,
        low: available(r) <= r.alertAt,
        ...(seesCost ? { averageCost: r.averageCost.toNumber() } : {}),
      }))
      .filter((r) => !low || r.low);
  }

  async movements({ access }: StaffActor, warehouseId: string, partId: string) {
    const warehouse = await this.warehouse(this.prisma, warehouseId);
    requireWarehouse(access, 'stock.view', warehouse);
    const seesCost = access.has('stock.view_cost', warehouse.branchId);
    const rows = await this.prisma.stockMovement.findMany({
      where: { warehouseId, partId },
      include: { staff: true, workOrder: { include: { booking: true } } },
      orderBy: { id: 'desc' },
      take: 200,
    });
    return rows.map((r) => ({
      id: r.id,
      kind: r.kind,
      onHandDelta: r.onHandDelta,
      reservedDelta: r.reservedDelta,
      onHandAfter: r.onHandAfter,
      reason: r.reason,
      createdAt: r.createdAt,
      /** null = the system, such as a reservation after an approval. */
      staff: r.staff?.name ?? null,
      bookingNumber: r.workOrder?.booking.number ?? null,
      ...(seesCost ? { unitCost: r.unitCost.toNumber() } : {}),
    }));
  }

  async setAlert(actor: StaffActor, warehouseId: string, partId: string, alertAt: number) {
    requireWarehouse(actor.access, 'stock.adjust', await this.warehouse(this.prisma, warehouseId));
    await this.checkParts(this.prisma, [partId]);
    await this.prisma.partStock.upsert({
      where: { partId_warehouseId: { partId, warehouseId } },
      create: { partId, warehouseId, alertAt },
      update: { alertAt },
    });
  }

  // -------------------------------------------------------------- Movements

  /**
   * Goods from a supplier. Someone who may not see costs receives by quantity,
   * and the accountant fills in the costs later.
   */
  async receive(actor: StaffActor, input: PurchaseInput) {
    const { supplierId, warehouseId, supplierNumber, items } = input;
    return this.prisma.$transaction(async (tx) => {
      const warehouse = await this.warehouse(tx, warehouseId);
      requireWarehouse(actor.access, 'stock.move', warehouse);
      if (
        items.some((i) => i.unitCost !== undefined) &&
        !actor.access.has('stock.view_cost', warehouse.branchId)
      ) {
        throw forbidden('cost_not_allowed', 'You cannot enter costs');
      }
      const supplier = await tx.supplier.findFirst({ where: { id: supplierId, active: true } });
      if (!supplier) throw badRequest('unknown_supplier', 'This supplier does not exist');
      await this.checkParts(
        tx,
        items.map((i) => i.partId),
      );
      if (supplierNumber) {
        // Pressing the button twice must not receive the goods twice.
        const key = `purchase:${supplierId}:${supplierNumber}`;
        await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${key}, 0))::text`;
        if ((await tx.purchase.count({ where: { supplierId, supplierNumber } })) > 0) {
          throw conflict('purchase_exists', 'This invoice was received before');
        }
      }
      const purchase = await tx.purchase.create({
        data: { supplierId, warehouseId, supplierNumber, items: { create: items } },
      });
      await lockStock(
        tx,
        items.map((i) => ({ partId: i.partId, warehouseId })),
      );
      for (const { partId, quantity, unitCost } of items) {
        await moveStock(tx, {
          partId,
          warehouseId,
          kind: 'PURCHASE',
          onHand: quantity,
          unitCost: unitCost === undefined ? undefined : new Prisma.Decimal(unitCost),
          staffId: actor.staff.id,
          purchaseId: purchase.id,
        });
      }
      return { id: purchase.id };
    });
  }

  async listPurchases({ access }: StaffActor, warehouseId: string, missingCost: boolean) {
    const warehouse = await this.warehouse(this.prisma, warehouseId);
    requireWarehouse(access, 'stock.view', warehouse);
    const seesCost = access.has('stock.view_cost', warehouse.branchId);
    const rows = await this.prisma.purchase.findMany({
      where: { warehouseId, ...(missingCost ? { items: { some: { unitCost: null } } } : {}) },
      include: { supplier: true, items: { include: { part: true } } },
      orderBy: { receivedAt: 'desc' },
      take: 100,
    });
    return rows.map((p) => ({
      id: p.id,
      supplier: { id: p.supplier.id, name: p.supplier.name },
      supplierNumber: p.supplierNumber,
      receivedAt: p.receivedAt,
      items: p.items.map((i) => ({
        partId: i.partId,
        nameAr: i.part.nameAr,
        nameEn: i.part.nameEn,
        quantity: i.quantity,
        ...(seesCost ? { unitCost: i.unitCost?.toNumber() ?? null } : {}),
      })),
    }));
  }

  /**
   * Corrects the average of the pieces that are still here. What was issued
   * before keeps the cost it was issued at.
   */
  async setCosts(actor: StaffActor, purchaseId: string, costs: { partId: string; unitCost: number }[]) {
    await this.prisma.$transaction(async (tx) => {
      const purchase = await tx.purchase.findUnique({
        where: { id: purchaseId },
        include: { items: true, warehouse: true, movements: true },
      });
      if (!purchase) throw notFound('Purchase');
      const { warehouse, warehouseId } = purchase;
      if (!actor.access.has('stock.view_cost', warehouse.branchId)) throw forbidden();
      await lockStock(
        tx,
        costs.map(({ partId }) => ({ partId, warehouseId })),
      );
      for (const { partId, unitCost } of costs) {
        const { count } = await tx.purchaseItem.updateMany({
          where: { purchaseId, partId, unitCost: null },
          data: { unitCost },
        });
        if (count === 0) throw conflict('cost_already_set', 'This cost was entered before');
        const item = purchase.items.find((i) => i.partId === partId)!;
        const assumed = purchase.movements.find((m) => m.partId === partId)!.unitCost;
        const where = { partId_warehouseId: { partId, warehouseId } };
        const stock = await tx.partStock.findUniqueOrThrow({ where });
        if (stock.onHand === 0) continue;
        const averageCost = new Prisma.Decimal(unitCost)
          .sub(assumed)
          .mul(Math.min(item.quantity, stock.onHand))
          .div(stock.onHand)
          .add(stock.averageCost)
          .toDecimalPlaces(2);
        await tx.partStock.update({
          where,
          data: { averageCost: Prisma.Decimal.max(averageCost, 0) },
        });
      }
      await this.log(tx, actor, 'purchase.costs_set', 'purchase', purchaseId, warehouse.branchId, {
        parts: costs.length,
      });
    });
  }

  /** A branch may draw from the main warehouse by itself, but not from another branch. */
  async transfer(actor: StaffActor, fromId: string, toId: string, items: Line[]) {
    if (fromId === toId) throw badRequest('same_warehouse', 'Choose two warehouses');
    return this.prisma.$transaction(async (tx) => {
      const from = await this.warehouse(tx, fromId);
      const to = await this.warehouse(tx, toId);
      requireWarehouse(actor.access, 'stock.move', from.kind === 'MAIN' ? to : from);
      await this.checkParts(
        tx,
        items.map((i) => i.partId),
      );
      await lockStock(
        tx,
        items.flatMap(({ partId }) => [
          { partId, warehouseId: fromId },
          { partId, warehouseId: toId },
        ]),
      );
      const transferId = uuid();
      const common = { transferId, staffId: actor.staff.id };
      for (const { partId, quantity } of items) {
        const source = await moveStock(tx, {
          ...common,
          partId,
          warehouseId: fromId,
          kind: 'TRANSFER_OUT',
          onHand: -quantity,
        });
        await moveStock(tx, {
          ...common,
          partId,
          warehouseId: toId,
          kind: 'TRANSFER_IN',
          onHand: quantity,
          unitCost: source.averageCost,
        });
      }
      return { transferId };
    });
  }

  /** After counting the shelf. */
  async adjust(
    actor: StaffActor,
    input: { warehouseId: string; partId: string; counted: number; reason: string },
  ) {
    const { warehouseId, partId, counted, reason } = input;
    return this.prisma.$transaction(async (tx) => {
      const warehouse = await this.warehouse(tx, warehouseId);
      requireWarehouse(actor.access, 'stock.adjust', warehouse);
      await this.checkParts(tx, [partId]);
      const [stock] = await lockStock(tx, [{ partId, warehouseId }]);
      const difference = counted - stock!.onHand;
      if (difference !== 0) {
        await moveStock(tx, {
          partId,
          warehouseId,
          kind: 'ADJUSTMENT',
          onHand: difference,
          staffId: actor.staff.id,
          reason,
        });
        await this.log(tx, actor, 'stock.adjusted', 'part', partId, warehouse.branchId, {
          warehouseId,
          from: stock!.onHand,
          to: counted,
          reason,
        });
      }
      return { onHand: counted, difference };
    });
  }

  // ------------------------------------------------- Parts for work orders

  /**
   * What technicians wait for: parts held in this warehouse, and for a branch
   * also the approved ones that no warehouse had.
   */
  async requests({ access }: StaffActor, warehouseId: string) {
    const warehouse = await this.warehouse(this.prisma, warehouseId);
    requireWarehouse(access, 'stock.view', warehouse);
    const { branchId } = warehouse;
    const rows = await this.prisma.workOrderItem.findMany({
      where: {
        kind: 'PART',
        approval: { in: ['APPROVED', 'INCLUDED'] },
        issued: 0,
        OR: [
          { warehouseId, reserved: { gt: 0 } },
          ...(branchId ? [{ reserved: 0, workOrder: { booking: { branchId } } }] : []),
        ],
      },
      include: {
        part: true,
        workOrder: {
          include: { technician: true, booking: { include: { vehicle: { include: { model: true } } } } },
        },
      },
      orderBy: { decidedAt: 'asc' },
    });
    return rows.map((i) => ({
      itemId: i.id,
      partId: i.partId,
      sku: i.part?.sku,
      barcode: i.part?.barcode,
      nameAr: i.part?.nameAr,
      nameEn: i.part?.nameEn,
      quantity: i.quantity,
      /** false = it has to be bought or moved here first. */
      inStock: i.reserved > 0,
      bookingNumber: i.workOrder.booking.number,
      technician: i.workOrder.technician?.name ?? null,
      vehicle: {
        plate: i.workOrder.booking.vehicle.plate,
        model: i.workOrder.booking.vehicle.model.name,
      },
    }));
  }

  /** Holds a part that arrived after the customer agreed. */
  async reserve(actor: StaffActor, itemId: string, warehouseId: string) {
    await this.prisma.$transaction(async (tx) => {
      const item = await this.lockedItem(tx, itemId);
      const warehouse = await this.warehouse(tx, warehouseId);
      const { branchId } = item.workOrder.booking;
      if (warehouse.kind === 'BRANCH' && warehouse.branchId !== branchId) {
        throw badRequest('other_branch', 'Move it to the branch first');
      }
      requireWarehouse(actor.access, 'stock.move', warehouse.kind === 'MAIN' ? { kind: 'BRANCH', branchId } : warehouse);
      if (!['APPROVED', 'INCLUDED'].includes(item.approval) || item.reserved + item.issued > 0) {
        throw conflict('nothing_to_reserve', 'This part does not need holding');
      }
      await reserveParts(tx, [item], [warehouseId], actor.staff.id);
      const { reserved } = await tx.workOrderItem.findUniqueOrThrow({ where: { id: itemId } });
      if (reserved === 0) {
        throw conflict('not_enough_stock', 'There are not enough free pieces in this warehouse');
      }
    });
  }

  /** The storekeeper hands the part over. Only now does the quantity go down. */
  async issue(actor: StaffActor, itemId: string, barcode?: string) {
    await this.prisma.$transaction(async (tx) => {
      const item = await this.lockedItem(tx, itemId);
      if (item.reserved === 0 || !item.partId || !item.warehouse) {
        throw conflict('nothing_to_issue', 'No piece is held for this item');
      }
      this.requireHandover(actor, item.warehouse, item.workOrder.booking.branchId);
      if (barcode !== undefined && barcode !== item.part?.barcode) {
        throw conflict('wrong_part', 'The barcode is of another part');
      }
      const stock = await moveStock(tx, {
        partId: item.partId,
        warehouseId: item.warehouse.id,
        kind: 'ISSUE',
        onHand: -item.reserved,
        reserved: -item.reserved,
        staffId: actor.staff.id,
        workOrderId: item.workOrderId,
      });
      await tx.workOrderItem.update({
        where: { id: itemId },
        data: { issued: item.reserved, reserved: 0, unitCost: stock.averageCost },
      });
    });
  }

  /** The technician brings the part back unused. It goes in at its old cost. */
  async giveBack(actor: StaffActor, itemId: string, reason: string) {
    await this.prisma.$transaction(async (tx) => {
      const item = await this.lockedItem(tx, itemId);
      if (item.issued === 0 || !item.partId || !item.warehouse) {
        throw conflict('nothing_to_return', 'This part was not issued');
      }
      this.requireHandover(actor, item.warehouse, item.workOrder.booking.branchId);
      const { invoice } = item.workOrder;
      if (invoice && invoice.creditNotes.length === 0) {
        throw conflict('credit_note_first', 'The customer paid for it. Make a credit note first');
      }
      await moveStock(tx, {
        partId: item.partId,
        warehouseId: item.warehouse.id,
        kind: 'RETURN',
        onHand: item.issued,
        unitCost: item.unitCost ?? undefined,
        staffId: actor.staff.id,
        workOrderId: item.workOrderId,
        reason,
      });
      await tx.workOrderItem.update({
        where: { id: itemId },
        data: { issued: 0, unitCost: null },
      });
    });
  }

  /** Frees a held part, so that another car can have it. */
  async release(actor: StaffActor, itemId: string, reason: string) {
    await this.prisma.$transaction(async (tx) => {
      const item = await this.lockedItem(tx, itemId);
      if (item.reserved === 0 || !item.warehouse) {
        throw conflict('nothing_to_release', 'No piece is held for this item');
      }
      this.requireHandover(actor, item.warehouse, item.workOrder.booking.branchId);
      await releaseItem(tx, item, actor.staff.id, reason);
    });
  }

  // -------------------------------------------------------------- Suppliers

  listSuppliers() {
    return this.prisma.supplier.findMany({ where: { active: true }, orderBy: { name: 'asc' } });
  }

  createSupplier(input: { name: string; phone?: string | null; notes?: string }) {
    return this.prisma.supplier.create({ data: input });
  }

  updateSupplier(
    id: string,
    input: { name?: string; phone?: string | null; notes?: string; active?: boolean },
  ) {
    return this.prisma.supplier.update({ where: { id }, data: input });
  }

  /** A part held in the main warehouse is handed over by the car's branch. */
  private requireHandover(actor: StaffActor, warehouse: Warehouse, branchId: string) {
    requireWarehouse(
      actor.access,
      'stock.move',
      warehouse.kind === 'MAIN' ? { kind: 'BRANCH', branchId } : warehouse,
    );
  }

  private async lockedItem(tx: Db, itemId: string) {
    const found = await tx.workOrderItem.findUnique({ where: { id: itemId } });
    if (!found) throw notFound('Item');
    await lockWorkOrder(tx, found.workOrderId);
    const item = await tx.workOrderItem.findUnique({
      where: { id: itemId },
      include: {
        part: true,
        warehouse: true,
        workOrder: { include: { booking: true, invoice: { include: { creditNotes: true } } } },
      },
    });
    if (!item) throw notFound('Item');
    return item;
  }

  private async warehouse(db: Db, id: string): Promise<Warehouse> {
    const warehouse = await db.warehouse.findFirst({ where: { id, active: true } });
    if (!warehouse) throw notFound('Warehouse');
    return warehouse;
  }

  private async checkParts(db: Db, ids: string[]) {
    if ((await db.part.count({ where: { id: { in: ids } } })) !== ids.length) {
      throw badRequest('unknown_part', 'This part does not exist');
    }
  }

  private async explain<T>(work: Promise<T>): Promise<T> {
    try {
      return await work;
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;
      throw conflict('part_exists', 'Another part has this number or barcode');
    }
  }

  private log(
    tx: Db,
    actor: StaffActor,
    action: string,
    entity: string,
    entityId: string,
    branchId: string | null,
    details: Prisma.InputJsonObject,
  ) {
    return this.audit.log(tx, {
      staffId: actor.staff.id,
      action,
      entity,
      entityId,
      branchId: branchId ?? undefined,
      details,
    });
  }
}

/**
 * EAN-13 with a prefix from 20 to 29, which GS1 leaves for use inside a shop,
 * so it never meets a factory's barcode.
 */
export function ownBarcode(): string {
  const digits = `20${String(randomInt(10 ** 10)).padStart(10, '0')}`;
  let sum = 0;
  for (let i = 0; i < digits.length; i++) sum += Number(digits[i]) * (i % 2 === 0 ? 1 : 3);
  return `${digits}${(10 - (sum % 10)) % 10}`;
}

const viewWarehouse = (w: Warehouse) => ({
  id: w.id,
  kind: w.kind,
  branchId: w.branchId,
  nameAr: w.nameAr,
  nameEn: w.nameEn,
});

const viewPart = (part: Prisma.PartGetPayload<{ include: typeof partInclude }>) => ({
  id: part.id,
  sku: part.sku,
  barcode: part.barcode,
  nameAr: part.nameAr,
  nameEn: part.nameEn,
  salePrice: part.salePrice.toNumber(),
  warrantyDays: part.warrantyDays,
  active: part.active,
  modelIds: part.fitments.map((f) => f.modelId),
});
