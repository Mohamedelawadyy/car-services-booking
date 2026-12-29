import { addDays, fromDateColumn, localDay, toDateColumn } from '../common/time.js';

/** Remind this long before, so there is time to book. Each center sets it. */
export interface Ahead {
  remindBeforeKm: number;
  remindBeforeDays: number;
}

export interface Rule {
  everyKm: number | null;
  everyMonths: number | null;
}

export interface LastDone {
  day: string;
  odometer: number;
}

export interface Due {
  /** null when only the other one counts. */
  onDay: string | null;
  atOdometer: number | null;
  /** Due now, or soon enough to book it. */
  soon: boolean;
}

/**
 * Whichever comes first, the distance or the date. A car that never had the
 * service here is due at the next round distance, because nobody knows the date.
 */
export function dueFor(
  rule: Rule,
  last: LastDone | null,
  odometer: number,
  today: string,
  { remindBeforeKm, remindBeforeDays }: Ahead,
): Due {
  const { everyKm, everyMonths } = rule;
  const atOdometer =
    everyKm === null
      ? null
      : last
        ? last.odometer + everyKm
        : (Math.floor(odometer / everyKm) + 1) * everyKm;
  const onDay = everyMonths !== null && last ? addMonths(last.day, everyMonths) : null;
  return {
    onDay,
    atOdometer,
    soon:
      (atOdometer !== null && atOdometer - odometer <= remindBeforeKm) ||
      (onDay !== null && onDay <= addDays(today, remindBeforeDays)),
  };
}

/** 31 August plus six months is the last day of February, not in March. */
export function addMonths(day: string, months: number): string {
  const date = toDateColumn(day);
  const dayOfMonth = date.getUTCDate();
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + months + 1, 0);
  date.setUTCDate(Math.min(dayOfMonth, date.getUTCDate()));
  return fromDateColumn(date);
}

export const today = (): string => localDay(new Date());
