'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api, query } from '@/lib/api';
import { formatDay, formatPhone, formatTime, localDay } from '@/lib/format';
import { useSession } from '@/lib/session-context';
import type { Customer, Service } from '@/lib/types';
import { useApi } from '@/lib/use-api';
import { BranchSelect } from '@/ui/branch-select';
import { Act, Check, Code, Empty, Loaded, Money, Page, Select } from '@/ui/kit';
import { AddVehicleDialog, CustomerPicker } from '@/ui/customer-picker';
import { SlotPicker } from '../slot-picker';

/** For customers who phone or walk in. */
export default function NewBooking() {
  const router = useRouter();
  const { branch } = useSession();
  const [customerId, setCustomerId] = useState<string | null>(null);
  const [vehicleId, setVehicleId] = useState('');
  const [addingCar, setAddingCar] = useState(false);
  const [serviceIds, setServiceIds] = useState<string[]>([]);
  const [day, setDay] = useState(() => localDay());
  const [startsAt, setStartsAt] = useState<string | null>(null);

  const customer = useApi<Customer>(customerId && `/customers/${customerId}`);
  const vehicle = customer.data?.vehicles.find((v) => v.id === vehicleId);
  const services = useApi<Service[]>(
    vehicle
      ? `/catalog/services${query({ modelId: vehicle.model.id, branchId: branch.id })}`
      : null,
  );
  // A service that this branch or car does not have must not stay chosen.
  const chosen = services.data?.filter((s) => serviceIds.includes(s.id)) ?? [];
  const total = chosen.reduce((sum, s) => sum + s.price, 0);

  return (
    <Page
      title="حجز جديد"
      note="لعميل بيكلمنا أو واقف قدامنا"
      actions={<BranchSelect needs="bookings.manage" />}
    >
      <div className="cols">
        <div className="stack">
          <section className="card stack">
            <h2>1. العميل والعربية</h2>
            {customerId ? (
              <Loaded from={customer}>
                {(c) => (
                  <>
                    <div className="row sp">
                      <span>
                        <b>{c.name}</b> <Code>{formatPhone(c.phone)}</Code>
                      </span>
                      <button
                        type="button"
                        className="link"
                        onClick={() => {
                          setCustomerId(null);
                          setVehicleId('');
                          setStartsAt(null);
                        }}
                      >
                        عميل تاني
                      </button>
                    </div>
                    <div className="row" style={{ alignItems: 'end' }}>
                      <Select
                        label="العربية"
                        value={vehicleId}
                        empty="اختار"
                        options={c.vehicles.map((v) => [
                          v.id,
                          `${v.model.make} ${v.model.name} ${v.year}، ${v.plate}`,
                        ])}
                        onChange={(event) => setVehicleId(event.target.value)}
                      />
                      <button type="button" className="btn o" onClick={() => setAddingCar(true)}>
                        عربية جديدة
                      </button>
                    </div>
                  </>
                )}
              </Loaded>
            ) : (
              <CustomerPicker
                canCreate
                onPick={(c) => {
                  setCustomerId(c.id);
                  setVehicleId(c.vehicles.length === 1 ? (c.vehicles[0]?.id ?? '') : '');
                }}
              />
            )}
          </section>
          {vehicle && (
            <section className="card stack">
              <h2>2. الخدمات</h2>
              <Loaded from={services}>
                {(list) =>
                  list.length ? (
                    list.map((s) => (
                      <div key={s.id} className="row sp">
                        <Check
                          label={s.nameAr}
                          checked={serviceIds.includes(s.id)}
                          onChange={(event) => {
                            setStartsAt(null);
                            setServiceIds((old) =>
                              event.target.checked
                                ? [...old, s.id]
                                : old.filter((id) => id !== s.id),
                            );
                          }}
                        />
                        <span>
                          <span className="mute">{s.durationMinutes} دقيقة</span>{' '}
                          <Money value={s.price} />
                        </span>
                      </div>
                    ))
                  ) : (
                    <Empty>مفيش خدمات متاحة للعربية دي.</Empty>
                  )
                }
              </Loaded>
            </section>
          )}
          {vehicle && chosen.length > 0 && (
            <section className="card stack">
              <h2>3. الميعاد</h2>
              <SlotPicker
                branchId={branch.id}
                serviceIds={chosen.map((s) => s.id)}
                day={day}
                onDay={(next) => {
                  setDay(next);
                  setStartsAt(null);
                }}
                value={startsAt}
                onChange={setStartsAt}
              />
            </section>
          )}
        </div>
        <aside className="card stack">
          <h2>ملخص الحجز</h2>
          {chosen.length ? (
            <div>
              {chosen.map((s) => (
                <div key={s.id} className="sum">
                  <span>{s.nameAr}</span>
                  <Money value={s.price} />
                </div>
              ))}
              <div className="sum big">
                <b>الإجمالي</b>
                <b>
                  <Money value={total} />
                </b>
              </div>
            </div>
          ) : (
            <p className="mute">اختار العميل والعربية والخدمات.</p>
          )}
          {startsAt && (
            <p>
              {branch.nameAr}، {formatDay(startsAt)}، {formatTime(startsAt)}
            </p>
          )}
          <Act
            disabled={!customer.data || !vehicle || !startsAt || !chosen.length}
            run={async () => {
              await api.post('/bookings', {
                customerId,
                vehicleId,
                branchId: branch.id,
                serviceIds: chosen.map((s) => s.id),
                startsAt,
              });
              router.push(`/bookings?day=${day}`);
            }}
          >
            أكد الحجز
          </Act>
        </aside>
      </div>
      {addingCar && customerId && (
        <AddVehicleDialog
          customerId={customerId}
          onClose={() => setAddingCar(false)}
          onAdded={() => void customer.mutate()}
        />
      )}
    </Page>
  );
}
