import { addDays, atLocal, localDay } from '../src/common/time.js';
import { ChannelStore } from '../src/otp/channel-store.js';
import { type Client, startApp, type TestApp } from './support/app.js';

let t: TestApp;
let gm: Client;
let modelId: string;
let oil: string;
let periodic: string;

const DAY = addDays(localDay(new Date()), 5);
const at = (hour: number, day = DAY) => atLocal(day, hour * 60).toISOString();

beforeAll(async () => {
  t = await startApp();
  gm = await t.signIn('gm@example.com');
  modelId = (await t.addModel('Sedan')).id;
  oil = (await t.addService('Oil change', 60, 1200)).id;
  periodic = (await t.addService('Periodic service', 120, 2500)).id;
});
afterAll(() => t.stop());

let next = 0;
/** A customer with a car, ready to book. */
async function driver() {
  const n = String(++next).padStart(8, '0');
  const customer = await t.addCustomer(`+2011${n}`);
  const added = await customer
    .post('/me/vehicles', {
      modelId,
      year: 2022,
      plate: `ABC ${next}`,
      chassisNumber: `CAR${n}`,
      engineNumber: `ENG${n}`,
      odometer: 1000,
    })
    .expect(201);
  const vehicleId = added.body.id as string;
  return {
    ...customer,
    vehicleId,
    book: (branchId: string, startsAt: string, changes: object = {}) =>
      customer.post('/me/bookings', {
        vehicleId,
        branchId,
        serviceIds: [oil],
        startsAt,
        expectedTotal: 1200,
        ...changes,
      }),
  };
}

const slotsOf = async (client: Client, branchId: string, services = [oil], day = DAY) => {
  const response = await client
    .get(`/me/bookings/slots?branchId=${branchId}&day=${day}&serviceIds=${services.join(',')}`)
    .expect(200);
  return response.body as { startsAt: string; available: boolean }[];
};

describe('booking', () => {
  it('shows the free times and takes one', async () => {
    const branch = await t.addBranch('One place');
    const person = await driver();
    const before = await slotsOf(person, branch.id);
    expect(before[0]).toEqual({ startsAt: at(9), available: true });
    expect(before.at(-1)!.startsAt).toBe(at(16));

    const booked = await person.book(branch.id, at(10)).expect(201);
    expect(booked.body).toMatchObject({
      status: 'CONFIRMED',
      startsAt: at(10),
      endsAt: at(11),
      expectedTotal: 1200,
      canChange: true,
      branch: { nameEn: 'One place' },
      services: [{ nameEn: 'Oil change', price: 1200 }],
    });
    expect(booked.body.number).toBeGreaterThan(1000);

    const after = await slotsOf(person, branch.id);
    const full = after.filter((s) => !s.available).map((s) => s.startsAt);
    expect(full).toEqual([at(9.5), at(10), at(10.5)]);
    expect((await person.get('/me/bookings')).body).toHaveLength(1);
  });

  it('never gives the last place to two people', async () => {
    const branch = await t.addBranch('Busy', 2);
    const people = await Promise.all(Array.from({ length: 8 }, driver));
    const results = await Promise.all(people.map((p) => p.book(branch.id, at(12))));
    expect(results.filter((r) => r.status === 201)).toHaveLength(2);
    const refused = results.filter((r) => r.status !== 201);
    expect(refused.every((r) => r.status === 409 && r.body.code === 'slot_unavailable')).toBe(true);
    expect(await t.prisma.booking.count({ where: { branchId: branch.id } })).toBe(2);
  });

  it('adds up the time and price of several services', async () => {
    const branch = await t.addBranch('Several');
    const person = await driver();
    const booked = await person
      .book(branch.id, at(14), { serviceIds: [oil, periodic], expectedTotal: 3700 })
      .expect(201);
    expect(booked.body).toMatchObject({ endsAt: at(17), expectedTotal: 3700 });
    const late = await (await driver())
      .book(await t.addBranch('Late').then((b) => b.id), at(14.5), {
        serviceIds: [oil, periodic],
        expectedTotal: 3700,
      })
      .expect(409);
    expect(late.body.code).toBe('slot_unavailable');
  });

  it('refuses times outside the calendar', async () => {
    const branch = await t.addBranch('Calendar');
    const person = await driver();
    for (const time of [at(8), at(10.25), at(17), at(10, addDays(DAY, -30))]) {
      await person.book(branch.id, time).expect(409);
    }
    const far = await person.book(branch.id, at(10, addDays(DAY, 100))).expect(400);
    expect(far.body.code).toBe('too_far_ahead');
  });

  it('does not book one car in two places at once', async () => {
    const [first, second] = [await t.addBranch('Here'), await t.addBranch('There')];
    const person = await driver();
    const results = await Promise.all([
      person.book(first.id, at(10)),
      person.book(second.id, at(10.5)),
    ]);
    expect(results.map((r) => r.status).sort((a, b) => a - b)).toEqual([201, 409]);
    expect(results.find((r) => r.status === 409)!.body.code).toBe('car_already_booked');
  });

  it('refuses a car that is not theirs', async () => {
    const branch = await t.addBranch('Private');
    const [owner, other] = [await driver(), await driver()];
    await other.book(branch.id, at(10), { vehicleId: owner.vehicleId }).expect(404);
    const booked = await owner.book(branch.id, at(10)).expect(201);
    const path = `/me/bookings/${booked.body.id}`;
    await other.get(path).expect(404);
    await other.post(`${path}/cancel`).expect(404);
    await other.post(`${path}/reschedule`, { startsAt: at(12) }).expect(404);
  });

  it('keeps the price it was made with', async () => {
    const branch = await t.addBranch('Prices');
    const person = await driver();
    const service = await gm
      .post('/services', {
        kind: 'BRAKES',
        nameAr: 'فرامل',
        nameEn: 'Brakes',
        durationMinutes: 30,
        warrantyDays: 90,
        price: 350,
      })
      .expect(201);
    const order = { serviceIds: [service.body.id], expectedTotal: 350 };
    const booked = await person.book(branch.id, at(9), order).expect(201);
    await gm
      .put(`/services/${service.body.id}/prices`, {
        price: 400,
        exceptions: [{ modelId, branchId: null, price: 500.5 }],
      })
      .expect(200);
    const same = await person.get(`/me/bookings/${booked.body.id}`).expect(200);
    expect(same.body.expectedTotal).toBe(350);

    const stale = await person.book(branch.id, at(12), order).expect(409);
    expect(stale.body.code).toBe('price_changed');
    await person.book(branch.id, at(12), { ...order, expectedTotal: 500.5 }).expect(201);

    const shown = await t.client().get(`/catalog/services?modelId=${modelId}`).expect(200);
    const row = shown.body.find((s: { id: string }) => s.id === service.body.id);
    expect(row.price).toBe(500.5);
  });

  it('keeps one account from filling the calendar', async () => {
    const branch = await t.addBranch('Greedy', 5);
    const person = await driver();
    for (let i = 0; i < 5; i++) await person.book(branch.id, at(9 + i)).expect(201);
    const sixth = await person.book(branch.id, at(15)).expect(409);
    expect(sixth.body.code).toBe('too_many_bookings');
  });
});

describe('changing a booking', () => {
  it('moves it, even onto part of its own time', async () => {
    const branch = await t.addBranch('Moves');
    const [person, other] = [await driver(), await driver()];
    const { id } = (await person.book(branch.id, at(10))).body;
    await other.book(branch.id, at(12)).expect(201);
    const moved = await person
      .post(`/me/bookings/${id}/reschedule`, { startsAt: at(10.5) })
      .expect(200);
    expect(moved.body).toMatchObject({ id, startsAt: at(10.5), endsAt: at(11.5) });
    await person.post(`/me/bookings/${id}/reschedule`, { startsAt: at(12.5) }).expect(409);
  });

  it('gives the place back when it is cancelled', async () => {
    const branch = await t.addBranch('Cancels');
    const [person, other] = [await driver(), await driver()];
    const { id } = (await person.book(branch.id, at(10))).body;
    await other.book(branch.id, at(10)).expect(409);
    const cancelled = await person.post(`/me/bookings/${id}/cancel`).expect(200);
    expect(cancelled.body).toMatchObject({ status: 'CANCELLED', canChange: false });
    await other.book(branch.id, at(10)).expect(201);
    const again = await person.post(`/me/bookings/${id}/cancel`).expect(409);
    expect(again.body.code).toBe('booking_closed');
  });

  it('is for the reception once the time has come', async () => {
    const branch = await t.addBranch('Passed');
    const person = await driver();
    const { id } = (await person.book(branch.id, at(10))).body;
    const early = await gm.post(`/bookings/${id}/no-show`).expect(409);
    expect(early.body.code).toBe('too_early');
    await t.prisma.booking.update({
      where: { id },
      data: { startsAt: new Date(Date.now() - 60_000) },
    });
    await person.post(`/me/bookings/${id}/cancel`).expect(409);
    const missed = await gm.post(`/bookings/${id}/no-show`).expect(200);
    expect(missed.body.status).toBe('NO_SHOW');
  });

  it('is needed before a car can leave the account', async () => {
    const branch = await t.addBranch('Leaving');
    const person = await driver();
    const { id } = (await person.book(branch.id, at(10))).body;
    const blocked = await person.delete(`/me/vehicles/${person.vehicleId}`).expect(409);
    expect(blocked.body.code).toBe('car_has_bookings');
    await person.post(`/me/bookings/${id}/cancel`).expect(200);
    await person.delete(`/me/vehicles/${person.vehicleId}`).expect(204);
  });

  it('happens by itself when the car is sold', async () => {
    const branch = await t.addBranch('Sold');
    const [seller, buyer] = [await driver(), await driver()];
    const { id } = (await seller.book(branch.id, at(10))).body;
    await gm.post(`/vehicles/${seller.vehicleId}/transfer`, { customerId: buyer.id }).expect(200);
    expect((await seller.get(`/me/bookings/${id}`)).body.status).toBe('CANCELLED');
    expect((await buyer.get('/me/bookings')).body).toEqual([]);
  });
});

describe('the branch', () => {
  it('has no times on a day off, and says who is already booked', async () => {
    const branch = await t.addBranch('Holiday');
    const person = await driver();
    await person.book(branch.id, at(10)).expect(201);
    const closed = await gm
      .put(`/branches/${branch.id}/closures/${DAY}`, { reason: 'إجازة' })
      .expect(200);
    expect(closed.body).toEqual({ day: DAY, reason: 'إجازة', existingBookings: 1 });
    expect(await slotsOf(person, branch.id)).toEqual([]);
    await (await driver()).book(branch.id, at(14)).expect(409);
    await gm.delete(`/branches/${branch.id}/closures/${DAY}`).expect(204);
    expect((await slotsOf(person, branch.id)).length).toBeGreaterThan(0);

    await gm.put(`/branches/${branch.id}/hours`, { hours: [] }).expect(200);
    expect(await slotsOf(person, branch.id)).toEqual([]);
  });

  it('is made with its own warehouse', async () => {
    const made = await gm
      .post('/branches', { nameAr: 'فرع جديد', nameEn: 'New branch', capacity: 3 })
      .expect(201);
    const warehouses = await t.prisma.warehouse.findMany({ orderBy: { kind: 'asc' } });
    expect(warehouses.map((w) => [w.kind, w.branchId])).toEqual([
      ['MAIN', null],
      ['BRANCH', made.body.id],
    ]);
    const listed = await t.client().get('/catalog/branches').expect(200);
    expect(listed.body.map((b: { id: string }) => b.id)).toContain(made.body.id);
    await gm.patch(`/branches/${made.body.id}`, { active: false }).expect(200);
    const after = await t.client().get('/catalog/branches').expect(200);
    expect(after.body.map((b: { id: string }) => b.id)).not.toContain(made.body.id);
  });
});

describe('the reception', () => {
  /** Signed in at one branch, with one ready-made role. */
  const staffOf = async (branchId: string, key: string) => {
    const { id: roleId } = await t.prisma.role.findUniqueOrThrow({ where: { key } });
    const email = `${key}-${++next}@example.com`;
    await t.addStaff(email, [{ roleId, branchId }]);
    return t.signIn(email);
  };

  it('sees and changes only its own branch', async () => {
    const [mine, other] = [await t.addBranch('Mine'), await t.addBranch('Other')];
    const desk = await staffOf(mine.id, 'reception');
    const person = await driver();
    const here = (await person.book(mine.id, at(10)).expect(201)).body.id;
    const there = (await person.book(other.id, at(12)).expect(201)).body.id;

    const day = await desk.get(`/bookings?branchId=${mine.id}&day=${DAY}`).expect(200);
    expect(day.body).toHaveLength(1);
    expect(day.body[0]).toMatchObject({ id: here, customer: { id: person.id, phoneVerified: true } });
    await desk.get(`/bookings?branchId=${other.id}&day=${DAY}`).expect(403);
    await desk.get(`/bookings/${there}`).expect(403);
    await desk.post(`/bookings/${there}/cancel`).expect(403);
    await desk.post(`/bookings/${here}/cancel`).expect(200);
    const entry = await t.prisma.auditLog.findFirstOrThrow({ where: { entityId: here } });
    expect(entry).toMatchObject({ action: 'booking.cancelled', branchId: mine.id });

    await desk.post('/services', {}).expect(403);
    await desk.patch(`/branches/${mine.id}`, { capacity: 9 }).expect(403);
    const technician = await staffOf(mine.id, 'technician');
    await technician.get(`/bookings?branchId=${mine.id}&day=${DAY}`).expect(403);
  });

  it('books for someone on the phone, who finds it in the app later', async () => {
    const branch = await t.addBranch('Phone');
    const desk = await staffOf(branch.id, 'reception');
    const customer = await desk
      .post('/customers', { name: 'Caller', phone: '01234567890' })
      .expect(201);
    const vehicle = await desk
      .post(`/customers/${customer.body.id}/vehicles`, {
        modelId,
        year: 2020,
        plate: 'CALL 1',
        chassisNumber: 'CALLERCAR1',
        engineNumber: 'CALLERENG1',
        odometer: 5000,
      })
      .expect(201);
    const booked = await desk
      .post('/bookings', {
        customerId: customer.body.id,
        vehicleId: vehicle.body.id,
        branchId: branch.id,
        serviceIds: [oil],
        startsAt: at(11),
      })
      .expect(201);
    expect(booked.body).toMatchObject({ madeByStaff: true, customer: { phoneVerified: false } });

    const config = t.app.get(ChannelStore).encrypt('WHATSAPP', {
      phoneNumberId: '1',
      accessToken: 'token',
      templateName: 'code',
      templateLanguage: 'ar',
    });
    await t.prisma.otpChannel.create({ data: { method: 'WHATSAPP', config } });
    await t.prisma.otpSettings.update({ where: { id: 1 }, data: { primary: 'WHATSAPP' } });
    const app = t.client();
    const sent = await app.post('/auth/code', { target: '01234567890' }).expect(200);
    const signedIn = await app
      .post('/auth/code/verify', {
        requestId: sent.body.requestId,
        code: t.providers.lastWhatsAppCode('+201234567890'),
      })
      .expect(200);
    expect(signedIn.body).toMatchObject({
      status: 'signed_in',
      customer: { id: customer.body.id, phoneVerified: true },
    });
    const own = await t.client(signedIn.body.tokens.accessToken).get('/me/bookings').expect(200);
    expect(own.body.map((b: { id: string }) => b.id)).toEqual([booked.body.id]);
  });
});
