'use client';

import { query } from '@/lib/api';
import { addDays, formatTime, localDay } from '@/lib/format';
import type { Slot } from '@/lib/types';
import { useApi } from '@/lib/use-api';
import { Empty, Field, Loaded } from '@/ui/kit';

/** A day and one of its free times. */
export function SlotPicker({
  branchId,
  serviceIds,
  day,
  onDay,
  value,
  onChange,
}: {
  branchId: string;
  serviceIds: string[];
  day: string;
  onDay: (day: string) => void;
  value: string | null;
  onChange: (startsAt: string) => void;
}) {
  const slots = useApi<Slot[]>(
    `/bookings/slots${query({ branchId, day, serviceIds: serviceIds.join(',') })}`,
  );
  return (
    <div className="stack">
      <Field
        label="اليوم"
        type="date"
        value={day}
        min={localDay()}
        max={addDays(localDay(), 60)}
        onChange={(event) => event.target.value && onDay(event.target.value)}
      />
      <Loaded from={slots}>
        {(list) =>
          list.length ? (
            <div className="slots" role="group" aria-label="الساعة">
              {list.map((slot) => (
                <button
                  key={slot.startsAt}
                  type="button"
                  disabled={!slot.available}
                  aria-pressed={slot.startsAt === value}
                  onClick={() => onChange(slot.startsAt)}
                >
                  {formatTime(slot.startsAt)}
                </button>
              ))}
            </div>
          ) : (
            <Empty>الفرع قافل أو مفيش وقت فاضي في اليوم ده.</Empty>
          )
        }
      </Loaded>
    </div>
  );
}
