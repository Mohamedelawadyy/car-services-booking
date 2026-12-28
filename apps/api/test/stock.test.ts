import { ownBarcode } from '../src/stock/stock.service.js';
import { type Client, startApp, type TestApp } from './support/app.js';

let t: TestApp;
let gm: Client;
let keeper: Client;
let manager: Client;
let accountant: Client;
let main: string;
let north: string;
let south: string;
let supplierId: string;

beforeAll(async () => {
  t = await startApp();
  gm = await t.signIn('gm@example.com');
  const make = async (nameEn: string) => {
    const branch = await gm.post('/branches', { nameAr: nameEn, nameEn, capacity: 2 }).expect(201);
    const store = await t.prisma.warehouse.findFirstOrThrow({ where: { branchId: branch.body.id } });
    return { branch: branch.body.id as string, store: store.id };
  };
  const [a, b] = [await make('North'), await make('South')];
  [north, south] = [a.store, b.store];
  main = (await t.prisma.warehouse.findFirstOrThrow({ where: { kind: 'MAIN' } })).id;
  keeper = await t.addRoleHolder('storekeeper', a.branch);
  manager = await t.addRoleHolder('branch_manager', a.branch);
  accountant = await t.addRoleHolder('accountant', null);
  supplierId = (await keeper.post('/suppliers', { name: 'النور' }).expect(201)).body.id;
});
afterAll(() => t.stop());

let next = 0;
const addPart = async (changes: object = {}) => {
  const n = ++next;
  const response = await gm
    .post('/parts', {
      sku: `P-${n}`,
      nameAr: `قطعة ${n}`,
      nameEn: `Part ${n}`,
      salePrice: 180,
      warrantyDays: 0,
      modelIds: [],
      ...changes,
    })
    .expect(201);
  return response.body as { id: string; sku: string; barcode: string };
};
const receive = (client: Client, warehouseId: string, partId: string, quantity: number, unitCost?: number) =>
  client.post('/stock/purchases', {
    supplierId,
    warehouseId,
    items: [{ partId, quantity, ...(unitCost === undefined ? {} : { unitCost }) }],
  });
const stockOf = async (client: Client, warehouseId: string, sku: string) => {
  const response = await client.get(`/stock?warehouseId=${warehouseId}&search=${sku}`).expect(200);
  return response.body[0] as Record<string, number | boolean>;
};

describe('parts', () => {
  it('get a barcode of their own when the factory gave none', async () => {
    const part = await addPart();
    expect(part.barcode).toMatch(/^20\d{11}$/);
    const found = await keeper.get(`/parts?search=${part.barcode}`).expect(200);
    expect(found.body.map((p: { id: string }) => p.id)).toEqual([part.id]);
    // The last digit makes the weighted sum a multiple of ten.
    const sum = Array.from(ownBarcode(), Number).reduce(
      (total, d, i) => total + d * (i % 2 === 0 ? 1 : 3),
      0,
    );
    expect(sum % 10).toBe(0);
  });

  it('never share a number or a barcode', async () => {
    const part = await addPart({ barcode: '6221234020419' });
    const again = await gm
      .post('/parts', {
        sku: 'OTHER',
        barcode: '6221234020419',
        nameAr: 'تانية',
        nameEn: 'Other',
        salePrice: 1,
        warrantyDays: 0,
        modelIds: [],
      })
      .expect(409);
    expect(again.body.code).toBe('part_exists');
    await keeper.patch(`/parts/${part.id}`, { salePrice: 1 }).expect(403);
  });
});

describe('the wholesale price', () => {
  it('is averaged over deliveries, and hidden from the storekeeper', async () => {
    const part = await addPart();
    await receive(manager, north, part.id, 10, 100).expect(201);
    await receive(manager, north, part.id, 30, 120).expect(201);
    expect(await stockOf(manager, north, part.sku)).toMatchObject({ onHand: 40, averageCost: 115 });

    const seen = await stockOf(keeper, north, part.sku);
    expect(seen).toMatchObject({ onHand: 40, salePrice: 180 });
    expect(seen).not.toHaveProperty('averageCost');
    const moves = await keeper
      .get(`/stock/movements?warehouseId=${north}&partId=${part.id}`)
      .expect(200);
    const purchases = await keeper.get(`/stock/purchases?warehouseId=${north}`).expect(200);
    expect(JSON.stringify([moves.body, purchases.body])).not.toMatch(/cost/i);
    const refused = await receive(keeper, north, part.id, 1, 100).expect(403);
    expect(refused.body.code).toBe('cost_not_allowed');
  });

  it('is filled in later by the accountant', async () => {
    const part = await addPart();
    await receive(manager, north, part.id, 10, 100).expect(201);
    const { id } = (await receive(keeper, north, part.id, 10).expect(201)).body;
    expect(await stockOf(manager, north, part.sku)).toMatchObject({ onHand: 20, averageCost: 100 });

    const missing = await accountant
      .get(`/stock/purchases?warehouseId=${north}&missingCost=true`)
      .expect(200);
    expect(missing.body.map((p: { id: string }) => p.id)).toContain(id);
    const costs = { items: [{ partId: part.id, unitCost: 140 }] };
    await keeper.put(`/stock/purchases/${id}/costs`, costs).expect(403);
    await accountant.put(`/stock/purchases/${id}/costs`, costs).expect(204);
    expect(await stockOf(accountant, north, part.sku)).toMatchObject({ averageCost: 120 });
    await accountant.put(`/stock/purchases/${id}/costs`, costs).expect(409);
  });
});

it('receives one supplier invoice once, even when the button is pressed twice', async () => {
  const part = await addPart();
  const body = {
    supplierId,
    warehouseId: north,
    supplierNumber: 'INV-7718',
    items: [{ partId: part.id, quantity: 5 }],
  };
  const results = await Promise.all([
    keeper.post('/stock/purchases', body),
    keeper.post('/stock/purchases', body),
  ]);
  expect(results.map((r) => r.status).sort((a, b) => a - b)).toEqual([201, 409]);
  expect((await stockOf(keeper, north, part.sku))['onHand']).toBe(5);
});

describe('moving stock', () => {
  const move = (client: Client, from: string, to: string, partId: string, quantity: number) =>
    client.post('/stock/transfers', {
      fromWarehouseId: from,
      toWarehouseId: to,
      items: [{ partId, quantity }],
    });

  it('lets a branch draw from the main warehouse, but not from another branch', async () => {
    const part = await addPart();
    await receive(gm, main, part.id, 10, 50).expect(201);
    await receive(gm, south, part.id, 10, 50).expect(201);
    await move(keeper, main, north, part.id, 4).expect(201);
    expect(await stockOf(manager, north, part.sku)).toMatchObject({ onHand: 4, averageCost: 50 });
    expect((await stockOf(keeper, main, part.sku))['onHand']).toBe(6);

    await move(keeper, south, north, part.id, 1).expect(403);
    await move(keeper, main, south, part.id, 1).expect(403);
    await keeper.get(`/stock?warehouseId=${south}`).expect(403);
    await receive(keeper, main, part.id, 1).expect(403);
    const places = await keeper.get(`/parts/${part.id}/availability`).expect(200);
    expect(places.body.map((p: { available: number }) => p.available).sort()).toEqual([10, 4, 6]);
  });

  it('never moves more than there is, however many try at once', async () => {
    const part = await addPart();
    await receive(gm, main, part.id, 10).expect(201);
    const results = await Promise.all(
      Array.from({ length: 6 }, (_, i) => move(gm, main, i % 2 ? north : south, part.id, 3)),
    );
    expect(results.filter((r) => r.status === 201)).toHaveLength(3);
    const refused = results.filter((r) => r.status !== 201);
    expect(refused.every((r) => r.body.code === 'not_enough_stock')).toBe(true);
    expect((await stockOf(gm, main, part.sku))['onHand']).toBe(1);
  });

  it('does not get stuck when two moves cross', async () => {
    const part = await addPart();
    await receive(gm, main, part.id, 50).expect(201);
    await receive(gm, north, part.id, 50).expect(201);
    const results = await Promise.all(
      Array.from({ length: 10 }, (_, i) =>
        i % 2 ? move(gm, main, north, part.id, 1) : move(gm, north, main, part.id, 1),
      ),
    );
    expect(results.every((r) => r.status === 201)).toBe(true);
  });
});

it('warns when stock comes down to its alert level', async () => {
  const part = await addPart();
  await receive(gm, north, part.id, 5).expect(201);
  const alert = `/stock/warehouses/${north}/parts/${part.id}/alert`;
  await keeper.put(alert, { alertAt: 4 }).expect(403);
  await manager.put(alert, { alertAt: 4 }).expect(204);
  const low = async () => {
    const response = await keeper.get(`/stock?warehouseId=${north}&low=true`).expect(200);
    return response.body.map((p: { sku: string }) => p.sku) as string[];
  };
  expect(await low()).not.toContain(part.sku);
  const adjusted = { warehouseId: north, partId: part.id, counted: 4, reason: 'جرد شهري' };
  await keeper.post('/stock/adjustments', adjusted).expect(403);
  const result = await manager.post('/stock/adjustments', adjusted).expect(201);
  expect(result.body).toEqual({ onHand: 4, difference: -1 });
  expect(await low()).toContain(part.sku);

  const moves = await keeper
    .get(`/stock/movements?warehouseId=${north}&partId=${part.id}`)
    .expect(200);
  expect(moves.body[0]).toMatchObject({
    kind: 'ADJUSTMENT',
    onHandDelta: -1,
    onHandAfter: 4,
    reason: 'جرد شهري',
    staff: 'branch_manager',
  });
});
