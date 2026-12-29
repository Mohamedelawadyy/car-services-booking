import { formatMoney, formatNumber } from './format';
import type { Audience } from './types';

/** Ready-made lists, and the start of a list of one's own. */
export const presets: [string, Audience][] = [
  ['ما جوش من 6 شهور', { lastVisitFrom: 180, skipBooked: true }],
  ['قرب ميعاد صيانتهم', { serviceDue: true, skipBooked: true }],
  ['جم مرة واحدة وما رجعوش', { visitsFrom: 1, visitsTo: 1, lastVisitFrom: 90, skipBooked: true }],
  ['سجلوا وما جوش خالص', { visitsTo: 0, skipBooked: true }],
  ['رفضوا شغل محتاجينه', { declined: true, skipBooked: true }],
  ['ضمانهم قرب يخلص', { warrantyEndsWithin: 30 }],
  ['أكتر ناس بتصرف', { spentFrom: 10_000 }],
  ['آخر تقييم ليهم ضعيف', { starsTo: 2 }],
  ['كل العملاء', {}],
];

/** The periods to choose from, in days. */
export const periods: [number, string][] = [
  [7, 'أسبوع'],
  [30, 'شهر'],
  [60, 'شهرين'],
  [90, '3 شهور'],
  [180, '6 شهور'],
  [270, '9 شهور'],
  [365, 'سنة'],
  [730, 'سنتين'],
];
const period = (days: number): string =>
  periods.find(([value]) => value === days)?.[1] ?? `${days} يوم`;

interface Names {
  models: Map<string, string>;
  branches: Map<string, string>;
  services: Map<string, string>;
}

const range = (from: number | undefined, to: number | undefined, show: (n: number) => string) =>
  from !== undefined && to !== undefined
    ? from === to
      ? show(from)
      : `من ${show(from)} لحد ${show(to)}`
    : from !== undefined
      ? `${show(from)} أو أكتر`
      : to !== undefined
        ? `${show(to)} أو أقل`
        : null;

/** Says in words who a list is, so that nobody has to read the filters again. */
export function describeAudience(a: Audience, names: Names): string[] {
  const list = (ids: string[] | undefined, from: Map<string, string>) =>
    ids?.length ? ids.map((id) => from.get(id) ?? 'اتشال').join(' أو ') : null;
  const add = (name: string, value: string | null) => (value === null ? [] : [`${name} ${value}`]);
  return [
    ...add('عربيته', list(a.modelIds, names.models)),
    ...add('سنة الصنع', range(a.yearFrom, a.yearTo, String)),
    ...add(
      'العداد',
      range(a.odometerFrom, a.odometerTo, (n) => `${formatNumber(n)} كم`),
    ),
    ...(a.serviceDue ? ['ميعاد صيانته قرب'] : []),
    ...add('ضمانه بيخلص خلال', a.warrantyEndsWithin ? period(a.warrantyEndsWithin) : null),
    ...add('جه', list(a.branchIds, names.branches)),
    ...add('عدد زياراته', range(a.visitsFrom, a.visitsTo, String)),
    ...add('ما جاش من', a.lastVisitFrom ? period(a.lastVisitFrom) : null),
    ...add('جه خلال آخر', a.lastVisitTo ? period(a.lastVisitTo) : null),
    ...add('عمل', a.didServiceId ? (names.services.get(a.didServiceId) ?? 'خدمة اتشالت') : null),
    ...add(
      'عمره ما عمل',
      a.notServiceId ? (names.services.get(a.notServiceId) ?? 'خدمة اتشالت') : null,
    ),
    ...(a.declined ? ['رفض شغل في آخر سنة'] : []),
    ...add('سجل خلال آخر', a.joinedWithin ? period(a.joinedWithin) : null),
    ...add('صرف', range(a.spentFrom, a.spentTo, formatMoney)),
    ...add(
      'آخر تقييم',
      range(a.starsFrom, a.starsTo, (n) => `${n} من 5`),
    ),
    ...add('محدش كلمه من', a.notCalledFor ? period(a.notCalledFor) : null),
    ...(a.skipBooked ? ['مش حاجز دلوقتي'] : []),
  ];
}

/** Without the filters that say nothing, so two equal lists look the same. */
export const clean = (audience: Audience): Audience =>
  Object.fromEntries(
    Object.entries(audience).filter(
      ([, value]) =>
        value !== undefined && value !== false && !(Array.isArray(value) && value.length === 0),
    ),
  );
