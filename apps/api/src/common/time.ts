import { z } from 'zod';

/** Opening hours and days are in the center's own time, summer time included. */
export const TIME_ZONE = 'Africa/Cairo';
const MINUTE_MS = 60_000;

const parts = new Intl.DateTimeFormat('en-CA', {
  timeZone: TIME_ZONE,
  hourCycle: 'h23',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
});

/** What the clock on the wall shows, written as if it were UTC. */
function wallClock(instant: number): number {
  const p = Object.fromEntries(parts.formatToParts(instant).map((x) => [x.type, x.value]));
  return Date.parse(`${p['year']}-${p['month']}-${p['day']}T${p['hour']}:${p['minute']}:${p['second']}Z`);
}

/** The local day of an instant, as YYYY-MM-DD. */
export const localDay = (instant: Date): string =>
  new Date(wallClock(Math.floor(instant.getTime() / 1000) * 1000)).toISOString().slice(0, 10);

/** The instant of a local day and minute (540 = 9:00 on the wall). */
export function atLocal(day: string, minute: number): Date {
  const wall = Date.parse(`${day}T00:00:00Z`) + minute * MINUTE_MS;
  // The second pass corrects a day on which the clocks change.
  let instant = wall;
  for (let i = 0; i < 2; i++) instant = wall - (wallClock(instant) - instant);
  return new Date(instant);
}

/** 0 = Sunday ... 6 = Saturday */
export const weekdayOf = (day: string): number => new Date(`${day}T00:00:00Z`).getUTCDay();

export const addMinutes = (instant: Date, minutes: number): Date =>
  new Date(instant.getTime() + minutes * MINUTE_MS);

export const addDays = (day: string, days: number): string =>
  new Date(Date.parse(`${day}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

/** For columns that hold a day without a time. */
export const toDateColumn = (day: string): Date => new Date(`${day}T00:00:00Z`);
export const fromDateColumn = (date: Date): string => date.toISOString().slice(0, 10);

export const daySchema = z.iso.date();
