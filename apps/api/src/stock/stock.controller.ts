import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { z } from 'zod';
import { CurrentStaff, type StaffActor, StaffOnly } from '../access/auth.js';
import { latinDigits, nameSchema } from '../common/contacts.js';
import { StockService } from './stock.service.js';

const id = { schema: z.uuid() };
const money = z.number().min(0).max(10_000_000).multipleOf(0.01);
const quantity = z.number().int().min(1).max(100_000);
const reason = z.string().trim().min(3).max(300);
const flag = z
  .enum(['true', 'false'])
  .default('false')
  .transform((v) => v === 'true');
const onePerPart = (list: { partId: string }[]) =>
  new Set(list.map((i) => i.partId)).size === list.length;

const barcode = z
  .string()
  .transform((v) => latinDigits(v).trim())
  .pipe(z.string().regex(/^[\x21-\x7e]{4,48}$/));
const partSchema = z.strictObject({
  sku: z.string().trim().min(1).max(60),
  barcode: barcode.optional(),
  nameAr: nameSchema,
  nameEn: nameSchema,
  salePrice: money,
  warrantyDays: z.number().int().min(0).max(3650),
  modelIds: z
    .array(z.uuid())
    .max(500)
    .transform((list) => [...new Set(list)]),
});
const partUpdateSchema = partSchema.partial().extend({ active: z.boolean().optional() });
const purchaseSchema = z.strictObject({
  supplierId: z.uuid(),
  warehouseId: z.uuid(),
  supplierNumber: z.string().trim().max(60).default(''),
  items: z
    .array(z.strictObject({ partId: z.uuid(), quantity, unitCost: money.optional() }))
    .min(1)
    .max(300)
    .refine(onePerPart, 'repeated_part'),
});
const costsSchema = z.strictObject({
  items: z
    .array(z.strictObject({ partId: z.uuid(), unitCost: money }))
    .min(1)
    .refine(onePerPart, 'repeated_part'),
});
const transferSchema = z.strictObject({
  fromWarehouseId: z.uuid(),
  toWarehouseId: z.uuid(),
  items: z
    .array(z.strictObject({ partId: z.uuid(), quantity }))
    .min(1)
    .max(300)
    .refine(onePerPart, 'repeated_part'),
});
const adjustSchema = z.strictObject({
  warehouseId: z.uuid(),
  partId: z.uuid(),
  counted: z.number().int().min(0).max(1_000_000),
  reason,
});
const alertSchema = z.strictObject({ alertAt: z.number().int().min(0).max(100_000) });
const supplierSchema = z.strictObject({
  name: nameSchema,
  phone: z.string().trim().max(30).nullish(),
  notes: z.string().trim().max(500).optional(),
});
const supplierUpdateSchema = supplierSchema.partial().extend({ active: z.boolean().optional() });

const search = z.string().trim().max(100).transform(latinDigits);
const stockQuery = {
  schema: z.object({ warehouseId: z.uuid(), search: search.default(''), low: flag }),
};
const purchaseQuery = { schema: z.object({ warehouseId: z.uuid(), missingCost: flag }) };
const movementQuery = { schema: z.object({ warehouseId: z.uuid(), partId: z.uuid() }) };

@Controller('parts')
export class PartsController {
  constructor(private readonly stock: StockService) {}

  /** By barcode, number or name. */
  @Get()
  @StaffOnly('stock.view')
  search(@Query('search', { schema: search.pipe(z.string().min(2)) }) text: string) {
    return this.stock.searchParts(text);
  }

  @Get(':id/availability')
  @StaffOnly('stock.view')
  availability(@Param('id', id) partId: string) {
    return this.stock.availability(partId);
  }

  @Post()
  @StaffOnly('catalog.manage')
  create(
    @CurrentStaff() actor: StaffActor,
    @Body({ schema: partSchema }) body: z.output<typeof partSchema>,
  ) {
    return this.stock.createPart(actor, body);
  }

  @Patch(':id')
  @StaffOnly('catalog.manage')
  update(
    @CurrentStaff() actor: StaffActor,
    @Param('id', id) partId: string,
    @Body({ schema: partUpdateSchema }) body: z.output<typeof partUpdateSchema>,
  ) {
    return this.stock.updatePart(actor, partId, body);
  }
}

@Controller('suppliers')
@StaffOnly('stock.move')
export class SuppliersController {
  constructor(private readonly stock: StockService) {}

  @Get()
  list() {
    return this.stock.listSuppliers();
  }

  @Post()
  create(@Body({ schema: supplierSchema }) body: z.output<typeof supplierSchema>) {
    return this.stock.createSupplier(body);
  }

  @Patch(':id')
  update(
    @Param('id', id) supplierId: string,
    @Body({ schema: supplierUpdateSchema }) body: z.output<typeof supplierUpdateSchema>,
  ) {
    return this.stock.updateSupplier(supplierId, body);
  }
}

@Controller('stock')
export class StockController {
  constructor(private readonly stock: StockService) {}

  @Get('warehouses')
  @StaffOnly('stock.view')
  warehouses(@CurrentStaff() actor: StaffActor) {
    return this.stock.listWarehouses(actor);
  }

  @Get()
  @StaffOnly('stock.view')
  list(
    @CurrentStaff() actor: StaffActor,
    @Query(stockQuery) query: z.output<typeof stockQuery.schema>,
  ) {
    return this.stock.list(actor, query.warehouseId, query.search, query.low);
  }

  @Get('movements')
  @StaffOnly('stock.view')
  movements(
    @CurrentStaff() actor: StaffActor,
    @Query(movementQuery) query: z.output<typeof movementQuery.schema>,
  ) {
    return this.stock.movements(actor, query.warehouseId, query.partId);
  }

  @Put('warehouses/:warehouseId/parts/:partId/alert')
  @HttpCode(204)
  @StaffOnly('stock.adjust')
  setAlert(
    @CurrentStaff() actor: StaffActor,
    @Param('warehouseId', id) warehouseId: string,
    @Param('partId', id) partId: string,
    @Body({ schema: alertSchema }) body: z.output<typeof alertSchema>,
  ) {
    return this.stock.setAlert(actor, warehouseId, partId, body.alertAt);
  }

  @Get('purchases')
  @StaffOnly('stock.view')
  purchases(
    @CurrentStaff() actor: StaffActor,
    @Query(purchaseQuery) query: z.output<typeof purchaseQuery.schema>,
  ) {
    return this.stock.listPurchases(actor, query.warehouseId, query.missingCost);
  }

  @Post('purchases')
  @StaffOnly('stock.move')
  receive(
    @CurrentStaff() actor: StaffActor,
    @Body({ schema: purchaseSchema }) body: z.output<typeof purchaseSchema>,
  ) {
    return this.stock.receive(actor, body);
  }

  @Put('purchases/:id/costs')
  @HttpCode(204)
  @StaffOnly('stock.view_cost')
  setCosts(
    @CurrentStaff() actor: StaffActor,
    @Param('id', id) purchaseId: string,
    @Body({ schema: costsSchema }) body: z.output<typeof costsSchema>,
  ) {
    return this.stock.setCosts(actor, purchaseId, body.items);
  }

  @Post('transfers')
  @StaffOnly('stock.move')
  transfer(
    @CurrentStaff() actor: StaffActor,
    @Body({ schema: transferSchema }) body: z.output<typeof transferSchema>,
  ) {
    return this.stock.transfer(actor, body.fromWarehouseId, body.toWarehouseId, body.items);
  }

  @Post('adjustments')
  @StaffOnly('stock.adjust')
  adjust(
    @CurrentStaff() actor: StaffActor,
    @Body({ schema: adjustSchema }) body: z.output<typeof adjustSchema>,
  ) {
    return this.stock.adjust(actor, body);
  }

  @Get('requests')
  @StaffOnly('stock.view')
  requests(@CurrentStaff() actor: StaffActor, @Query('warehouseId', id) warehouseId: string) {
    return this.stock.requests(actor, warehouseId);
  }

  @Post('requests/:itemId/reserve')
  @HttpCode(204)
  @StaffOnly('stock.move')
  reserve(
    @CurrentStaff() actor: StaffActor,
    @Param('itemId', id) itemId: string,
    @Body('warehouseId', id) warehouseId: string,
  ) {
    return this.stock.reserve(actor, itemId, warehouseId);
  }

  @Post('requests/:itemId/release')
  @HttpCode(204)
  @StaffOnly('stock.move')
  release(
    @CurrentStaff() actor: StaffActor,
    @Param('itemId', id) itemId: string,
    @Body('reason', { schema: reason }) why: string,
  ) {
    return this.stock.release(actor, itemId, why);
  }

  @Post('requests/:itemId/issue')
  @HttpCode(204)
  @StaffOnly('stock.move')
  issue(
    @CurrentStaff() actor: StaffActor,
    @Param('itemId', id) itemId: string,
    @Body('barcode', { schema: barcode.optional() }) scanned?: string,
  ) {
    return this.stock.issue(actor, itemId, scanned);
  }

  @Post('requests/:itemId/return')
  @HttpCode(204)
  @StaffOnly('stock.move')
  giveBack(
    @CurrentStaff() actor: StaffActor,
    @Param('itemId', id) itemId: string,
    @Body('reason', { schema: reason }) why: string,
  ) {
    return this.stock.giveBack(actor, itemId, why);
  }
}
