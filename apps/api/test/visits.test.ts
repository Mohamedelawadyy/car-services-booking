import { addDays, addMinutes, localDay } from '../src/common/time.js';
import { type Client, startApp, type TestApp } from './support/app.js';

let t: TestApp;
let gm: Client;
let desk: Client;
let manager: Client;
let technician: Client & { id: string };
let keeper: Client;
let branchId: string;
let store: string;
let main: string;
let modelId: string;
let serviceId: string;
let supplierId: string;

beforeAll(async () => {
  t = await startApp();
  gm = await t.signIn('gm@example.com');
  branchId = (
    await gm.post('/branches', { nameAr: 'مدينة نصر', nameEn: 'Nasr City', capacity: 50 }).expect(201)
  ).body.id;
  store = (await t.prisma.warehouse.findFirstOrThrow({ where: { branchId } })).id;
  main = (await t.prisma.warehouse.findFirstOrThrow({ where: { kind: 'MAIN' } })).id;
  desk = await t.addRoleHolder('reception', branchId);
  manager = await t.addRoleHolder('branch_manager', branchId);
  technician = await t.addRoleHolder('technician', branchId);
  keeper = await t.addRoleHolder('storekeeper', branchId);
  modelId = (await t.addModel('Sedan')).id;
  const service = await t.addService('Periodic service', 60, 2500);
  serviceId = service.id;
  await t.prisma.service.update({ where: { id: serviceId }, data: { warrantyDays: 90 } });
  supplierId = (await t.prisma.supplier.create({ data: { name: 'Supplier' } })).id;
});
afterAll(() => t.stop());

let next = 0;

const addPart = async (stock: number, changes: object = {}, warehouseId = store) => {
  const n = ++next;
  const part = await gm
    .post('/parts', {
      sku: `PART-${n}`,
      nameAr: `قطعة ${n}`,
      nameEn: `Part ${n}`,
      salePrice: 1000,
      warrantyDays: 180,
      modelIds: [],
      ...changes,
    })
    .expect(201);
  if (stock > 0) {
    await gm
      .post('/stock/purchases', {
        supplierId,
        warehouseId,
        items: [{ partId: part.body.id, quantity: stock, unitCost: 600 }],
      })
      .expect(201);
  }
  return part.body as { id: string; sku: string; barcode: string };
};
const stockOf = async (partId: string, warehouseId = store) =>
  t.prisma.partStock.findUniqueOrThrow({
    where: { partId_warehouseId: { partId, warehouseId } },
  });

/** A customer whose checked car has a booking right now. */
async function booked(owner?: Awaited<ReturnType<TestApp['addCustomer']>>, car?: string) {
  const n = String(++next).padStart(8, '0');
  const customer = owner ?? (await t.addCustomer(`+2012${n}`));
  let vehicleId = car;
  if (!vehicleId) {
    const added = await customer
      .post('/me/vehicles', {
        modelId,
        year: 2022,
        plate: `ABC ${n}`,
        chassisNumber: `CAR${n}`,
        engineNumber: `ENG${n}`,
        odometer: 30_000,
      })
      .expect(201);
    vehicleId = added.body.id as string;
    await desk
      .post(`/vehicles/${vehicleId}/verify`, { chassisNumber: `CAR${n}`, engineNumber: `ENG${n}` })
      .expect(200);
  }
  const startsAt = new Date();
  const booking = await t.prisma.booking.create({
    data: {
      customerId: customer.id,
      vehicleId,
      branchId,
      startsAt,
      endsAt: addMinutes(startsAt, 60),
      expectedTotal: 2500,
      services: { create: { serviceId, price: 2500, durationMinutes: 60 } },
    },
  });
  return { customer, vehicleId, bookingId: booking.id };
}

/** The same, with the car inside and a technician on it. */
async function visit(...args: Parameters<typeof booked>) {
  const booking = await booked(...args);
  const arrived = await desk
    .post(`/bookings/${booking.bookingId}/arrive`, { odometer: 38_600 })
    .expect(201);
  const order = `/work-orders/${arrived.body.workOrderId}`;
  await desk.put(`${order}/technician`, { technicianId: technician.id }).expect(200);
  await technician.post(`${order}/start`).expect(200);
  return {
    ...booking,
    order,
    addPart: async (partId: string, quantity = 1) => {
      const response = await technician
        .post(`${order}/items`, { kind: 'PART', partId, quantity, reason: 'التيل 2 مم' })
        .expect(201);
      return response.body.items.find((i: { partId: string }) => i.partId === partId).id as string;
    },
    answer: (itemId: string, approve: boolean) =>
      booking.customer.post(`/me/bookings/${booking.bookingId}/decisions`, {
        decisions: [{ itemId, approve }],
      }),
    /** Finishes the work and brings out the invoice. */
    invoice: async (body: object = {}, client: Client = desk) => {
      await technician.post(`${order}/ready`).expect(200);
      return (await client.post(`${order}/invoice`, body).expect(201)).body;
    },
  };
}

describe('a whole visit', () => {
  it('goes from arrival to a paid invoice with a warranty', async () => {
    const part = await addPart(5);
    const v = await visit();

    const itemId = await v.addPart(part.id, 2);
    const asked = await v.customer.get(`/me/bookings/${v.bookingId}`).expect(200);
    expect(asked.body).toMatchObject({
      status: 'AWAITING_APPROVAL',
      visit: { total: 2500, odometer: 38_600 },
    });
    expect(asked.body.visit.items).toContainEqual(
      expect.objectContaining({ id: itemId, approval: 'PENDING', total: 2000, reason: 'التيل 2 مم' }),
    );
    expect(JSON.stringify(asked.body)).not.toMatch(/cost/i);
    expect(await stockOf(part.id)).toMatchObject({ onHand: 5, reserved: 0 });

    const agreed = await v.answer(itemId, true).expect(200);
    expect(agreed.body).toMatchObject({ status: 'IN_SERVICE', visit: { total: 4500 } });
    expect(await stockOf(part.id)).toMatchObject({ onHand: 5, reserved: 2 });

    const early = await technician.post(`${v.order}/ready`).expect(409);
    expect(early.body.code).toBe('parts_not_issued');
    const requests = await keeper.get(`/stock/requests?warehouseId=${store}`).expect(200);
    expect(requests.body).toContainEqual(expect.objectContaining({ itemId, quantity: 2, inStock: true }));
    await technician.post(`/stock/requests/${itemId}/issue`, {}).expect(403);
    const wrong = await keeper
      .post(`/stock/requests/${itemId}/issue`, { barcode: '2012345678901' })
      .expect(409);
    expect(wrong.body.code).toBe('wrong_part');
    await keeper.post(`/stock/requests/${itemId}/issue`, { barcode: part.barcode }).expect(204);
    await keeper.post(`/stock/requests/${itemId}/issue`, {}).expect(409);
    expect(await stockOf(part.id)).toMatchObject({ onHand: 3, reserved: 0 });

    const invoice = await v.invoice();
    expect(invoice).toMatchObject({ subtotal: 4500, total: 4500, balance: 4500, vat: null });
    expect(invoice.number).toMatch(/^\d{4}-\d{4,}$/);
    const unpaid = await desk.post(`${v.order}/deliver`).expect(409);
    expect(unpaid.body.code).toBe('not_paid');

    const pay = (amount: number, method = 'CARD') =>
      desk.post(`/invoices/${invoice.id}/payments`, { method, amount });
    await pay(5000).expect(409);
    await pay(1500, 'CASH').expect(200);
    const both = await Promise.all([pay(3000), pay(3000)]);
    expect(both.map((r) => r.status).sort((a, b) => a - b)).toEqual([200, 409]);
    await desk.post(`${v.order}/deliver`).expect(200);

    const mine = await v.customer.get(`/me/invoices/${invoice.id}`).expect(200);
    expect(mine.body).toMatchObject({ paid: 4500, balance: 0, vehicle: { odometer: 38_600 } });
    expect(JSON.stringify(mine.body)).not.toMatch(/cost/i);
    const today = localDay(new Date());
    const ends = mine.body.items.map((i: { warrantyEndsOn: string }) => i.warrantyEndsOn);
    expect(new Set(ends)).toEqual(new Set([addDays(today, 90), addDays(today, 180)]));

    const late = await technician
      .post(`${v.order}/items`, { kind: 'PART', partId: part.id })
      .expect(409);
    expect(late.body.code).toBe('visit_closed');
  });

  it('starts only on the day, with checked numbers and a rising odometer', async () => {
    const { bookingId, vehicleId } = await booked();
    const arrive = (odometer: number) => desk.post(`/bookings/${bookingId}/arrive`, { odometer });
    expect((await arrive(10).expect(400)).body.code).toBe('odometer_too_low');

    await t.prisma.vehicle.update({ where: { id: vehicleId }, data: { identityVerifiedAt: null } });
    expect((await arrive(40_000).expect(409)).body.code).toBe('verify_car_first');
    await t.prisma.vehicle.update({
      where: { id: vehicleId },
      data: { identityVerifiedAt: new Date() },
    });
    await t.prisma.booking.update({
      where: { id: bookingId },
      data: { startsAt: addMinutes(new Date(), 2 * 1440), endsAt: addMinutes(new Date(), 3 * 1440) },
    });
    expect((await arrive(40_000).expect(409)).body.code).toBe('wrong_day');
    await t.prisma.booking.update({ where: { id: bookingId }, data: { startsAt: new Date() } });
    const twice = await Promise.all([arrive(40_000), arrive(40_000)]);
    expect(twice.map((r) => r.status).sort((a, b) => a - b)).toEqual([201, 409]);
  });
});

describe('extra work', () => {
  it('is not done, held or charged when the customer refuses', async () => {
    const part = await addPart(5);
    const v = await visit();
    const itemId = await v.addPart(part.id);
    const waiting = await technician.post(`${v.order}/ready`).expect(409);
    expect(waiting.body.code).toBe('waiting_for_customer');
    await v.answer(itemId, false).expect(200);
    const changed = await v.answer(itemId, true).expect(409);
    expect(changed.body.code).toBe('already_answered');
    expect(await stockOf(part.id)).toMatchObject({ onHand: 5, reserved: 0 });
    expect(await v.invoice()).toMatchObject({ total: 2500 });
  });

  it('is answered only by the owner of the booking', async () => {
    const part = await addPart(1);
    const v = await visit();
    const other = await t.addCustomer(`+2013${String(++next).padStart(8, '0')}`);
    const itemId = await v.addPart(part.id);
    const decisions = [{ itemId, approve: true }];
    await other.post(`/me/bookings/${v.bookingId}/decisions`, { decisions }).expect(404);
    await technician.post(`${v.order}/decisions`, { decisions }).expect(403);
    await desk.post(`${v.order}/decisions`, { decisions }).expect(200);
    const entry = await t.prisma.auditLog.findFirst({
      where: { action: 'work_order.answer_recorded', entityId: v.order.split('/')[2] },
    });
    expect(entry?.staffId).toBeTruthy();
  });

  it('gives the last piece to one of two cars, and the other waits for stock', async () => {
    const part = await addPart(1);
    const cars = await Promise.all([visit(), visit()]);
    const items = await Promise.all(cars.map((v) => v.addPart(part.id)));
    const answers = await Promise.all(cars.map((v, i) => v.answer(items[i]!, true)));
    expect(answers.map((r) => r.status)).toEqual([200, 200]);
    expect(await stockOf(part.id)).toMatchObject({ onHand: 1, reserved: 1 });

    const requests = await keeper.get(`/stock/requests?warehouseId=${store}`).expect(200);
    const mine = requests.body.filter((r: { partId: string }) => r.partId === part.id);
    expect(mine.map((r: { inStock: boolean }) => r.inStock).sort()).toEqual([false, true]);

    const waiting = mine.find((r: { inStock: boolean }) => !r.inStock).itemId;
    const reserve = () => keeper.post(`/stock/requests/${waiting}/reserve`, { warehouseId: store });
    expect((await reserve().expect(409)).body.code).toBe('not_enough_stock');
    await keeper
      .post('/stock/purchases', {
        supplierId,
        warehouseId: store,
        items: [{ partId: part.id, quantity: 1 }],
      })
      .expect(201);
    await reserve().expect(204);
    await keeper.post(`/stock/requests/${waiting}/issue`, {}).expect(204);
  });

  it('comes from the main warehouse when the branch has none', async () => {
    const part = await addPart(3, {}, main);
    const v = await visit();
    const itemId = await v.addPart(part.id);
    await v.answer(itemId, true).expect(200);
    expect(await stockOf(part.id, main)).toMatchObject({ onHand: 3, reserved: 1 });
    await keeper.post(`/stock/requests/${itemId}/issue`, {}).expect(204);
    expect(await stockOf(part.id, main)).toMatchObject({ onHand: 2, reserved: 0 });
  });

  it('can be taken off, and an issued part comes back at its cost', async () => {
    const part = await addPart(4);
    const v = await visit();
    const itemId = await v.addPart(part.id);
    await v.answer(itemId, true).expect(200);
    await keeper.post(`/stock/requests/${itemId}/issue`, {}).expect(204);
    // A dearer delivery meanwhile must not change what the old piece cost.
    await gm
      .post('/stock/purchases', {
        supplierId,
        warehouseId: store,
        items: [{ partId: part.id, quantity: 3, unitCost: 800 }],
      })
      .expect(201);
    await technician.delete(`${v.order}/items/${itemId}`).expect(403);
    const issued = await desk.delete(`${v.order}/items/${itemId}`).expect(409);
    expect(issued.body.code).toBe('part_issued');
    await keeper.post(`/stock/requests/${itemId}/return`, { reason: 'مش محتاجها' }).expect(204);
    const stock = await stockOf(part.id);
    expect(stock).toMatchObject({ onHand: 7, reserved: 0 });
    expect(stock.averageCost.toNumber()).toBe(685.71);
    const left = await desk.delete(`${v.order}/items/${itemId}`).expect(200);
    expect(left.body.items).toHaveLength(1);
  });

  it('refuses a part made for another model', async () => {
    const other = await t.addModel('Truck');
    const part = await addPart(1, { modelIds: [other.id] });
    const v = await visit();
    const response = await technician
      .post(`${v.order}/items`, { kind: 'PART', partId: part.id })
      .expect(400);
    expect(response.body.code).toBe('part_does_not_fit');
  });

  it('is free while its warranty lasts', async () => {
    const part = await addPart(5);
    const first = await visit();
    const itemId = await first.addPart(part.id);
    await first.answer(itemId, true).expect(200);
    await keeper.post(`/stock/requests/${itemId}/issue`, {}).expect(204);
    const invoice = await first.invoice();
    await desk
      .post(`/invoices/${invoice.id}/payments`, { method: 'CASH', amount: 3500 })
      .expect(200);
    await desk.post(`${first.order}/deliver`).expect(200);

    const history = await desk.get(`/vehicles/${first.vehicleId}/history`).expect(200);
    const warranty = history.body.warranties.find((w: { kind: string }) => w.kind === 'PART');
    expect(warranty.valid).toBe(true);

    const second = await visit(first.customer, first.vehicleId);
    const claim = { kind: 'PART', partId: part.id, warrantyId: warranty.id };
    const added = await technician.post(`${second.order}/items`, claim).expect(201);
    expect(added.body.items.at(-1)).toMatchObject({ unitPrice: 0 });

    await t.prisma.warranty.update({
      where: { id: warranty.id },
      data: { endsOn: new Date('2020-01-01') },
    });
    const expired = await technician.post(`${second.order}/items`, claim).expect(400);
    expect(expired.body.code).toBe('not_under_warranty');
  });
});

describe('a technician', () => {
  it('sees only their own cars, without the customer or the costs', async () => {
    const [mine, other] = [await visit(), await visit()];
    const helper = await t.addRoleHolder('technician', branchId);
    await desk.put(`${other.order}/technician`, { technicianId: helper.id }).expect(200);
    await technician.get(other.order).expect(403);
    await technician.post(`${other.order}/ready`).expect(403);
    const list = await helper.get(`/work-orders?branchId=${branchId}`).expect(200);
    expect(list.body).toHaveLength(1);
    const own = await technician.get(mine.order).expect(200);
    expect(own.body.customer).toBeNull();
    expect(JSON.stringify(own.body)).not.toMatch(/cost/i);
    const all = await desk.get(`/work-orders?branchId=${branchId}`).expect(200);
    expect(all.body.length).toBeGreaterThan(1);
    await desk.put(`${mine.order}/technician`, { technicianId: keeperId() }).expect(400);
  });
  const keeperId = () => (keeper as Client & { id: string }).id;
});

describe('invoices', () => {
  it('show the VAT inside the price when the center is registered', async () => {
    await gm.patch('/settings/business', { vatRegistered: true, taxNumber: '123-456' }).expect(200);
    const v = await visit();
    const invoice = await v.invoice();
    await gm.patch('/settings/business', { vatRegistered: false }).expect(200);
    expect(invoice).toMatchObject({
      total: 2500,
      vat: { rate: 14, beforeVat: 2192.98, amount: 307.02 },
      business: { taxNumber: '123-456' },
    });
  });

  it('take a discount only from someone who may give one', async () => {
    const v = await visit();
    await technician.post(`${v.order}/ready`).expect(200);
    await desk.post(`${v.order}/invoice`, { discount: 100 }).expect(403);
    await manager.post(`${v.order}/invoice`, { discount: 9000 }).expect(400);
    const made = await manager.post(`${v.order}/invoice`, { discount: 100 }).expect(201);
    expect(made.body).toMatchObject({ subtotal: 2500, discount: 100, total: 2400 });
    const twice = await manager.post(`${v.order}/invoice`, {}).expect(409);
    expect(twice.body.code).toBe('invoiced');
  });

  it('are numbered one after the other, even at the same moment', async () => {
    const cars = await Promise.all([visit(), visit(), visit(), visit()]);
    const made = await Promise.all(cars.map((v) => v.invoice()));
    const numbers = made.map((i) => Number(i.number.slice(5))).sort((a, b) => a - b);
    expect(numbers).toEqual([0, 1, 2, 3].map((n) => numbers[0]! + n));
  });

  it('are corrected by a credit note and a refund, never edited', async () => {
    const part = await addPart(2);
    const v = await visit();
    const itemId = await v.addPart(part.id);
    await v.answer(itemId, true).expect(200);
    await keeper.post(`/stock/requests/${itemId}/issue`, {}).expect(204);
    const { id } = await v.invoice();
    const post = (client: Client, action: string, body: object) =>
      client.post(`/invoices/${id}/${action}`, body);
    await post(desk, 'payments', { method: 'CASH', amount: 3500 }).expect(200);
    const blocked = await keeper
      .post(`/stock/requests/${itemId}/return`, { reason: 'مرتجع' })
      .expect(409);
    expect(blocked.body.code).toBe('credit_note_first');

    const note = { amount: 1000, reason: 'القطعة رجعت' };
    await post(desk, 'credit-notes', note).expect(403);
    const credited = await post(manager, 'credit-notes', note).expect(200);
    expect(credited.body).toMatchObject({ total: 3500, credited: 1000, balance: -1000 });
    expect(credited.body.creditNotes[0].number).toMatch(/^CN-\d{4}-\d+$/);
    await post(manager, 'credit-notes', { ...note, amount: 2501 }).expect(409);
    await post(manager, 'refunds', { method: 'CASH', amount: 9999, reason: 'خطأ' }).expect(409);
    const settled = await post(manager, 'refunds', { method: 'CASH', amount: 1000, reason: 'رد فرق' });
    expect(settled.body).toMatchObject({ paid: 2500, balance: 0 });
    await keeper.post(`/stock/requests/${itemId}/return`, { reason: 'مرتجع' }).expect(204);

    await expect(t.prisma.invoice.update({ where: { id }, data: { total: 1 } })).rejects.toThrow();
    await expect(t.prisma.payment.deleteMany({ where: { invoiceId: id } })).rejects.toThrow();
  });

  it('are private to the customer and to the branch', async () => {
    const v = await visit();
    const { id } = await v.invoice();
    const stranger = await t.addCustomer(`+2014${String(++next).padStart(8, '0')}`);
    await stranger.get(`/me/invoices/${id}`).expect(404);
    const elsewhere = await t.addBranch('Elsewhere');
    const other = await t.addRoleHolder('reception', elsewhere.id);
    await other.get(`/invoices/${id}`).expect(403);
    await other.get(`/invoices?branchId=${branchId}`).expect(403);
    expect((await other.get('/invoices').expect(200)).body).toEqual([]);
    await technician.get(`/invoices/${id}`).expect(403);
    const listed = await desk.get(`/invoices?customerId=${v.customer.id}`).expect(200);
    expect(listed.body).toHaveLength(1);
  });
});

describe('the history of a car', () => {
  it('follows it to a new owner without prices, invoices or names', async () => {
    const v = await visit();
    const { id } = await v.invoice();
    await desk.post(`/invoices/${id}/payments`, { method: 'CASH', amount: 2500 }).expect(200);
    const inside = await manager
      .post(`/vehicles/${v.vehicleId}/transfer`, { customerId: v.customer.id })
      .expect(400);
    expect(inside.body.code).toBe('same_owner');
    await desk.post(`${v.order}/deliver`).expect(200);

    const buyer = await t.addCustomer(`+2015${String(++next).padStart(8, '0')}`);
    const path = `/me/vehicles/${v.vehicleId}/history`;
    await buyer.get(path).expect(404);
    const before = await v.customer.get(path).expect(200);
    expect(before.body.visits[0].invoice).toMatchObject({ id, total: 2500 });

    await manager.post(`/vehicles/${v.vehicleId}/transfer`, { customerId: buyer.id }).expect(200);
    await v.customer.get(path).expect(404);
    const after = await buyer.get(path).expect(200);
    expect(after.body.visits).toHaveLength(1);
    expect(after.body.visits[0]).toMatchObject({
      odometer: 38_600,
      items: [{ kind: 'SERVICE', nameEn: 'Periodic service' }],
      invoice: null,
      bookingId: null,
    });
    expect(after.body.warranties).toHaveLength(1);
    expect(JSON.stringify(after.body)).not.toMatch(/2500|Customer|\+20/);
    // The seller keeps the invoice they paid.
    await v.customer.get(`/me/invoices/${id}`).expect(200);
  });

  it('keeps each visit with the engine that came in', async () => {
    const v = await visit();
    const before = (await desk.get(v.order).expect(200)).body.engineNumber;
    await desk.post(`${v.order}/engine`, { engineNumber: 'NEW-1' }).expect(403);
    const changed = await manager.post(`${v.order}/engine`, { engineNumber: `NEW${next}` }).expect(200);
    expect(changed.body.engineNumber).toBe(before);
    expect(changed.body.vehicle.engineNumber).toBe(`NEW${next}`);
    const car = await desk.get(`/vehicles/${v.vehicleId}`).expect(200);
    expect(car.body.engines).toHaveLength(2);
    expect(car.body.engines[0]).toMatchObject({ fittedOdometer: 38_600, fittedElsewhere: false });
  });

  it('waits until the car leaves before the account can go', async () => {
    const v = await visit();
    const refused = await v.customer.delete('/me').expect(409);
    expect(refused.body.code).toBe('car_in_service');
  });
});
