import { addMinutes } from '../common/time.js';

export const SLOT_MINUTES = 30;

export interface Span {
  startsAt: Date;
  endsAt: Date;
}

export interface Slot {
  startsAt: Date;
  available: boolean;
}

export interface DayPlan {
  /** When the branch opens and closes on that day. */
  open: Span;
  /** How many cars it works on at the same time. */
  capacity: number;
  /** Cars already booked. */
  taken: readonly Span[];
  durationMinutes: number;
  /** Earlier times are not offered at all. */
  notBefore: Date;
}

/** A job longer than the working day takes the whole of its first day. */
export const spanFrom = (startsAt: Date, open: Span, durationMinutes: number): Span => {
  const whole = (open.endsAt.getTime() - open.startsAt.getTime()) / 60_000;
  return { startsAt, endsAt: addMinutes(startsAt, Math.min(durationMinutes, whole)) };
};

/** Every start time of the day, and whether a place is left for the whole job. */
export function daySlots(plan: DayPlan): Slot[] {
  const slots: Slot[] = [];
  for (let at = plan.open.startsAt; ; at = addMinutes(at, SLOT_MINUTES)) {
    const span = spanFrom(at, plan.open, plan.durationMinutes);
    if (span.endsAt > plan.open.endsAt) return slots;
    if (at >= plan.notBefore) {
      slots.push({ startsAt: at, available: busiest(plan.taken, span) < plan.capacity });
    }
  }
}

/** The most cars that are in at one moment of the span. */
function busiest(taken: readonly Span[], span: Span): number {
  const overlapping = taken.filter((t) => t.startsAt < span.endsAt && t.endsAt > span.startsAt);
  // The number can only go up when a car comes in, so those moments are enough.
  const moments = [
    span.startsAt,
    ...overlapping.map((t) => t.startsAt).filter((t) => t > span.startsAt),
  ];
  return Math.max(
    ...moments.map((m) => overlapping.filter((t) => t.startsAt <= m && t.endsAt > m).length),
  );
}
