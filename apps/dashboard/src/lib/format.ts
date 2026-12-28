/** The center's clock, whatever the clock of the computer says. */
const ZONE = 'Africa/Cairo';
/** Digits are always 0-9, the way prices and plates are read here. */
const LOCALE = 'ar-EG-u-nu-latn';

const formatter = (options: Intl.DateTimeFormatOptions) => {
  const format = new Intl.DateTimeFormat(LOCALE, { timeZone: ZONE, ...options });
  return (value: string | Date) => format.format(new Date(value));
};
export const formatDay = formatter({ weekday: 'long', day: 'numeric', month: 'long' });
export const formatDate = formatter({ day: 'numeric', month: 'long', year: 'numeric' });
export const formatTime = formatter({ hour: 'numeric', minute: '2-digit' });
export const formatMoment = formatter({
  day: 'numeric',
  month: 'short',
  hour: 'numeric',
  minute: '2-digit',
});

const numbers = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
export const formatNumber = (value: number): string => numbers.format(value);
/** Isolated, so that a minus stays before its number inside Arabic text. */
export const formatMoney = (value: number): string => `\u2066${numbers.format(value)}\u2069 ج.م`;

const parts = new Intl.DateTimeFormat('en-CA', {
  timeZone: ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});
const read = (value: string | Date) =>
  Object.fromEntries(parts.formatToParts(new Date(value)).map((p) => [p.type, p.value]));

/** 2026-12-28 */
export const localDay = (value: string | Date = new Date()): string => {
  const { year, month, day } = read(value);
  return `${year}-${month}-${day}`;
};
/** Minutes since midnight in the center. */
export const localMinute = (value: string | Date = new Date()): number => {
  const { hour, minute } = read(value);
  return Number(hour) * 60 + Number(minute);
};
export const addDays = (day: string, count: number): string =>
  new Date(Date.parse(`${day}T00:00:00Z`) + count * 86_400_000).toISOString().slice(0, 10);
/** 0 = Sunday */
export const weekdayOf = (day: string): number => new Date(`${day}T00:00:00Z`).getUTCDay();
/** Noon, so that no time zone moves it to another day. */
export const dayToDate = (day: string): Date => new Date(`${day}T12:00:00Z`);

export const formatMinute = (minute: number): string => {
  const hour = Math.floor(minute / 60) % 24;
  const rest = String(minute % 60).padStart(2, '0');
  return `${hour % 12 || 12}:${rest} ${hour < 12 ? 'ص' : 'م'}`;
};
/** For an input of type time: 09:00 and back. */
export const toClock = (minute: number): string =>
  `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
export const fromClock = (clock: string): number => {
  const [hour = 0, minute = 0] = clock.split(':').map(Number);
  return hour * 60 + minute;
};

/** Arabic keyboards type other digits. */
export const latinDigits = (value: string): string =>
  value.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/٫/g, '.');

/** +201012345678 as people here write it: 01012345678 */
export const formatPhone = (phone: string | null): string => phone?.replace(/^\+20/, '0') ?? '';
