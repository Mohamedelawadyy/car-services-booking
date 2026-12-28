'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api } from '@/lib/api';
import { formatDay, formatPhone, formatTime, localDay } from '@/lib/format';
import { useSession } from '@/lib/session-context';
import { bookingStatus } from '@/lib/texts';
import type { Booking } from '@/lib/types';
import {
  Act,
  Code,
  Dialog,
  Facts,
  Field,
  Form,
  LinkButton,
  Money,
  NumberField,
  Tag,
} from '@/ui/kit';
import { SlotPicker } from './slot-picker';

export function BookingDialog({
  booking,
  onClose,
  onChanged,
}: {
  booking: Booking;
  onClose: () => void;
  onChanged: () => void;
}) {
  const { can, canSomewhere } = useSession();
  const [step, setStep] = useState<'details' | 'arrive' | 'move'>('details');
  const { customer, vehicle } = booking;
  const isToday = localDay(booking.startsAt) === localDay();
  const manages = can('bookings.manage') && booking.status === 'CONFIRMED';
  const change = async (path: string) => {
    await api.post(`/bookings/${booking.id}/${path}`);
    onChanged();
  };

  return (
    <Dialog title={`حجز رقم ${booking.number}`} onClose={onClose}>
      <div className="row">
        <Tag of={bookingStatus[booking.status]} />
        <span className="mute">
          {booking.madeByStaff ? 'اتحجز من المركز' : 'العميل حجز من الأبلكيشن'}
        </span>
      </div>
      <Facts
        of={[
          ['الميعاد', `${formatDay(booking.startsAt)}، ${formatTime(booking.startsAt)}`],
          [
            'العميل',
            canSomewhere('customers.view') ? (
              <Link href={`/customers/${customer.id}`}>{customer.name}</Link>
            ) : (
              customer.name
            ),
          ],
          ['الموبايل', customer.phone && <Code>{formatPhone(customer.phone)}</Code>],
          ['العربية', `${vehicle.model.make} ${vehicle.model.name} ${vehicle.year}`],
          ['اللوحة', <Code key="plate">{vehicle.plate}</Code>],
          ['الخدمات', booking.services.map((s) => s.nameAr).join('، ')],
          [
            'السعر المتوقع',
            <Money key="total" value={booking.visit?.total ?? booking.expectedTotal} />,
          ],
        ]}
      />
      {step === 'details' && (
        <div className="row">
          {booking.workOrderId && can('work_orders.view') && (
            <LinkButton href={`/work-orders/${booking.workOrderId}`}>افتح أمر الشغل</LinkButton>
          )}
          {manages && (
            <>
              {isToday && (
                <button type="button" className="btn" onClick={() => setStep('arrive')}>
                  العربية وصلت
                </button>
              )}
              <button type="button" className="btn o" onClick={() => setStep('move')}>
                تغيير الميعاد
              </button>
              {Date.parse(booking.startsAt) < Date.now() && (
                <Act
                  className="btn o"
                  run={() => change('no-show')}
                  confirm="العميل ما حضرش؟ الميعاد هيفضى لغيره."
                >
                  ما حضرش
                </Act>
              )}
              <Act
                className="btn o danger"
                run={() => change('cancel')}
                confirm="الحجز هيتلغي والعميل هيوصله تنبيه."
              >
                إلغاء الحجز
              </Act>
            </>
          )}
        </div>
      )}
      {step === 'arrive' && <Arrive booking={booking} />}
      {step === 'move' && (
        <Move
          booking={booking}
          onDone={() => {
            onChanged();
            onClose();
          }}
        />
      )}
    </Dialog>
  );
}

/** Checks the car the first time, then opens its work order. */
function Arrive({ booking }: { booking: Booking }) {
  const router = useRouter();
  const { vehicle } = booking;
  return (
    <Form
      submit="افتح أمر الشغل"
      onSubmit={async (fields) => {
        if (!vehicle.verified) {
          await api.post(`/vehicles/${vehicle.id}/verify`, {
            chassisNumber: fields.text('chassis'),
            engineNumber: fields.text('engine'),
          });
        }
        const { workOrderId } = await api.post<{ workOrderId: string }>(
          `/bookings/${booking.id}/arrive`,
          { odometer: fields.number('odometer') },
        );
        router.push(`/work-orders/${workOrderId}`);
      }}
    >
      {!vehicle.verified && (
        <>
          <p>
            أول زيارة للعربية دي. اكتب الرقمين <b>من على العربية نفسها</b> عشان نطابقهم باللي العميل
            سجله.
          </p>
          <div className="row">
            <Field label="رقم الشاسيه" name="chassis" className="ltr" autoComplete="off" required />
            <Field label="رقم الموتور" name="engine" className="ltr" autoComplete="off" required />
          </div>
        </>
      )}
      <NumberField
        label="قراية العداد (كم)"
        name="odometer"
        help={`آخر قراية مسجلة: ${vehicle.odometer.toLocaleString('en-US')} كم`}
        required
      />
    </Form>
  );
}

function Move({ booking, onDone }: { booking: Booking; onDone: () => void }) {
  const [day, setDay] = useState(() => {
    const old = localDay(booking.startsAt);
    return old < localDay() ? localDay() : old;
  });
  const [startsAt, setStartsAt] = useState<string | null>(null);
  return (
    <div className="stack">
      <SlotPicker
        branchId={booking.branch.id}
        serviceIds={booking.services.map((s) => s.id)}
        day={day}
        onDay={(next) => {
          setDay(next);
          setStartsAt(null);
        }}
        value={startsAt}
        onChange={setStartsAt}
      />
      <div>
        <Act
          disabled={!startsAt}
          run={async () => {
            await api.post(`/bookings/${booking.id}/reschedule`, { startsAt });
            onDone();
          }}
        >
          احفظ الميعاد الجديد
        </Act>
      </div>
    </div>
  );
}
