import { addDays, addMinutes, atLocal, localDay, toDateColumn } from '../src/common/time.js';
import { visualRuns } from '../src/invoices/bidi.js';
import { CampaignsService } from '../src/marketing/campaigns.service.js';
import { JobsService } from '../src/notifications/jobs.service.js';
import type { Feature } from '../src/settings/features.js';
import { type Client, startApp, type TestApp } from './support/app.js';

/** The parts that each center switches on for itself. */
let t: TestApp;
let gm: Client;
let desk: Client;
let manager: Client;
let marketing: Client;
let technician: Client & { id: string };
let branchId: string;
let modelId: string;
let serviceId: string;
let otherService: string;

const PHOTO = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(100, 7)]);
const TODAY = localDay(new Date());

const switchOn = (...features: Feature[]) => gm.patch('/settings/business', { features }).expect(200);

beforeAll(async () => {
  t = await startApp();
  gm = await t.signIn('gm@example.com');
  branchId = (await t.addBranch('North', 50)).id;
  desk = await t.addRoleHolder('reception', branchId);
  manager = await t.addRoleHolder('branch_manager', branchId);
  marketing = await t.addRoleHolder('marketing', null);
  technician = await t.addRoleHolder('technician', branchId);
  modelId = (await t.addModel('Sedan')).id;
  serviceId = (await t.addService('Oil change', 60, 1200)).id;
  otherService = (await t.addService('Brake check', 60, 350)).id;
});
afterAll(() => t.stop());

let next = 0;
/** A customer with a car, and a visit that many days ago if any. */
async function person(options: { visitDaysAgo?: number; agreed?: boolean; model?: string } = {}) {
  const n = String(++next).padStart(8, '0');
  const customer = await t.addCustomer(`+2011${n}`);
  if (options.agreed) await customer.patch('/me', { marketing: true }).expect(200);
  const vehicle = await t.prisma.vehicle.create({
    data: {
      chassisNumber: `CHASSIS${n}`,
      plate: `ABC ${n}`,
      modelId: options.model ?? modelId,
      year: 2022,
      odometer: 21_000,
      identityVerifiedAt: new Date(),
      owners: { create: { customerId: customer.id } },
    },
  });
  let orderId = '';
  let bookingId = '';
  if (options.visitDaysAgo !== undefined) {
    const at = atLocal(addDays(TODAY, -options.visitDaysAgo), 600);
    const booking = await t.prisma.booking.create({
      data: {
        customerId: customer.id,
        vehicleId: vehicle.id,
        branchId,
        startsAt: at,
        endsAt: addMinutes(at, 60),
        status: 'DELIVERED',
        expectedTotal: 1200,
        createdAt: at,
        workOrder: {
          create: {
            odometer: 21_000,
            arrivedAt: at,
            deliveredAt: at,
            items: {
              create: {
                kind: 'SERVICE',
                serviceId,
                description: 'زيت',
                unitPrice: 1200,
                approval: 'INCLUDED',
                createdAt: at,
              },
            },
          },
        },
      },
      include: { workOrder: true },
    });
    bookingId = booking.id;
    orderId = booking.workOrder?.id ?? '';
  }
  return { ...customer, vehicleId: vehicle.id, orderId, bookingId };
}

/** The same, with the car just arrived for an oil change. */
async function arrived() {
  const who = await person();
  const startsAt = new Date();
  const booking = await t.prisma.booking.create({
    data: {
      customerId: who.id,
      vehicleId: who.vehicleId,
      branchId,
      startsAt,
      endsAt: addMinutes(startsAt, 60),
      expectedTotal: 1200,
      services: { create: { serviceId, price: 1200, durationMinutes: 60 } },
    },
  });
  const { body } = await desk.post(`/bookings/${booking.id}/arrive`, { odometer: 22_000 }).expect(201);
  const order = `/work-orders/${body.workOrderId}`;
  await desk.put(`${order}/technician`, { technicianId: technician.id }).expect(200);
  return { ...who, bookingId: booking.id, order, mine: `/me/bookings/${booking.id}` };
}

const noticesOf = async (client: Client) =>
  (await client.get('/me/notifications').expect(200)).body as { kind: string; data: any }[];

describe('the switches', () => {
  it('are off until someone turns them on, and everyone can see which are on', async () => {
    expect((await t.client().get('/config').expect(200)).body.features).toEqual([]);
    await gm.patch('/settings/business', { features: ['no_such_thing'] }).expect(400);
    await desk.patch('/settings/business', { features: ['check_in'] }).expect(403);

    const car = await arrived();
    const inspection = { fuel: 4, damages: [], belongings: '' };
    const refused = await desk.put(`${car.order}/inspection`, inspection).expect(409);
    expect(refused.body.code).toBe('feature_off');
    await marketing.post('/audience', { audience: {} }).expect(409);
    // Work starts as it always did.
    await technician.post(`${car.order}/start`).expect(200);

    await switchOn('check_in', 'campaigns');
    expect((await technician.get('/staff/auth/me').expect(200)).body.features).toEqual([
      'check_in',
      'campaigns',
    ]);
  });
});

describe('the inspection on arrival', () => {
  beforeAll(() => switchOn('check_in'));
  const inspection = {
    fuel: 3,
    damages: [{ place: 'FRONT', note: 'خدش في الاكصدام' }],
    belongings: 'شاحن وشنطة',
  };

  it('comes before the work, and the customer agrees to what they saw', async () => {
    const car = await arrived();
    const early = await technician.post(`${car.order}/start`).expect(409);
    expect(early.body.code).toBe('inspection_first');
    await desk.upload(`${car.order}/photos`, PHOTO).field('arrival', 'true').expect(409);

    await desk.put(`${car.order}/inspection`, inspection).expect(200);
    const seen = (await car.get(car.mine).expect(200)).body.visit.inspection;
    expect(seen).toMatchObject({ ...inspection, confirmedAt: null, photos: [] });

    // A photo that comes later changes what there is to agree to.
    await new Promise((r) => setTimeout(r, 5));
    const withPhoto = await desk
      .upload(`${car.order}/photos`, PHOTO)
      .field('arrival', 'true')
      .field('caption', 'الاكصدام')
      .expect(201);
    expect(withPhoto.body.photos).toEqual([]);
    expect(withPhoto.body.inspection.photos).toHaveLength(1);
    const confirm = (recordedAt: string) =>
      car.post(`${car.mine}/inspection/confirm`, { recordedAt });
    expect((await confirm(seen.recordedAt).expect(409)).body.code).toBe('inspection_changed');
    const again = (await car.get(car.mine).expect(200)).body.visit.inspection;
    const done = await confirm(again.recordedAt).expect(200);
    expect(done.body.visit.inspection).toMatchObject({ confirmedHere: false });
    expect(done.body.visit.inspection.confirmedAt).not.toBeNull();

    // From here on it is evidence, for both sides.
    expect((await desk.put(`${car.order}/inspection`, inspection).expect(409)).body.code).toBe(
      'inspection_agreed',
    );
    const photo = again.photos[0].id;
    await desk.delete(`${car.order}/photos/${photo}`).expect(409);
    await desk.upload(`${car.order}/photos`, PHOTO).field('arrival', 'true').expect(409);
    await car.get(`${car.mine}/photos/${photo}`).expect(200);
    await technician.post(`${car.order}/start`).expect(200);
    expect((await noticesOf(car)).map((n) => n.kind)).toEqual(['CHECK_IN']);
  });

  it('can be agreed to at the desk, and never holds the work up', async () => {
    const car = await arrived();
    await technician.put(`${car.order}/inspection`, inspection).expect(200);
    await technician.post(`${car.order}/start`).expect(200);
    await technician.post(`${car.order}/inspection/confirm`).expect(403);
    const agreed = await desk.post(`${car.order}/inspection/confirm`).expect(200);
    expect(agreed.body.inspection.confirmedHere).toBe(true);
    const stranger = await person();
    await stranger
      .post(`${car.mine}/inspection/confirm`, { recordedAt: agreed.body.inspection.recordedAt })
      .expect(404);
  });
});

describe('a photo of the worn part', () => {
  it('stands next to the price it explains', async () => {
    await switchOn();
    const car = await arrived();
    await technician.post(`${car.order}/start`).expect(200);
    const added = await technician
      .post(`${car.order}/items`, { kind: 'LABOUR', description: 'تنظيف رشاشات', unitPrice: 600 })
      .expect(201);
    const itemId = added.body.items[1].id;
    const send = () =>
      technician.upload(`${car.order}/photos`, PHOTO).field('itemId', itemId).field('caption', 'هنا');
    expect((await send().expect(409)).body.code).toBe('feature_off');
    await switchOn('item_photos');
    await send().expect(201);

    const { visit } = (await car.get(car.mine).expect(200)).body;
    expect(visit.photos).toEqual([]);
    expect(visit.items[0].photos).toEqual([]);
    expect(visit.items[1].photos).toEqual([{ id: expect.any(String), caption: 'هنا' }]);
    await car.get(`${car.mine}/photos/${visit.items[1].photos[0].id}`).expect(200);

    const other = await arrived();
    await technician.upload(`${other.order}/photos`, PHOTO).field('itemId', itemId).expect(404);
    // A wrong photo can go.
    const photo = `${car.order}/photos/${visit.items[1].photos[0].id}`;
    const without = await technician.delete(photo).expect(200);
    expect(without.body.items[1].photos).toEqual([]);
  });
});

describe('work that was turned down', () => {
  const refuse = (orderId: string, daysAgo: number, item: object = {}) =>
    t.prisma.workOrderItem.create({
      data: {
        workOrderId: orderId,
        kind: 'SERVICE',
        serviceId: otherService,
        description: 'فحص فرامل',
        unitPrice: 350,
        approval: 'REJECTED',
        decidedAt: atLocal(addDays(TODAY, -daysAgo), 600),
        ...item,
      },
    });

  it('is mentioned once, later, and only while it still matters', async () => {
    const waits = await person({ visitDaysAgo: 32 });
    const recent = await person({ visitDaysAgo: 10 });
    const old = await person({ visitDaysAgo: 90 });
    const fixed = await person({ visitDaysAgo: 32 });
    const sold = await person({ visitDaysAgo: 32 });
    for (const [who, days] of [[waits, 32], [recent, 10], [old, 90], [fixed, 32], [sold, 32]] as const) {
      await refuse(who.orderId, days);
    }
    await refuse(waits.orderId, 32, { kind: 'LABOUR', serviceId: null, description: 'تنظيف' });
    // Done since, on the same car.
    const at = atLocal(addDays(TODAY, -5), 600);
    await t.prisma.booking.create({
      data: {
        customerId: fixed.id,
        vehicleId: fixed.vehicleId,
        branchId,
        startsAt: at,
        endsAt: addMinutes(at, 60),
        status: 'DELIVERED',
        expectedTotal: 350,
        workOrder: {
          create: {
            deliveredAt: at,
            items: {
              create: {
                kind: 'SERVICE',
                serviceId: otherService,
                description: 'فحص فرامل',
                unitPrice: 350,
                approval: 'INCLUDED',
              },
            },
          },
        },
      },
    });
    const buyer = await person();
    await gm.post(`/vehicles/${sold.vehicleId}/transfer`, { customerId: buyer.id }).expect(200);

    const jobs = t.app.get(JobsService);
    await switchOn();
    await jobs.run();
    expect(await noticesOf(waits)).toEqual([]);
    await switchOn('declined_follow_up');
    await jobs.run();
    await jobs.run();
    const notices = await noticesOf(waits);
    expect(notices).toHaveLength(1);
    expect(notices[0]).toMatchObject({
      kind: 'DECLINED_WORK',
      data: { bookingId: waits.bookingId, itemsAr: 'Brake check، تنظيف' },
    });
    for (const who of [recent, old, fixed, sold, buyer]) expect(await noticesOf(who)).toEqual([]);
  });
});

describe('choosing customers', () => {
  let away: Awaited<ReturnType<typeof person>>;
  let here: Awaited<ReturnType<typeof person>>;
  let fresh: Awaited<ReturnType<typeof person>>;
  let suv: string;

  const ids = async (audience: object) =>
    (await marketing.post('/audience', { audience }).expect(200)).body.people.map(
      (p: { id: string }) => p.id,
    );

  beforeAll(async () => {
    await switchOn('campaigns');
    suv = (await t.addModel('SUV')).id;
    away = await person({ visitDaysAgo: 200, agreed: true, model: suv });
    here = await person({ visitDaysAgo: 20, agreed: true, model: suv });
    fresh = await person({ model: suv });
    await t.prisma.rating.create({
      data: { workOrderId: here.orderId, customerId: here.id, stars: 2 },
    });
    await t.prisma.workOrderItem.create({
      data: {
        workOrderId: here.orderId,
        kind: 'LABOUR',
        description: 'تنظيف',
        unitPrice: 100,
        approval: 'REJECTED',
        decidedAt: new Date(),
      },
    });
    await t.prisma.warranty.create({
      data: {
        workOrderItemId: (
          await t.prisma.workOrderItem.findFirstOrThrow({ where: { workOrderId: away.orderId } })
        ).id,
        vehicleId: away.vehicleId,
        startsOn: toDateColumn(addDays(TODAY, -200)),
        endsOn: toDateColumn(addDays(TODAY, 10)),
      },
    });
  });

  it('narrows by the car, the visits and the customer', async () => {
    const cars = { modelIds: [suv] };
    expect(await ids(cars)).toEqual([away.id, here.id, fresh.id]);
    expect(await ids({ ...cars, lastVisitFrom: 200 })).toEqual([away.id]);
    expect(await ids({ ...cars, lastVisitFrom: 201 })).toEqual([]);
    expect(await ids({ ...cars, lastVisitTo: 20 })).toEqual([here.id]);
    expect(await ids({ ...cars, visitsTo: 0 })).toEqual([fresh.id]);
    expect(await ids({ ...cars, didServiceId: serviceId })).toEqual([away.id, here.id]);
    expect(await ids({ ...cars, notServiceId: serviceId })).toEqual([fresh.id]);
    expect(await ids({ ...cars, declined: true })).toEqual([here.id]);
    expect(await ids({ ...cars, starsTo: 2 })).toEqual([here.id]);
    expect(await ids({ ...cars, warrantyEndsWithin: 10 })).toEqual([away.id]);
    expect(await ids({ ...cars, warrantyEndsWithin: 9 })).toEqual([]);
    expect(await ids({ ...cars, branchIds: [branchId] })).toEqual([away.id, here.id]);
    expect(await ids({ ...cars, yearFrom: 2023 })).toEqual([]);
    expect(await ids({ ...cars, odometerTo: 21_000, joinedWithin: 1, spentTo: 0 })).toHaveLength(3);
    expect(await ids({ ...cars, spentFrom: 1 })).toEqual([]);
    await gm
      .put(`/services/${serviceId}/rules`, {
        rules: [{ modelId: suv, everyKm: null, everyMonths: 6 }],
      })
      .expect(200);
    expect(await ids({ ...cars, serviceDue: true })).toEqual([away.id]);
    await marketing.post('/audience', { audience: { hairColor: 'red' } }).expect(400);
  });

  it('is only for those who may see every customer', async () => {
    await technician.post('/audience', { audience: {} }).expect(403);
    await desk.post('/audience', { audience: {} }).expect(403);
    const support = await t.addRoleHolder('customer_service', null);
    await support.post('/audience', { audience: {} }).expect(200);
    await support.get('/campaigns').expect(403);
    const oneBranch = await t.addRoleHolder('marketing', branchId);
    await oneBranch.post('/audience', { audience: {} }).expect(403);
    await oneBranch.get('/campaigns').expect(403);
  });

  it('remembers calls, so nobody is called twice', async () => {
    const audience = { modelIds: [suv], notCalledFor: 14 };
    await marketing
      .post(`/audience/${away.id}/calls`, { outcome: 'WILL_BOOK', note: 'الأسبوع الجاي' })
      .expect(204);
    expect(await ids(audience)).toEqual([here.id, fresh.id]);
    const all = await marketing.post('/audience', { audience: { modelIds: [suv] } }).expect(200);
    expect(all.body.people[0].lastCall).toMatchObject({ outcome: 'WILL_BOOK', by: 'marketing' });
  });

  it('writes down who took the list out', async () => {
    const list = await marketing
      .post('/audience/export', { audience: { modelIds: [suv] } })
      .expect(200);
    expect(list.body).toHaveLength(3);
    const entry = await t.prisma.auditLog.findFirst({ where: { action: 'customers.exported' } });
    expect(entry?.details).toMatchObject({ count: 3 });
  });

  describe('and sending them an offer', () => {
    const campaign = (changes: object = {}) => ({
      name: 'رجوع العملاء',
      audience: { modelIds: [suv] },
      titleAr: 'وحشتنا عربيتك',
      titleEn: 'We miss your car',
      bodyAr: 'خصم على تغيير الزيت',
      bodyEn: 'Money off an oil change',
      serviceId,
      offerPercent: 25,
      ...changes,
    });
    const create = async (changes?: object) =>
      (await marketing.post('/campaigns', campaign(changes)).expect(201)).body.id as string;

    it('reaches only those who agreed, and not too often', async () => {
      const counts = (await marketing.post('/audience', { audience: { modelIds: [suv] } })).body;
      expect(counts).toMatchObject({ total: 3, reachable: 2, notAgreed: 1, notInApp: 0, tooSoon: 0 });
      const first = await create();
      const both = await Promise.all([
        marketing.post(`/campaigns/${first}/start`),
        marketing.post(`/campaigns/${first}/start`),
      ]);
      expect(new Set(both.map((r) => r.status))).toEqual(new Set([200, 409]));
      expect(await noticesOf(fresh)).toEqual([]);
      expect((await noticesOf(away))[0]).toMatchObject({
        kind: 'CAMPAIGN',
        data: { titleEn: 'We miss your car', serviceId, offerPercent: 25 },
      });

      const second = await create({ name: 'تانية' });
      const nobody = await marketing.post(`/campaigns/${second}/start`).expect(409);
      expect(nobody.body.code).toBe('nobody_to_reach');
      await marketing.delete(`/campaigns/${second}`).expect(204);
      await marketing.delete(`/campaigns/${first}`).expect(409);
    });

    it('takes the offer off the booking and the invoice, once', async () => {
      const [offer] = (await away.get('/me/offers').expect(200)).body;
      expect(offer).toMatchObject({ percent: 25, serviceId });
      const day = addDays(TODAY, 2);
      const book = (body: object) =>
        away.post('/me/bookings', {
          vehicleId: away.vehicleId,
          branchId,
          serviceIds: [serviceId, otherService],
          startsAt: atLocal(day, 600).toISOString(),
          ...body,
        });
      const wrong = await book({ expectedTotal: 1550, offerId: offer.id }).expect(409);
      expect(wrong.body.code).toBe('price_changed');
      const booked = await book({ expectedTotal: 1250, offerId: offer.id }).expect(201);
      expect(booked.body).toMatchObject({ expectedTotal: 1250, offer: { percent: 25, discount: 300 } });
      expect((await away.get('/me/offers').expect(200)).body).toEqual([]);
      const twice = await book({
        startsAt: atLocal(day, 720).toISOString(),
        expectedTotal: 1250,
        offerId: offer.id,
      }).expect(409);
      expect(twice.body.code).toBe('offer_gone');

      // A cancelled booking gives it back, and the reception finds it by itself.
      await away.post(`/me/bookings/${booked.body.id}/cancel`).expect(200);
      expect((await away.get('/me/offers').expect(200)).body).toHaveLength(1);
      const byDesk = await desk
        .post('/bookings', {
          customerId: away.id,
          vehicleId: away.vehicleId,
          branchId,
          serviceIds: [serviceId, otherService],
          startsAt: atLocal(day, 600).toISOString(),
        })
        .expect(201);
      expect(byDesk.body.expectedTotal).toBe(1250);

      await t.prisma.booking.update({
        where: { id: byDesk.body.id },
        data: { startsAt: new Date(), endsAt: addMinutes(new Date(), 60) },
      });
      const { body } = await desk
        .post(`/bookings/${byDesk.body.id}/arrive`, { odometer: 21_500 })
        .expect(201);
      const order = `/work-orders/${body.workOrderId}`;
      await manager.post(`${order}/start`).expect(200);
      const ready = await manager.post(`${order}/ready`).expect(200);
      expect(ready.body).toMatchObject({ total: 1250, offer: { discount: 300 } });
      // The reception may not give discounts, but this one was promised.
      const invoice = await desk.post(`${order}/invoice`, {}).expect(201);
      expect(invoice.body).toMatchObject({ subtotal: 1550, discount: 300, total: 1250 });

      const [result] = (await marketing.get('/campaigns').expect(200)).body;
      expect(result.results).toEqual({ sent: 2, read: 0, booked: 1, revenue: 1250, offersUsed: 1 });
    });

    it('goes on by itself to whoever comes to match', async () => {
      const id = await create({ repeats: true, quietDays: 0, offerPercent: null, serviceId: null });
      expect((await marketing.post(`/campaigns/${id}/start`).expect(200)).body.sent).toBe(2);
      const late = await person({ agreed: true, model: suv });
      const campaigns = t.app.get(CampaignsService);
      await Promise.all([campaigns.sendRepeating(), campaigns.sendRepeating()]);
      expect(await noticesOf(late)).toHaveLength(1);
      expect((await noticesOf(here)).filter((n) => n.kind === 'CAMPAIGN')).toHaveLength(2);

      await marketing.post(`/campaigns/${id}/stop`).expect(204);
      const later = await person({ agreed: true, model: suv });
      await campaigns.sendRepeating();
      expect(await noticesOf(later)).toEqual([]);
      // Changing one's mind works too.
      await late.patch('/me', { marketing: false }).expect(200);
      const counts = await marketing.post('/audience', { audience: { modelIds: [suv] }, quietDays: 0 });
      expect(counts.body).toMatchObject({ total: 5, reachable: 3, notAgreed: 2 });
      await desk.put(`/customers/${late.id}/marketing`, { agreed: true }).expect(200);
    });
  });
});

describe('a recall', () => {
  it('reaches every owner, is repaired for free, and then closes for that car', async () => {
    await switchOn('recalls');
    const hatch = (await t.addModel('Hatchback')).id;
    const listed = await person({ model: hatch });
    const other = await person({ model: hatch });
    const cars = { modelIds: [hatch], yearFrom: 2020, yearTo: 2023 };
    expect((await marketing.post('/recalls/count', cars).expect(200)).body).toEqual({
      cars: 2,
      owned: 2,
    });
    const text = { titleAr: 'وسادة هوائية', titleEn: 'Airbag', bodyAr: 'تغيير مجاني', bodyEn: 'Free' };
    const paid = await marketing.post('/recalls', { ...cars, ...text, serviceId }).expect(400);
    expect(paid.body.code).toBe('recall_not_free');
    const { chassisNumber } = await t.prisma.vehicle.findUniqueOrThrow({
      where: { id: listed.vehicleId },
    });
    const recall = await marketing
      .post('/recalls', { ...cars, ...text, chassisNumbers: [chassisNumber] })
      .expect(201);
    expect(recall.body.vehicles).toEqual([
      expect.objectContaining({ id: listed.vehicleId, told: true, fixedAt: null }),
    ]);
    await t.app.get(JobsService).run();
    // Nobody had to agree to offers for this.
    expect((await noticesOf(listed)).map((n) => n.kind)).toEqual(['RECALL']);
    expect(await noticesOf(other)).toEqual([]);
    const garage = async (who: Client) => (await who.get('/me/vehicles').expect(200)).body[0].recalls;
    expect(await garage(listed)).toHaveLength(1);
    expect(await garage(other)).toEqual([]);

    const now = new Date();
    const booking = await t.prisma.booking.create({
      data: {
        customerId: listed.id,
        vehicleId: listed.vehicleId,
        branchId,
        startsAt: now,
        endsAt: addMinutes(now, 60),
        expectedTotal: 1200,
        services: { create: { serviceId, price: 1200, durationMinutes: 60 } },
      },
    });
    const { body } = await desk
      .post(`/bookings/${booking.id}/arrive`, { odometer: 21_000 })
      .expect(201);
    const order = `/work-orders/${body.workOrderId}`;
    expect((await desk.get(order).expect(200)).body.recalls).toHaveLength(1);
    const fixed = await manager.post(`${order}/recalls/${recall.body.id}`).expect(201);
    expect(fixed.body).toMatchObject({ recalls: [], total: 1200 });
    expect(fixed.body.items[1]).toMatchObject({ nameAr: 'وسادة هوائية', total: 0, approval: 'INCLUDED' });
    await manager.post(`${order}/recalls/${recall.body.id}`).expect(409);
    // What else the repair needs is free as well.
    const extra = { kind: 'LABOUR', description: 'فك وتركيب', unitPrice: 500, recallId: recall.body.id };
    const added = await manager.post(`${order}/items`, extra).expect(201);
    expect(added.body.items[2].total).toBe(0);
    expect(await garage(listed)).toEqual([]);
    expect((await marketing.get('/recalls').expect(200)).body[0]).toMatchObject({ cars: 1, fixed: 1 });

    // Typed by mistake: taking it off opens the recall again.
    await manager.delete(`${order}/items/${fixed.body.items[1].id}`).expect(200);
    expect(await garage(listed)).toHaveLength(1);
    await marketing.put(`/recalls/${recall.body.id}/active`, { active: false }).expect(200);
    expect(await garage(listed)).toEqual([]);
  });
});

describe("the car's papers", () => {
  it('are mentioned a month and a week before they end', async () => {
    await switchOn('documents');
    const [month, week, far] = [await person(), await person(), await person()];
    const set = (who: typeof month, licence: number, insurance: number | null) =>
      who
        .put(`/me/vehicles/${who.vehicleId}/documents`, {
          licenceEndsOn: addDays(TODAY, licence),
          insuranceEndsOn: insurance === null ? null : addDays(TODAY, insurance),
        })
        .expect(200);
    const saved = await set(month, 30, null);
    expect(saved.body).toMatchObject({ licenceEndsOn: addDays(TODAY, 30), insuranceEndsOn: null });
    await set(week, 7, 25);
    await set(far, 31, -1);
    await month.put(`/me/vehicles/${week.vehicleId}/documents`, {
      licenceEndsOn: null,
      insuranceEndsOn: null,
    }).expect(404);
    const jobs = t.app.get(JobsService);
    await jobs.run();
    await jobs.run();
    expect(await noticesOf(month)).toMatchObject([
      { kind: 'DOCUMENT_ENDS', data: { document: 'LICENCE', endsOn: addDays(TODAY, 30) } },
    ]);
    expect(new Set((await noticesOf(week)).map((n) => n.data.document))).toEqual(
      new Set(['INSURANCE', 'LICENCE']),
    );
    expect(await noticesOf(far)).toEqual([]);

    // The dates were the seller's.
    await gm.post(`/vehicles/${week.vehicleId}/transfer`, { customerId: far.id }).expect(200);
    const cars = (await far.get('/me/vehicles').expect(200)).body;
    expect(cars.find((c: { id: string }) => c.id === week.vehicleId).licenceEndsOn).toBeNull();
  });
});

describe('profit and slow parts', () => {
  it('count what is left after costs, for those who may see costs', async () => {
    const supplier = await t.prisma.supplier.create({ data: { name: 'Supplier' } });
    const branch = await gm
      .post('/branches', { nameAr: 'الجنوب', nameEn: 'South', capacity: 5 })
      .expect(201);
    const south = branch.body.id as string;
    const store = await t.prisma.warehouse.findFirstOrThrow({ where: { branchId: south } });
    const part = async (sku: string, salePrice: number, unitCost: number) => {
      const { body } = await gm
        .post('/parts', { sku, nameAr: sku, nameEn: sku, salePrice, warrantyDays: 0, modelIds: [] })
        .expect(201);
      const items = [{ partId: body.id, quantity: 3, unitCost }];
      await gm.post('/stock/purchases', { supplierId: supplier.id, warehouseId: store.id, items }).expect(201);
      return body.id as string;
    };
    const pads = await part('PADS', 1000, 600);
    await part('DUST', 500, 200);

    const who = await person();
    const now = new Date();
    const booking = await t.prisma.booking.create({
      data: {
        customerId: who.id,
        vehicleId: who.vehicleId,
        branchId: south,
        startsAt: now,
        endsAt: addMinutes(now, 60),
        expectedTotal: 1200,
        services: { create: { serviceId, price: 1200, durationMinutes: 60 } },
      },
    });
    const { body } = await gm.post(`/bookings/${booking.id}/arrive`, { odometer: 21_000 }).expect(201);
    const order = `/work-orders/${body.workOrderId}`;
    await gm.post(`${order}/start`).expect(200);
    const added = await gm.post(`${order}/items`, { kind: 'PART', partId: pads }).expect(201);
    const itemId = added.body.items[1].id;
    await gm.post(`${order}/decisions`, { decisions: [{ itemId, approve: true }] }).expect(200);
    await gm.post(`/stock/requests/${itemId}/issue`, {}).expect((r) => {
      if (r.status >= 300) throw new Error(`Issue answered ${r.status} ${r.text}`);
    });
    await gm.post(`${order}/ready`).expect(200);
    const invoice = await gm.post(`${order}/invoice`, { discount: 200 }).expect(201);
    await gm
      .post(`/invoices/${invoice.body.id}/credit-notes`, { amount: 100, reason: 'تعويض' })
      .expect(200);

    const period = `from=${TODAY}&to=${TODAY}&branchId=${south}`;
    const report = (await gm.get(`/reports/profit?${period}`).expect(200)).body;
    expect(report.branches).toEqual([
      expect.objectContaining({
        partsSales: 1000,
        workSales: 1200,
        discounts: 200,
        vat: 0,
        credited: 100,
        partsCost: 600,
        profit: 1300,
      }),
    ]);
    expect(report.parts).toEqual([
      expect.objectContaining({ sku: 'PADS', quantity: 1, sales: 1000, cost: 600, profit: 400 }),
    ]);
    await manager.get(`/reports/profit?${period}`).expect(403);
    await desk.get('/reports/slow-parts').expect(403);

    // Ninety-one days later, as far as the shelf knows.
    const slow = async (days: number) =>
      (await gm.get(`/reports/slow-parts?days=${days}&branchId=${south}`).expect(200)).body;
    expect((await slow(1)).parts).toEqual([]);
    await t.prisma.$executeRaw`ALTER TABLE stock_movements DISABLE TRIGGER stock_movements_permanent`;
    await t.prisma.$executeRaw`UPDATE stock_movements SET created_at = now() - interval '91 days'
      WHERE part_id <> ${pads}::uuid OR kind <> 'ISSUE'`;
    await t.prisma.$executeRaw`ALTER TABLE stock_movements ENABLE TRIGGER stock_movements_permanent`;
    expect(await slow(90)).toMatchObject({
      count: 1,
      value: 600,
      parts: [{ sku: 'DUST', onHand: 3, lastOutAt: null }],
    });
    expect((await slow(120)).count).toBe(0);

    const pdf = await who.get(`/me/invoices/${invoice.body.id}/pdf`).expect(200);
    expect(pdf.headers['content-type']).toBe('application/pdf');
    expect(pdf.headers['content-disposition']).toContain(invoice.body.number);
    expect(Buffer.from(pdf.body).subarray(0, 5).toString()).toBe('%PDF-');
    await gm.get(`/invoices/${invoice.body.id}/pdf`).expect(200);
    await (await person()).get(`/me/invoices/${invoice.body.id}/pdf`).expect(404);
  });

  it('prints Arabic from the right with its numbers in order', () => {
    expect(visualRuns('ضمان 90 يوم', true).map((r) => r.text)).toEqual([' يوم', '90', 'ضمان ']);
    // Each bracket is turned around, so the pair still closes around 5W.
    expect(visualRuns('زيت (5W)', true).map((r) => r.text)).toEqual(['(', '5W', 'زيت )']);
  });
});
