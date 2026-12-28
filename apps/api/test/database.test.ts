import { startApp, type TestApp } from './support/app.js';

/** Rules that the database keeps by itself, whatever the code does. */
let t: TestApp;
let customerId: string;
let modelId: string;

beforeAll(async () => {
  t = await startApp();
  customerId = (await t.prisma.customer.create({ data: { name: 'Owner' } })).id;
  modelId = (
    await t.prisma.carModel.create({ data: { make: 'Demo', name: 'Sedan', yearFrom: 2020 } })
  ).id;
});
afterAll(() => t.stop());

const addCar = (chassisNumber: string) =>
  t.prisma.vehicle.create({
    data: { chassisNumber, plate: chassisNumber, modelId, year: 2021 },
  });

it('gives a car one owner at a time and keeps the earlier ones', async () => {
  const { id: vehicleId } = await addCar('CHASSIS-1');
  await t.prisma.vehicleOwner.create({ data: { vehicleId, customerId } });
  const buyer = await t.prisma.customer.create({ data: { name: 'Buyer' } });
  const sell = () =>
    t.prisma.vehicleOwner.create({ data: { vehicleId, customerId: buyer.id } });
  await expect(sell()).rejects.toThrow();
  await t.prisma.vehicleOwner.updateMany({ where: { vehicleId }, data: { to: new Date() } });
  await sell();
  expect(await t.prisma.vehicleOwner.count({ where: { vehicleId } })).toBe(2);
});

it('gives a car one engine at a time, and an engine one car', async () => {
  const [first, second] = await Promise.all([addCar('CHASSIS-2'), addCar('CHASSIS-3')]);
  const engine = await t.prisma.engine.create({ data: { number: 'ENGINE-1' } });
  const spare = await t.prisma.engine.create({ data: { number: 'ENGINE-2' } });
  const fit = (vehicleId: string, engineId: string) =>
    t.prisma.vehicleEngine.create({
      data: { vehicleId, engineId, fittedAt: new Date(), fittedOdometer: 0 },
    });
  await fit(first.id, engine.id);
  await expect(fit(second.id, engine.id)).rejects.toThrow();
  await expect(fit(first.id, spare.id)).rejects.toThrow();
  await t.prisma.vehicleEngine.updateMany({
    where: { vehicleId: first.id },
    data: { removedAt: new Date(), removedOdometer: 96_400 },
  });
  await fit(first.id, spare.id);
  expect(await t.prisma.vehicleEngine.count({ where: { vehicleId: first.id } })).toBe(2);
});

it('never lets stock go below zero or below what is reserved', async () => {
  const warehouse = await t.prisma.warehouse.create({
    data: { nameAr: 'الرئيسي', nameEn: 'Main', kind: 'MAIN' },
  });
  const part = await t.prisma.part.create({
    data: { sku: 'P-1', nameAr: 'فلتر', nameEn: 'Filter', salePrice: 100 },
  });
  const where = { partId_warehouseId: { partId: part.id, warehouseId: warehouse.id } };
  await t.prisma.partStock.create({
    data: { partId: part.id, warehouseId: warehouse.id, onHand: 3, reserved: 2 },
  });
  const issue = (count: number) =>
    t.prisma.partStock.update({ where, data: { onHand: { decrement: count } } });
  await issue(1);
  await expect(issue(1)).rejects.toThrow();
  await expect(issue(5)).rejects.toThrow();
});

it('does not turn a branch role into one for every branch when the branch goes', async () => {
  const branch = await t.addBranch('Closing');
  const role = await t.addRole('Helper', ['bookings.view']);
  await t.addStaff('helper@example.com', [{ roleId: role.id, branchId: branch.id }]);
  await expect(t.prisma.branch.delete({ where: { id: branch.id } })).rejects.toThrow();
});
