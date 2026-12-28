import { localMinute } from './format';
import type { Booking } from './types';

export interface Placed {
  booking: Booking;
  /** Minutes since midnight. */
  from: number;
  to: number;
}

/** Puts every booking in the first bay that is free at its time. */
export function lanes(bookings: Booking[], capacity: number): Placed[][] {
  const result: Placed[][] = Array.from({ length: capacity }, () => []);
  const placed = bookings
    .map((booking) => ({
      booking,
      from: localMinute(booking.startsAt),
      to: localMinute(booking.endsAt),
    }))
    .sort((a, b) => a.from - b.from);
  for (const item of placed) {
    const free = result.find((lane) => (lane.at(-1)?.to ?? 0) <= item.from);
    if (free) free.push(item);
    // Fewer bays than when it was booked: an extra line, never a hidden car.
    else result.push([item]);
  }
  return result;
}

/** The hours to draw: the opening hours, and any booking outside them. */
export function span(
  hours: { opensMinute: number; closesMinute: number } | undefined,
  placed: Placed[],
): { from: number; to: number } {
  const from = Math.min(hours?.opensMinute ?? 9 * 60, ...placed.map((p) => p.from));
  const to = Math.max(hours?.closesMinute ?? 17 * 60, ...placed.map((p) => p.to));
  return { from: Math.floor(from / 60) * 60, to: Math.ceil(to / 60) * 60 };
}
