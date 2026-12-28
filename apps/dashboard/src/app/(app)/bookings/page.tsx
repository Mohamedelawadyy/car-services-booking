'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { query } from '@/lib/api';
import { lanes, span } from '@/lib/board';
import {
  addDays,
  dayToDate,
  formatDay,
  formatMinute,
  formatTime,
  localDay,
  localMinute,
  weekdayOf,
} from '@/lib/format';
import { useSession } from '@/lib/session-context';
import { bookingStatus } from '@/lib/texts';
import type { Booking, ManagedBranch } from '@/lib/types';
import { useApi } from '@/lib/use-api';
import { BranchSelect } from '@/ui/branch-select';
import { Code, Empty, Loaded, Page, Tag } from '@/ui/kit';
import { BookingDialog } from './booking-dialog';

export default function Bookings() {
  const { branch, can } = useSession();
  const asked = useSearchParams().get('day');
  const [day, setDay] = useState(asked ?? localDay());
  const [openId, setOpenId] = useState<string | null>(null);
  const bookings = useApi<Booking[]>(`/bookings${query({ branchId: branch.id, day })}`, 30_000);
  const today = localDay();
  const open = bookings.data?.find((b) => b.id === openId);

  return (
    <Page
      title={day === today ? 'مواعيد النهارده' : `مواعيد ${formatDay(dayToDate(day))}`}
      note={bookings.data && `${formatDay(dayToDate(day))}، ${countText(bookings.data)}`}
      actions={
        <>
          <BranchSelect needs="bookings.view" />
          <div className="row">
            <button type="button" className="btn o" onClick={() => setDay(addDays(day, -1))}>
              اليوم اللي قبله
            </button>
            <input
              className="in"
              style={{ width: 'auto' }}
              type="date"
              aria-label="اليوم"
              value={day}
              onChange={(event) => event.target.value && setDay(event.target.value)}
            />
            <button type="button" className="btn o" onClick={() => setDay(addDays(day, 1))}>
              اليوم اللي بعده
            </button>
          </div>
          {can('bookings.manage') && (
            <Link href="/bookings/new" className="btn">
              حجز جديد
            </Link>
          )}
        </>
      }
    >
      <Loaded from={bookings}>
        {(list) => (
          <>
            <Waiting list={list} onOpen={setOpenId} />
            <Board list={list} day={day} onOpen={setOpenId} />
            <DayList list={list} onOpen={setOpenId} />
          </>
        )}
      </Loaded>
      {open && (
        <BookingDialog
          booking={open}
          onClose={() => setOpenId(null)}
          onChanged={() => void bookings.mutate()}
        />
      )}
    </Page>
  );
}

const isComing = (b: Booking) => b.status !== 'CANCELLED' && b.status !== 'NO_SHOW';
const countText = (list: Booking[]) => {
  const count = list.filter(isComing).length;
  if (count === 0) return 'مفيش حجوزات';
  if (count === 1) return 'حجز واحد';
  if (count === 2) return 'حجزين';
  return `${count} ${count <= 10 ? 'حجوزات' : 'حجز'}`;
};
const carText = (b: Booking) => `${b.vehicle.model.name} ${b.vehicle.year}`;

/** Work that stopped until the customer answers. */
function Waiting({ list, onOpen }: { list: Booking[]; onOpen: (id: string) => void }) {
  const waiting = list.filter((b) => b.status === 'AWAITING_APPROVAL');
  if (!waiting.length) return null;
  return (
    <section className="card alert">
      <h2>مستنيين موافقة العميل</h2>
      {waiting.map((b) => (
        <p key={b.id}>
          <button type="button" className="link" onClick={() => onOpen(b.id)}>
            {b.customer.name}، {carText(b)}
          </button>{' '}
          {b.visit?.items
            .filter((i) => i.approval === 'PENDING')
            .map((i) => i.nameAr)
            .join('، ')}
        </p>
      ))}
    </section>
  );
}

function Board({
  list,
  day,
  onOpen,
}: {
  list: Booking[];
  day: string;
  onOpen: (id: string) => void;
}) {
  const { branch } = useSession();
  const branches = useApi<ManagedBranch[]>('/catalog/branches');
  const now = useNow();
  if (!branches.data) return null;
  const hours = branches.data
    .find((b) => b.id === branch.id)
    ?.hours.find((h) => h.weekday === weekdayOf(day));
  const rows = lanes(list.filter(isComing), branch.capacity);
  const { from, to } = span(hours, rows.flat());
  const place = (minute: number) => `${((minute - from) / (to - from)) * 100}%`;
  const marks = Array.from({ length: (to - from) / 60 }, (_, i) => from + i * 60);
  const showNow = day === localDay() && now > from && now < to;
  return (
    <section className="card board" aria-label="جدول اليوم">
      <div>
        <div className="hrs">
          <b />
          <div>
            {marks.map((m) => (
              <span key={m} style={{ insetInlineStart: place(m) }}>
                {m > from && formatMinute(m)}
              </span>
            ))}
          </div>
        </div>
        {rows.map((row, index) => (
          <div key={index} className="lane">
            <b>حارة {index + 1}</b>
            <div className="track">
              {marks.slice(1).map((m) => (
                <hr key={m} style={{ insetInlineStart: place(m) }} />
              ))}
              {showNow && <hr className="now" style={{ insetInlineStart: place(now) }} />}
              {row.map(({ booking, from: start, to: end }) => {
                const [text, tone] = bookingStatus[booking.status];
                return (
                  <button
                    key={booking.id}
                    type="button"
                    className={`bk tag ${tone}`}
                    style={{
                      insetInlineStart: place(start),
                      width: `calc(${((end - start) / (to - from)) * 100}% - 4px)`,
                    }}
                    title={`${booking.customer.name}، ${carText(booking)}، ${text}`}
                    onClick={() => onOpen(booking.id)}
                  >
                    <b>
                      {formatMinute(start)} {booking.customer.name}
                    </b>
                    <span>{carText(booking)}</span>
                    <span>{text}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function useNow(): number {
  const [now, setNow] = useState(() => localMinute());
  useEffect(() => {
    const timer = setInterval(() => setNow(localMinute()), 30_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

function DayList({ list, onOpen }: { list: Booking[]; onOpen: (id: string) => void }) {
  if (!list.length) return <Empty>مفيش حجوزات في اليوم ده.</Empty>;
  return (
    <section className="card list">
      <table>
        <thead>
          <tr>
            <th>الميعاد</th>
            <th>رقم الحجز</th>
            <th>العميل</th>
            <th>العربية</th>
            <th>الخدمات</th>
            <th>الحالة</th>
          </tr>
        </thead>
        <tbody>
          {list.map((b) => (
            <tr key={b.id} className={isComing(b) ? undefined : 'off'}>
              <td className="n">{formatTime(b.startsAt)}</td>
              <td>
                <button type="button" className="link n" onClick={() => onOpen(b.id)}>
                  {b.number}
                </button>
              </td>
              <td>{b.customer.name}</td>
              <td>
                {carText(b)} <Code>{b.vehicle.plate}</Code>
              </td>
              <td>{b.services.map((s) => s.nameAr).join('، ')}</td>
              <td>
                <Tag of={bookingStatus[b.status]} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
