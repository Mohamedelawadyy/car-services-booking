import { addDays, addMinutes, atLocal, localDay } from '../src/common/time.js';
import { JobsService } from '../src/notifications/jobs.service.js';
import { addMonths, dueFor } from '../src/vehicles/due.js';
import { type Client, startApp, type TestApp } from './support/app.js';

/** What happens around a visit: complaints, ratings, reminders and reports. */
let t: TestApp;
let gm: Client;
let support: Client & { id: string };
let manager: Client & { id: string };
let desk: Client;
let branchId: string;
let otherBranch: string;
let modelId: string;
let serviceId: string;

const PHOTO = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(100, 7)]);
const TODAY = localDay(new Date());

beforeAll(async () => {
  t = await startApp();
  gm = await t.signIn('gm@example.com');
  branchId = (await t.addBranch('North', 20)).id;
  otherBranch = (await t.addBranch('South', 20)).id;
  support = await t.addRoleHolder('customer_service', null);
  manager = await t.addRoleHolder('branch_manager', branchId);
  desk = await t.addRoleHolder('reception', branchId);
  modelId = (await t.addModel('Sedan')).id;
  serviceId = (await t.addService('Oil change', 60, 1200)).id;
});
afterAll(() => t.stop());

let next = 0;
/** A customer and a visit in the given state, as the earlier steps leave it. */
async function visitor(
  status: 'DELIVERED' | 'IN_SERVICE' | 'CONFIRMED' = 'DELIVERED',
  startsAt = new Date(),
) {
  const n = String(++next).padStart(8, '0');
  const customer = await t.addCustomer(`+2010${n}`);
  const vehicle = await t.prisma.vehicle.create({
    data: {
      chassisNumber: `CHASSIS${n}`,
      plate: `ABC ${n}`,
      modelId,
      year: 2022,
      odometer: 21_000,
      identityVerifiedAt: new Date(),
      owners: { create: { customerId: customer.id } },
    },
  });
  const booking = await t.prisma.booking.create({
    data: {
      customerId: customer.id,
      vehicleId: vehicle.id,
      branchId,
      startsAt,
      endsAt: addMinutes(startsAt, 60),
      status,
      expectedTotal: 1200,
      services: { create: { serviceId, price: 1200, durationMinutes: 60 } },
      ...(status === 'CONFIRMED'
        ? {}
        : {
            workOrder: {
              create: {
                odometer: 21_000,
                arrivedAt: startsAt,
                deliveredAt: status === 'DELIVERED' ? startsAt : null,
                items: {
                  create: {
                    kind: 'SERVICE',
                    serviceId,
                    description: 'زيت',
                    unitPrice: 1200,
                    approval: 'INCLUDED',
                  },
                },
              },
            },
          }),
    },
    include: { workOrder: true },
  });
  return {
    ...customer,
    vehicleId: vehicle.id,
    bookingId: booking.id,
    orderId: booking.workOrder?.id ?? '',
  };
}
const kindsOf = async (client: Client) =>
  (await client.get('/me/notifications').expect(200)).body.map((n: { kind: string }) => n.kind);

describe('a complaint', () => {
  it('goes back and forth until it is solved, and opens again', async () => {
    const person = await visitor();
    const opened = await person
      .post('/me/tickets', { subject: 'صوت غريب', body: 'من بعد الزيارة', bookingId: person.bookingId })
      .expect(201);
    const { id } = opened.body;
    expect(opened.body).toMatchObject({ status: 'NEW', bookingNumber: expect.any(Number) });

    await support.put(`/tickets/${id}/assignee`, { staffId: support.id }).expect(200);
    const note = { body: 'العميل ده اشتكى قبل كده', internal: true };
    const noted = await support.post(`/tickets/${id}/messages`, note).expect(201);
    expect(noted.body.status).toBe('IN_PROGRESS');
    const replied = await support.post(`/tickets/${id}/messages`, { body: 'هنراجعها' }).expect(201);
    expect(replied.body).toMatchObject({ status: 'WAITING_CUSTOMER', dueAt: null });

    const seen = await person.get(`/me/tickets/${id}`).expect(200);
    expect(seen.body.messages).toHaveLength(2);
    expect(JSON.stringify(seen.body)).not.toContain('اشتكى قبل كده');
    expect(await kindsOf(person)).toEqual(['TICKET_REPLY']);
    await person.post('/me/notifications/read').expect(204);
    expect((await person.get('/me/notifications')).body[0].read).toBe(true);

    await support.post(`/tickets/${id}/resolve`).expect(200);
    const again = await person.post(`/me/tickets/${id}/messages`, { body: 'رجع تاني' }).expect(201);
    expect(again.body.status).toBe('IN_PROGRESS');
  });

  it('takes a real photo, and shows it only to those concerned', async () => {
    const [person, stranger] = [await visitor(), await visitor()];
    const { id } = (await person.post('/me/tickets', { subject: 'خدش', body: 'في الباب' })).body;
    const fake = await person.upload(`/me/tickets/${id}/photos`, Buffer.from('<script>alert(1)</script>'));
    expect([fake.status, fake.body.code]).toEqual([400, 'invalid_photo']);
    await stranger.upload(`/me/tickets/${id}/photos`, PHOTO).expect(404);
    const sent = await person.upload(`/me/tickets/${id}/photos`, PHOTO).expect(201);
    const message = sent.body.messages.at(-1);
    expect(message.photos).toBe(1);
    const path = `/tickets/${id}/messages/${message.id}/photos/0`;
    const shown = await person.get(`/me${path}`).expect(200);
    expect(shown.headers['content-type']).toBe('image/jpeg');
    expect(shown.body).toEqual(PHOTO);
    await support.get(path).expect(200);
    await stranger.get(`/me${path}`).expect(404);
    await desk.get(path).expect(403);
  });

  it('stays in its branch, and moves with a record', async () => {
    const person = await visitor();
    const { id } = (
      await person.post('/me/tickets', { subject: 'تأخير', body: 'ساعتين', bookingId: person.bookingId })
    ).body;
    const elsewhere = await t.addRoleHolder('branch_manager', otherBranch);
    await elsewhere.get(`/tickets/${id}`).expect(403);
    const list = await elsewhere.get('/tickets').expect(200);
    expect(list.body.map((x: { id: string }) => x.id)).not.toContain(id);
    const wrong = await manager.put(`/tickets/${id}/assignee`, { staffId: elsewhere.id }).expect(400);
    expect(wrong.body.code).toBe('unknown_assignee');
    await manager.put(`/tickets/${id}/branch`, { branchId: otherBranch }).expect(204);
    await elsewhere.get(`/tickets/${id}`).expect(200);
    await manager.get(`/tickets/${id}`).expect(403);
  });

  it('is marked late when nobody answers in time', async () => {
    const person = await visitor();
    const { id } = (await person.post('/me/tickets', { subject: 'فاتورة', body: 'بند غريب' })).body;
    await t.prisma.ticket.update({ where: { id }, data: { dueAt: new Date(Date.now() - 1000) } });
    await t.app.get(JobsService).run();
    const list = await support.get('/tickets').expect(200);
    expect(list.body[0]).toMatchObject({ id, late: true, lastMessage: 'بند غريب' });
    expect((await t.prisma.ticket.findUniqueOrThrow({ where: { id } })).escalatedAt).not.toBeNull();
  });

  it('can be opened by the reception for someone, without reading the others', async () => {
    const person = await visitor();
    const input = { customerId: person.id, subject: 'مكالمة', body: 'اتصل واشتكى', branchId };
    await desk.post('/tickets', input).expect(201);
    await desk.post('/tickets', { ...input, branchId: otherBranch }).expect(403);
    await desk.get('/tickets').expect(403);
    expect((await person.get('/me/tickets')).body).toHaveLength(1);
  });
});

describe('a rating', () => {
  const rate = (person: Client & { bookingId: string }, stars: number, comment = '') =>
    person.post(`/me/bookings/${person.bookingId}/rating`, { stars, comment });

  it('is given once, after the car is back', async () => {
    const waiting = await visitor('IN_SERVICE');
    expect((await rate(waiting, 5).expect(409)).body.code).toBe('not_delivered');
    const person = await visitor();
    await rate(person, 5).expect(204);
    expect((await rate(person, 1).expect(409)).body.code).toBe('already_rated');
    expect((await person.get('/me/tickets')).body).toEqual([]);
    const booking = await person.get(`/me/bookings/${person.bookingId}`).expect(200);
    expect(booking.body.visit.stars).toBe(5);
    await rate({ ...(await visitor()), bookingId: person.bookingId }, 1).expect(409);
  });

  it('opens a complaint when it is low', async () => {
    const person = await visitor();
    await rate(person, 2, 'اتأخرتوا').expect(204);
    const tickets = await person.get('/me/tickets').expect(200);
    expect(tickets.body[0].messages[0].body).toBe('اتأخرتوا');
    const mine = await manager.get(`/tickets/${tickets.body[0].id}`).expect(200);
    expect(mine.body.stars).toBe(2);
  });
});

describe('reminders', () => {
  it('count the distance or the months, whichever comes first', () => {
    const rule = { everyKm: 10_000, everyMonths: 6 };
    const last = { day: '2026-06-30', odometer: 20_000 };
    const ahead = { remindBeforeKm: 500, remindBeforeDays: 14 };
    expect(dueFor(rule, last, 21_000, '2026-07-10', ahead)).toEqual({
      onDay: '2026-12-30',
      atOdometer: 30_000,
      soon: false,
    });
    expect(dueFor(rule, last, 29_600, '2026-07-10', ahead).soon).toBe(true);
    expect(dueFor(rule, last, 21_000, '2026-12-20', ahead).soon).toBe(true);
    expect(dueFor(rule, null, 38_600, '2026-12-20', ahead)).toEqual({
      onDay: null,
      atOdometer: 40_000,
      soon: false,
    });
    const early = { remindBeforeKm: 1500, remindBeforeDays: 30 };
    expect(dueFor(rule, last, 28_600, '2026-07-10', early).soon).toBe(true);
    expect(dueFor(rule, last, 21_000, '2026-11-30', early).soon).toBe(true);
    expect(addMonths('2026-08-31', 6)).toBe('2027-02-28');
    expect(addMonths('2026-12-15', 1)).toBe('2027-01-15');
  });

  it('reach the customer once', async () => {
    const tomorrow = await visitor('CONFIRMED', atLocal(addDays(TODAY, 1), 600));
    const due = await visitor('DELIVERED', atLocal(addDays(TODAY, -200), 600));
    const recent = await visitor();
    await gm
      .put(`/services/${serviceId}/rules`, {
        rules: [{ modelId: null, everyKm: 10_000, everyMonths: 6 }],
      })
      .expect(200);
    const saved = await gm.patch('/settings/business', { remindBeforeDays: 20 }).expect(200);
    expect(saved.body).toMatchObject({ remindBeforeKm: 500, remindBeforeDays: 20 });
    const jobs = t.app.get(JobsService);
    await Promise.all([jobs.run(), jobs.run()]);
    await jobs.run();
    expect(await kindsOf(tomorrow)).toEqual(['BOOKING_TOMORROW']);
    expect(await kindsOf(due)).toEqual(['SERVICE_DUE']);
    expect(await kindsOf(recent)).toEqual([]);
    const cars = await recent.get('/me/vehicles').expect(200);
    expect(cars.body[0].due[0]).toMatchObject({
      nameEn: 'Oil change',
      atOdometer: 31_000,
      onDay: addMonths(TODAY, 6),
      soon: false,
    });
  });
});

describe('photos of the work', () => {
  it('are taken by staff and seen by the owner', async () => {
    const [person, stranger] = [await visitor('IN_SERVICE'), await visitor()];
    await manager.upload(`/work-orders/${person.orderId}/photos`, PHOTO).expect(201);
    const booking = await person.get(`/me/bookings/${person.bookingId}`).expect(200);
    const [photo] = booking.body.visit.photos;
    const path = `/me/bookings/${person.bookingId}/photos/${photo.id}`;
    expect((await person.get(path).expect(200)).body).toEqual(PHOTO);
    await stranger.get(path).expect(404);
    await manager.get(`/work-orders/${person.orderId}/photos/${photo.id}`).expect(200);
  });
});

describe('the report', () => {
  it('counts visits, money and ratings for the branches one may see', async () => {
    const person = await visitor('IN_SERVICE');
    await manager.post(`/work-orders/${person.orderId}/ready`).expect(200);
    const invoice = await manager
      .post(`/work-orders/${person.orderId}/invoice`, { discount: 200 })
      .expect(201);
    const credit = { amount: 100, reason: 'تعويض' };
    await manager.post(`/invoices/${invoice.body.id}/credit-notes`, credit).expect(200);
    expect(await kindsOf(person)).toEqual(['INVOICE_ISSUED', 'CAR_READY']);

    const period = `from=${TODAY}&to=${TODAY}`;
    const all = await gm.get(`/reports?${period}`).expect(200);
    expect(all.body.branches).toHaveLength(2);
    const mine = await manager.get(`/reports?${period}`).expect(200);
    expect(mine.body.branches).toHaveLength(1);
    expect(mine.body.branches[0]).toMatchObject({ invoices: 1, revenue: 900, partsCost: 0 });
    expect(mine.body.branches[0].rating.count).toBe(2);
    expect(mine.body.topServices[0]).toMatchObject({ nameEn: 'Oil change', count: 1 });
    await manager.get(`/reports?${period}&branchId=${otherBranch}`).expect(403);
    await gm.get(`/reports?from=${TODAY}&to=${addDays(TODAY, -1)}`).expect(400);
    await desk.get(`/reports?${period}`).expect(403);
  });
});
