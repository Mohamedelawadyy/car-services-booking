import { z } from 'zod';
import { addDays, atLocal, localDay, toDateColumn } from '../common/time.js';
import { type CallOutcome, Prisma } from '../generated/prisma/client.js';
import type { Db } from '../prisma/client.js';
import type { DueService } from '../vehicles/due.service.js';

const days = z.number().int().min(1).max(3650).optional();
const count = z.number().int().min(0).max(10_000_000).optional();
const ids = z.array(z.uuid()).max(200).optional();

/** Every filter narrows the list. An empty audience is every customer. */
export const audienceSchema = z.strictObject({
  // The car
  modelIds: ids,
  yearFrom: count,
  yearTo: count,
  odometerFrom: count,
  odometerTo: count,
  /** A regular service is due by the distance or the date. */
  serviceDue: z.boolean().optional(),
  /** A warranty of ours ends within this many days. */
  warrantyEndsWithin: days,
  // Their visits
  /** Came to one of these branches at least once. */
  branchIds: ids,
  visitsFrom: count,
  visitsTo: count,
  /** Last here at least this many days ago. */
  lastVisitFrom: days,
  /** Last here within this many days. */
  lastVisitTo: days,
  didServiceId: z.uuid().optional(),
  notServiceId: z.uuid().optional(),
  /** Turned work down in the last year. */
  declined: z.boolean().optional(),
  // The customer
  joinedWithin: days,
  spentFrom: count,
  spentTo: count,
  /** Of the last rating. */
  starsFrom: z.number().int().min(1).max(5).optional(),
  starsTo: z.number().int().min(1).max(5).optional(),
  /** Nobody called them for this many days. */
  notCalledFor: days,
  /** Leaves out whoever has an appointment or a car inside. */
  skipBooked: z.boolean().optional(),
});
export type Audience = z.output<typeof audienceSchema>;

interface Row {
  customerId: string;
  name: string | null;
  phone: string | null;
  agreed: boolean;
  inApp: boolean;
  lastMessageAt: Date | null;
  spent: number;
  stars: number | null;
  vehicleId: string | null;
  modelId: string | null;
  plate: string | null;
  year: number | null;
  odometer: number | null;
  model: string | null;
  visits: number;
  lastVisitAt: Date | null;
  callAt: Date | null;
  callOutcome: CallOutcome | null;
  callNote: string | null;
  callBy: string | null;
}

export interface Person {
  id: string;
  name: string | null;
  phone: string | null;
  /** To getting offers. */
  agreed: boolean;
  /** Signed in to the app, so a message there is seen. */
  inApp: boolean;
  lastMessageAt: Date | null;
  spent: number;
  stars: number | null;
  /** The cars that match, not all they have. */
  cars: {
    id: string;
    plate: string;
    model: string;
    year: number;
    odometer: number;
    visits: number;
    lastVisitAt: Date | null;
  }[];
  lastCall: { at: Date; outcome: CallOutcome; note: string; by: string } | null;
}

const uuids = (list: readonly string[]) => Prisma.sql`${list}::uuid[]`;

/** Those who match, whoever was away longest first. */
export async function findPeople(db: Db, due: DueService, audience: Audience): Promise<Person[]> {
  const a = audience;
  const today = localDay(new Date());
  const daysAgo = (n: number) => atLocal(addDays(today, -n), 0);
  const where: Prisma.Sql[] = [Prisma.sql`c.deleted_at IS NULL`];
  const add = <T>(value: T | undefined, sql: (value: T) => Prisma.Sql) => {
    if (value !== undefined) where.push(sql(value));
  };
  const some = (list: string[] | undefined) => (list?.length ? list : undefined);
  /** Work that was agreed on and finished, on this car or, without one, for this customer. */
  const doneService = (serviceId: string) => Prisma.sql`EXISTS (
    SELECT 1 FROM bookings b JOIN work_orders w ON w.booking_id = b.id
      JOIN work_order_items i ON i.work_order_id = w.id
    WHERE b.customer_id = c.id AND (v.id IS NULL OR b.vehicle_id = v.id) AND b.status = 'DELIVERED'
      AND i.service_id = ${serviceId}::uuid AND i.approval IN ('INCLUDED', 'APPROVED'))`;

  add(some(a.modelIds), (v) => Prisma.sql`v.model_id = ANY(${uuids(v)})`);
  add(a.yearFrom, (v) => Prisma.sql`v.year >= ${v}`);
  add(a.yearTo, (v) => Prisma.sql`v.year <= ${v}`);
  add(a.odometerFrom, (v) => Prisma.sql`v.odometer >= ${v}`);
  add(a.odometerTo, (v) => Prisma.sql`v.odometer <= ${v}`);
  add(
    a.warrantyEndsWithin,
    (v) => Prisma.sql`EXISTS (SELECT 1 FROM warranties g WHERE g.vehicle_id = v.id
      AND g.ends_on BETWEEN ${toDateColumn(today)} AND ${toDateColumn(addDays(today, v))})`,
  );
  add(
    some(a.branchIds),
    (v) => Prisma.sql`EXISTS (SELECT 1 FROM bookings b WHERE b.customer_id = c.id
      AND (v.id IS NULL OR b.vehicle_id = v.id) AND b.status = 'DELIVERED' AND b.branch_id = ANY(${uuids(v)}))`,
  );
  add(a.visitsFrom, (v) => Prisma.sql`x.visits >= ${v}`);
  add(a.visitsTo, (v) => Prisma.sql`x.visits <= ${v}`);
  add(a.lastVisitFrom, (v) => Prisma.sql`x.last_at < ${daysAgo(v - 1)}`);
  add(a.lastVisitTo, (v) => Prisma.sql`x.last_at >= ${daysAgo(v)}`);
  add(a.didServiceId, doneService);
  add(a.notServiceId, (v) => Prisma.sql`NOT ${doneService(v)}`);
  if (a.declined) {
    where.push(Prisma.sql`EXISTS (
      SELECT 1 FROM bookings b JOIN work_orders w ON w.booking_id = b.id
        JOIN work_order_items i ON i.work_order_id = w.id
      WHERE b.customer_id = c.id AND b.vehicle_id = v.id AND i.approval = 'REJECTED'
        AND i.decided_at >= ${daysAgo(365)} AND NOT (${doneSince}))`);
  }
  add(a.joinedWithin, (v) => Prisma.sql`c.created_at >= ${daysAgo(v)}`);
  add(a.spentFrom, (v) => Prisma.sql`m.spent >= ${v}`);
  add(a.spentTo, (v) => Prisma.sql`m.spent <= ${v}`);
  add(a.starsFrom, (v) => Prisma.sql`r.stars >= ${v}`);
  add(a.starsTo, (v) => Prisma.sql`r.stars <= ${v}`);
  add(a.notCalledFor, (v) => Prisma.sql`(l.created_at IS NULL OR l.created_at < ${daysAgo(v - 1)})`);
  if (a.skipBooked) {
    where.push(Prisma.sql`NOT EXISTS (SELECT 1 FROM bookings b WHERE b.customer_id = c.id
      AND b.status IN ('CONFIRMED', 'ARRIVED', 'IN_SERVICE', 'AWAITING_APPROVAL', 'READY'))`);
  }

  let rows = await db.$queryRaw<Row[]>`
    SELECT c.id AS "customerId", c.name, c.phone, c.marketing_at IS NOT NULL AS agreed,
      EXISTS (SELECT 1 FROM sessions s WHERE s.customer_id = c.id AND s.revoked_at IS NULL
        AND s.expires_at > now()) AS "inApp",
      (SELECT max(sent_at) FROM campaign_recipients WHERE customer_id = c.id) AS "lastMessageAt",
      m.spent, r.stars, v.id AS "vehicleId", v.model_id AS "modelId", v.plate, v.year, v.odometer,
      k.make || ' ' || k.name AS model, x.visits, x.last_at AS "lastVisitAt",
      l.created_at AS "callAt", l.outcome AS "callOutcome", l.note AS "callNote", l.by AS "callBy"
    FROM customers c
      LEFT JOIN vehicle_owners o ON o.customer_id = c.id AND o."to" IS NULL
      LEFT JOIN vehicles v ON v.id = o.vehicle_id
      LEFT JOIN car_models k ON k.id = v.model_id
      CROSS JOIN LATERAL (
        SELECT count(*)::int AS visits, max(w.delivered_at) AS last_at
        FROM bookings b JOIN work_orders w ON w.booking_id = b.id
        WHERE b.customer_id = c.id AND (v.id IS NULL OR b.vehicle_id = v.id) AND b.status = 'DELIVERED'
      ) x
      CROSS JOIN LATERAL (
        SELECT (coalesce(sum(i.total), 0) - coalesce(sum(
          (SELECT sum(n.amount) FROM credit_notes n WHERE n.invoice_id = i.id)), 0))::float AS spent
        FROM invoices i WHERE i.customer_id = c.id
      ) m
      LEFT JOIN LATERAL (
        SELECT stars FROM ratings WHERE customer_id = c.id ORDER BY created_at DESC LIMIT 1
      ) r ON true
      LEFT JOIN LATERAL (
        SELECT q.created_at, q.outcome, q.note, s.name AS by
        FROM customer_calls q JOIN staff s ON s.id = q.staff_id
        WHERE q.customer_id = c.id ORDER BY q.created_at DESC LIMIT 1
      ) l ON true
    WHERE ${Prisma.join(where, ' AND ')}
    ORDER BY x.last_at ASC NULLS LAST, c.id, v.id`;

  if (a.serviceDue) {
    const cars = rows.flatMap(({ vehicleId, modelId, odometer }) =>
      vehicleId && modelId ? [{ id: vehicleId, modelId, odometer: odometer ?? 0 }] : [],
    );
    const next = await due.forCars(cars, db);
    rows = rows.filter((r) => r.vehicleId && next.get(r.vehicleId)?.some((d) => d.soon));
  }

  const people = new Map<string, Person>();
  for (const row of rows) {
    const known = people.get(row.customerId);
    const person: Person = known ?? {
      id: row.customerId,
      name: row.name,
      phone: row.phone,
      agreed: row.agreed,
      inApp: row.inApp,
      lastMessageAt: row.lastMessageAt,
      spent: row.spent,
      stars: row.stars,
      cars: [],
      lastCall:
        row.callAt && row.callOutcome
          ? { at: row.callAt, outcome: row.callOutcome, note: row.callNote ?? '', by: row.callBy ?? '' }
          : null,
    };
    if (!known) people.set(person.id, person);
    if (row.vehicleId) {
      person.cars.push({
        id: row.vehicleId,
        plate: row.plate ?? '',
        model: row.model ?? '',
        year: row.year ?? 0,
        odometer: row.odometer ?? 0,
        visits: row.visits,
        lastVisitAt: row.lastVisitAt,
      });
    }
  }
  return [...people.values()];
}

/** The same part or service was done on the car `b` after item `i` was refused. */
export const doneSince = Prisma.sql`EXISTS (
  SELECT 1 FROM bookings b2 JOIN work_orders w2 ON w2.booking_id = b2.id
    JOIN work_order_items i2 ON i2.work_order_id = w2.id
  WHERE b2.vehicle_id = b.vehicle_id AND i2.id <> i.id AND i2.approval IN ('INCLUDED', 'APPROVED')
    AND coalesce(i2.decided_at, i2.created_at) > i.decided_at
    AND (i2.service_id = i.service_id OR i2.part_id = i.part_id))`;
