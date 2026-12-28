import { type Client, startApp, type TestApp } from './support/app.js';

let t: TestApp;
let modelId: string;
/** Works at the front desk of one branch. */
let desk: Client;
/** May change what identifies a car. */
let manager: Client;

beforeAll(async () => {
  t = await startApp();
  modelId = (await t.addModel('Sedan')).id;
  const branch = await t.addBranch('North');
  for (const key of ['reception', 'branch_manager']) {
    const { id: roleId } = await t.prisma.role.findUniqueOrThrow({ where: { key } });
    await t.addStaff(`${key}@example.com`, [{ roleId, branchId: branch.id }]);
  }
  desk = await t.signIn('reception@example.com');
  manager = await t.signIn('branch_manager@example.com');
});
afterAll(() => t.stop());

let next = 0;
const phone = () => `+2010${String(++next).padStart(8, '0')}`;
const car = (changes: object = {}) => {
  const n = String(++next).padStart(5, '0');
  return {
    modelId,
    year: 2022,
    plate: `س ط ر ${n}`,
    chassisNumber: `CHASSIS${n}`,
    engineNumber: `G4LC-${n}`,
    odometer: 38_600,
    ...changes,
  };
};
const verify = (id: string, { chassisNumber, engineNumber }: ReturnType<typeof car>) =>
  desk.post(`/vehicles/${id}/verify`, { chassisNumber, engineNumber });

describe('a customer adds a car', () => {
  it('by chassis and engine number', async () => {
    const owner = await t.addCustomer(phone());
    const details = car({ chassisNumber: 'kmh dh41e-08u 000001', engineNumber: 'g4lc 118204' });
    const added = await owner.post('/me/vehicles', details).expect(201);
    expect(added.body).toMatchObject({
      chassisNumber: 'KMHDH41E08U000001',
      engineNumber: 'G4LC118204',
      verified: false,
      model: { make: 'Demo', name: 'Sedan' },
    });
    const list = await owner.get('/me/vehicles').expect(200);
    expect(list.body).toMatchObject([added.body]);
    const again = await owner.post('/me/vehicles', details).expect(409);
    expect(again.body.code).toBe('car_already_added');
  });

  it('refuses a chassis or an engine that belongs to another car', async () => {
    const [first, second] = [await t.addCustomer(phone()), await t.addCustomer(phone())];
    const details = car();
    await first.post('/me/vehicles', details).expect(201);
    const chassis = await second.post('/me/vehicles', details).expect(409);
    expect(chassis.body.code).toBe('car_registered');
    const engine = await second
      .post('/me/vehicles', car({ engineNumber: details.engineNumber }))
      .expect(409);
    expect(engine.body.code).toBe('engine_in_use');
    expect((await second.get('/me/vehicles')).body).toEqual([]);
  });

  it('gives one of two people who add the same car at the same moment a clear answer', async () => {
    const [first, second] = [await t.addCustomer(phone()), await t.addCustomer(phone())];
    const details = car();
    const results = await Promise.all([
      first.post('/me/vehicles', details),
      second.post('/me/vehicles', { ...details, engineNumber: 'OTHER-1' }),
    ]);
    expect(results.map((r) => r.status).sort((a, b) => a - b)).toEqual([201, 409]);
    expect(results.find((r) => r.status === 409)!.body.code).toBe('car_registered');
  });

  it('refuses a year the model was not made in', async () => {
    const owner = await t.addCustomer(phone());
    const response = await owner.post('/me/vehicles', car({ year: 2010 })).expect(400);
    expect(response.body.code).toBe('year_not_in_model');
  });

  it('cannot reach the car of someone else', async () => {
    const [owner, other] = [await t.addCustomer(phone()), await t.addCustomer(phone())];
    const { id } = (await owner.post('/me/vehicles', car())).body;
    await other.patch(`/me/vehicles/${id}`, { odometer: 1 }).expect(404);
    await other.delete(`/me/vehicles/${id}`).expect(404);
    await owner.get(`/vehicles/${id}`).expect(401);
  });
});

describe('the numbers on a car', () => {
  it('can be fixed by the owner until the reception has checked them', async () => {
    const owner = await t.addCustomer(phone());
    const details = car();
    const { id } = (await owner.post('/me/vehicles', details)).body;
    const fixed = await owner
      .patch(`/me/vehicles/${id}`, { engineNumber: 'FIXED-01', odometer: 38_000 })
      .expect(200);
    expect(fixed.body).toMatchObject({ engineNumber: 'FIXED01', odometer: 38_000 });
    // A corrected number is not a new engine.
    expect(fixed.body.engines).toHaveLength(1);

    const wrong = await verify(id, details).expect(409);
    expect(wrong.body.code).toBe('numbers_differ');
    await verify(id, { ...details, engineNumber: 'FIXED01' }).expect(200);

    const late = await owner.patch(`/me/vehicles/${id}`, { engineNumber: 'OTHER02' }).expect(409);
    expect(late.body.code).toBe('car_verified');
    await owner.patch(`/me/vehicles/${id}`, { odometer: 100 }).expect(400);
    await owner.patch(`/me/vehicles/${id}`, { odometer: 40_000, plate: 'ا ب ج 1' }).expect(200);
  });

  it('are changed afterwards only by someone with that permission, on the record', async () => {
    const owner = await t.addCustomer(phone());
    const { id } = (await owner.post('/me/vehicles', car())).body;
    await desk.patch(`/vehicles/${id}`, { chassisNumber: 'NEWCHASSIS1' }).expect(403);
    await manager.patch(`/vehicles/${id}`, { chassisNumber: 'NEWCHASSIS1' }).expect(200);
    const entry = await t.prisma.auditLog.findFirstOrThrow({
      where: { action: 'vehicle.corrected', entityId: id },
    });
    expect(entry.staffId).not.toBeNull();
    expect(entry.details).toMatchObject({ to: { chassisNumber: 'NEWCHASSIS1' } });
  });

  it('keep the old engine in the history when a new one goes in', async () => {
    const owner = await t.addCustomer(phone());
    const details = car({ odometer: 90_000 });
    const { id } = (await owner.post('/me/vehicles', details)).body;
    const change = { engineNumber: 'G4LC-560731', odometer: 96_400, fittedAt: '2026-10-10' };
    await desk.post(`/vehicles/${id}/engine`, change).expect(403);
    const changed = await manager.post(`/vehicles/${id}/engine`, change).expect(201);
    expect(changed.body).toMatchObject({
      engineNumber: 'G4LC560731',
      odometer: 96_400,
      engines: [
        { number: 'G4LC560731', fittedOdometer: 96_400, removedAt: null, fittedElsewhere: true },
        { number: details.engineNumber.replace('-', ''), fittedOdometer: 0, removedOdometer: 96_400 },
      ],
    });
  });
});

describe('a car that is sold', () => {
  it('moves with its history, without the name of the old owner', async () => {
    const seller = await t.addCustomer(phone());
    const buyer = await t.addCustomer(phone());
    const details = car();
    const { id } = (await seller.post('/me/vehicles', details)).body;
    await verify(id, details).expect(200);

    await desk.post(`/vehicles/${id}/transfer`, { customerId: buyer.id }).expect(403);
    const moved = await manager
      .post(`/vehicles/${id}/transfer`, { customerId: buyer.id })
      .expect(200);
    expect(moved.body.owners.map((o: { customerId: string }) => o.customerId)).toEqual([
      buyer.id,
      seller.id,
    ]);
    expect((await seller.get('/me/vehicles')).body).toEqual([]);
    const mine = await buyer.get('/me/vehicles').expect(200);
    expect(mine.body).toHaveLength(1);
    expect(JSON.stringify(mine.body)).not.toContain(seller.id);
    expect(JSON.stringify(mine.body)).not.toContain('Customer +20');
  });

  it('cannot be claimed by a stranger who only read the chassis number', async () => {
    const owner = await t.addCustomer(phone());
    const stranger = await t.addCustomer(phone());
    const checked = car();
    const { id } = (await owner.post('/me/vehicles', checked)).body;
    await verify(id, checked).expect(200);
    await owner.delete(`/me/vehicles/${id}`).expect(204);
    const refused = await stranger.post('/me/vehicles', checked).expect(409);
    expect(refused.body.code).toBe('car_registered');
    // The last owner may put it back.
    const back = await owner.post('/me/vehicles', checked).expect(201);
    expect(back.body).toMatchObject({ id, verified: true });

    // Nobody checked this one, so it holds no history to protect.
    const unchecked = car();
    const other = (await owner.post('/me/vehicles', unchecked)).body;
    await owner.delete(`/me/vehicles/${other.id}`).expect(204);
    await stranger.post('/me/vehicles', unchecked).expect(201);
  });
});

describe('customers at the reception', () => {
  it('are found by name, phone, plate and chassis', async () => {
    const number = phone();
    const made = await desk
      .post('/customers', { name: 'Hana Samir', phone: number, email: 'hana@example.com' })
      .expect(201);
    const details = car({ plate: 'ق ل م ٧٧٧' });
    await desk.post(`/customers/${made.body.id}/vehicles`, details).expect(201);
    const local = `0${number.slice(3)}`;
    for (const search of ['hana', local, 'ل م 777', details.chassisNumber.toLowerCase()]) {
      const found = await desk
        .get(`/customers?search=${encodeURIComponent(search)}`)
        .expect(200);
      expect(found.body.map((c: { id: string }) => c.id)).toContain(made.body.id);
    }
    const repeated = await desk.post('/customers', { name: 'Hana Again', phone: number }).expect(409);
    expect(repeated.body.code).toBe('customer_exists');
  });
});
