import { daySlots, type DayPlan } from '../src/bookings/slots.js';
import { priceFor } from '../src/catalog/prices.js';
import { normalizeChassis, normalizeEngine, normalizePlate } from '../src/common/contacts.js';
import { atLocal, localDay, weekdayOf } from '../src/common/time.js';
import { Prisma } from '../src/generated/prisma/client.js';

const DAY = '2026-12-01';
const at = (hour: number) => atLocal(DAY, hour * 60);
const taken = (from: number, to: number) => ({ startsAt: at(from), endsAt: at(to) });

const free = (plan: Partial<DayPlan>) =>
  daySlots({
    open: taken(9, 12),
    capacity: 1,
    taken: [],
    durationMinutes: 60,
    notBefore: new Date(0),
    ...plan,
  })
    .filter((s) => s.available)
    .map((s) => (s.startsAt.getTime() - at(0).getTime()) / 3_600_000);

describe('free times', () => {
  it('offers only times that end before closing', () => {
    expect(free({})).toEqual([9, 9.5, 10, 10.5, 11]);
    expect(free({ durationMinutes: 150 })).toEqual([9, 9.5]);
  });

  it('counts the cars that are in at the same moment, not all of the day', () => {
    // Two cars one after the other leave a place in a branch for two.
    const day = [taken(9, 10), taken(10, 11)];
    expect(free({ capacity: 2, taken: day, durationMinutes: 180 })).toEqual([9]);
    expect(free({ capacity: 1, taken: day })).toEqual([11]);
    expect(free({ capacity: 2, taken: [taken(9, 11), taken(10, 12)], durationMinutes: 120 })).toEqual([]);
  });

  it('gives a job longer than the day the whole day', () => {
    expect(free({ durationMinutes: 3000 })).toEqual([9]);
    expect(free({ durationMinutes: 3000, taken: [taken(11, 12)] })).toEqual([]);
  });

  it('leaves out times that have passed', () => {
    expect(free({ notBefore: at(10.25) })).toEqual([10.5, 11]);
  });
});

describe('time in Cairo', () => {
  it('follows summer time', () => {
    expect(atLocal('2026-07-01', 540).toISOString()).toBe('2026-07-01T06:00:00.000Z');
    expect(atLocal('2026-12-01', 540).toISOString()).toBe('2026-12-01T07:00:00.000Z');
    // The clocks go forward on 24 April 2026 and back on 30 October.
    expect(atLocal('2026-04-24', 540).toISOString()).toBe('2026-04-24T06:00:00.000Z');
    expect(atLocal('2026-04-23', 540).toISOString()).toBe('2026-04-23T07:00:00.000Z');
    expect(atLocal('2026-10-30', 540).toISOString()).toBe('2026-10-30T07:00:00.000Z');
  });

  it('knows which day it is after midnight', () => {
    expect(localDay(new Date('2026-12-01T21:59:00Z'))).toBe('2026-12-01');
    expect(localDay(new Date('2026-12-01T22:00:00Z'))).toBe('2026-12-02');
    expect(weekdayOf('2026-12-04')).toBe(5);
  });
});

it('picks the most specific price', () => {
  const row = (modelId: string | null, branchId: string | null, price: number) => ({
    modelId,
    branchId,
    price: new Prisma.Decimal(price),
  });
  const prices = [row(null, null, 1), row(null, 'b', 2), row('m', null, 3), row('m', 'b', 4)];
  const price = (rows: typeof prices, model: string | null, branch: string | null) =>
    priceFor(rows, model, branch)?.toNumber();
  expect(price(prices, 'm', 'b')).toBe(4);
  expect(price(prices.slice(0, 3), 'm', 'b')).toBe(3);
  expect(price(prices, 'other', 'b')).toBe(2);
  expect(price(prices, 'other', 'other')).toBe(1);
  expect(price([], 'm', 'b')).toBeUndefined();
});

it('reads numbers the way people type them', () => {
  expect(normalizeChassis('kmh-dh41e o8u 123456')).toBe('KMHDH41E08U123456');
  expect(normalizeChassis('١٢٣٤٥٦٧')).toBe('1234567');
  expect(normalizeChassis('12')).toBeNull();
  expect(normalizeEngine('g4lc-118204')).toBe('G4LC118204');
  expect(normalizePlate(' س ط  ر ٤٨٢١ ')).toBe('س ط ر 4821');
});
