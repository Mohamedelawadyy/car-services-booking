import type { Recall } from '@/lib/types';

export const recallCars = (recall: Recall): string => {
  const { yearFrom, yearTo } = recall;
  const years =
    yearFrom && yearFrom === yearTo
      ? ` ${yearFrom}`
      : yearFrom && yearTo
        ? ` من ${yearFrom} لحد ${yearTo}`
        : yearFrom
          ? ` من ${yearFrom}`
          : yearTo
            ? ` لحد ${yearTo}`
            : '';
  const cars = recall.models.map((m) => `${m.make} ${m.name}`).join('، ') + years;
  return recall.chassisNumbers ? `${cars} (${recall.chassisNumbers} رقم شاسيه)` : cars;
};

export const recallState = (recall: Recall) =>
  recall.active ? (['مفتوح', 'warn'] as const) : (['مقفول', 'quiet'] as const);
