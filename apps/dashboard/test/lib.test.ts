import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { clean, describeAudience } from '@/lib/audience';
import { lanes, span } from '@/lib/board';
import { toCsv } from '@/lib/csv';
import {
  addDays,
  formatMinute,
  fromClock,
  latinDigits,
  localDay,
  localMinute,
  toClock,
  weekdayOf,
} from '@/lib/format';
import { errorText } from '@/lib/texts';
import type { Booking } from '@/lib/types';

const booking = (id: string, startsAt: string, endsAt: string) =>
  ({ id, startsAt, endsAt }) as Booking;

describe('the board', () => {
  it('puts cars that overlap in different bays and reuses a free one', () => {
    const rows = lanes(
      [
        booking('late', '2026-12-28T10:00:00Z', '2026-12-28T11:00:00Z'),
        booking('a', '2026-12-28T07:00:00Z', '2026-12-28T09:00:00Z'),
        booking('b', '2026-12-28T08:00:00Z', '2026-12-28T10:00:00Z'),
      ],
      2,
    );
    expect(rows.map((row) => row.map((p) => p.booking.id))).toEqual([['a', 'late'], ['b']]);
  });

  it('never hides a car when the branch now has fewer bays', () => {
    const same = ['2026-12-28T07:00:00Z', '2026-12-28T09:00:00Z'] as const;
    expect(lanes([booking('a', ...same), booking('b', ...same)], 1)).toHaveLength(2);
  });

  it('draws the opening hours and any booking outside them', () => {
    const [row = []] = lanes([booking('a', '2026-12-28T15:30:00Z', '2026-12-28T16:15:00Z')], 1);
    // 17:30 to 18:15 in Cairo
    expect(span({ opensMinute: 540, closesMinute: 1020 }, row)).toEqual({ from: 540, to: 1140 });
  });
});

describe('days and hours', () => {
  it("uses the center's clock, not the computer's", () => {
    expect(localDay('2026-12-28T22:30:00Z')).toBe('2026-12-29');
    expect(localMinute('2026-12-28T22:30:00Z')).toBe(30);
    // Summer time
    expect(localMinute('2026-07-01T07:00:00Z')).toBe(600);
  });

  it('counts days over a month and a clock change', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-04-24', 1)).toBe('2026-04-25');
    expect(weekdayOf('2026-12-28')).toBe(1);
  });

  it('writes and reads hours', () => {
    expect(formatMinute(0)).toBe('12:00 ص');
    expect(formatMinute(750)).toBe('12:30 م');
    expect(fromClock(toClock(545))).toBe(545);
  });
});

it('reads digits from an Arabic keyboard', () => {
  expect(latinDigits('١٢٣٫٥')).toBe('123.5');
});

it('keeps commas and quotes in a CSV and disarms formulas', () => {
  expect(toCsv([['فرع "أ", 1', 5, '=HYPERLINK("x")']])).toBe(
    '\uFEFF"فرع ""أ"", 1",5,"\'=HYPERLINK(""x"")"',
  );
});

/** A new refusal in the API must not reach people as a vague text. */
it('explains every refusal that staff can meet', () => {
  // Only the customer app meets these.
  const customerOnly = [
    'already_rated',
    'car_has_bookings',
    'car_verified',
    'contact_in_use',
    'contact_not_proved',
    'not_delivered',
    'price_changed',
    'proof_expired',
    'retry_refresh',
    'sign_in_not_ready',
  ];
  const api = path.resolve(import.meta.dirname, '../../api/src');
  const codes = new Set<string>();
  for (const file of readdirSync(api, { recursive: true, encoding: 'utf8' })) {
    if (!file.endsWith('.ts') || file.startsWith('generated')) continue;
    const text = readFileSync(path.join(api, file), 'utf8');
    const refusals =
      /\b(?:badRequest|conflict|forbidden|tooMany|unauthorized|unavailable)\(\s*'([a-z_]+)'/g;
    for (const match of text.matchAll(refusals)) codes.add(match[1]!);
  }
  expect(codes.size).toBeGreaterThan(40);
  const vague = errorText('no such code');
  const missing = [...codes].filter((c) => errorText(c) === vague && !customerOnly.includes(c));
  expect(missing).toEqual([]);
});

it('says in words who a campaign goes to', () => {
  const names = {
    models: new Map([['m1', 'Demo SUV']]),
    branches: new Map([['b1', 'فرع مدينة نصر']]),
    services: new Map([['s1', 'تغيير زيت']]),
  };
  expect(
    describeAudience(
      { modelIds: ['m1'], lastVisitFrom: 180, visitsFrom: 1, visitsTo: 1, skipBooked: true },
      names,
    ),
  ).toEqual(['عربيته Demo SUV', 'عدد زياراته 1', 'ما جاش من 6 شهور', 'مش حاجز دلوقتي']);
  expect(describeAudience({ notServiceId: 's1', spentFrom: 5000 }, names)).toEqual([
    'عمره ما عمل تغيير زيت',
    expect.stringContaining('أو أكتر'),
  ]);
  expect(describeAudience({}, names)).toEqual([]);
  expect(clean({ modelIds: [], declined: false, starsTo: undefined, visitsTo: 0 })).toEqual({
    visitsTo: 0,
  });
});
