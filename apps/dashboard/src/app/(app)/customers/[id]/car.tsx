'use client';

import Link from 'next/link';
import { useState } from 'react';
import { api } from '@/lib/api';
import { formatDate, localDay } from '@/lib/format';
import { useSession } from '@/lib/session-context';
import type { CarModel, Customer, FullVehicle, History } from '@/lib/types';
import { useApi } from '@/lib/use-api';
import { CustomerPicker, modelOptions } from '@/ui/customer-picker';
import {
  Act,
  Code,
  Dialog,
  Empty,
  Facts,
  Field,
  Form,
  Loaded,
  Money,
  NumberField,
  Select,
  Tag,
} from '@/ui/kit';

const km = (value: number | null) => (value === null ? '' : `${value.toLocaleString('en-US')} كم`);

/** One car: its numbers, every engine it had, and all the work done on it. */
export function Car({ vehicle, onChanged }: { vehicle: FullVehicle; onChanged: () => void }) {
  const { canSomewhere, isOn } = useSession();
  const [dialog, setDialog] = useState<'engine' | 'correct' | 'transfer' | 'papers' | null>(null);
  const history = useApi<History>(`/vehicles/${vehicle.id}/history`);
  const done = () => {
    setDialog(null);
    onChanged();
  };
  return (
    <div className="cols">
      <section className="card list">
        <h2 style={{ padding: 12 }}>الصيانات والقطع</h2>
        <Loaded from={history}>
          {({ visits }) =>
            visits.length ? (
              <table>
                <thead>
                  <tr>
                    <th>التاريخ</th>
                    <th>اللي اتعمل</th>
                    <th>العداد</th>
                    <th>الموتور وقتها</th>
                    <th>الفاتورة</th>
                  </tr>
                </thead>
                <tbody>
                  {visits.map((visit) => (
                    <tr key={visit.deliveredAt}>
                      <td>
                        {formatDate(visit.deliveredAt)}
                        <div className="mute small">{visit.branch.nameAr}</div>
                      </td>
                      <td>
                        {visit.items
                          .map((i) => (i.quantity > 1 ? `${i.nameAr} (${i.quantity})` : i.nameAr))
                          .join('، ')}
                      </td>
                      <td className="n">{km(visit.odometer)}</td>
                      <td>
                        <Code>{visit.engineNumber}</Code>
                      </td>
                      <td>
                        {visit.invoice &&
                          (canSomewhere('invoices.view') ? (
                            <Link href={`/invoices/${visit.invoice.id}`}>
                              <Money value={visit.invoice.total} />
                            </Link>
                          ) : (
                            <Money value={visit.invoice.total} />
                          ))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <Empty>لسه مفيش زيارات للعربية دي.</Empty>
            )
          }
        </Loaded>
      </section>
      <aside className="stack">
        <section className="card stack">
          <div className="row sp">
            <h2>
              {vehicle.model.make} {vehicle.model.name} {vehicle.year}
            </h2>
            <Tag of={vehicle.verified ? ['اتطابقت', 'good'] : ['لسه ما اتطابقتش', 'warn']} />
          </div>
          <Facts
            of={[
              ['اللوحة', <Code key="p">{vehicle.plate}</Code>],
              ['الشاسيه', <Code key="c">{vehicle.chassisNumber}</Code>],
              ['الموتور', <Code key="e">{vehicle.engineNumber}</Code>],
              ['العداد', km(vehicle.odometer)],
              ['الرخصة لحد', vehicle.licenceEndsOn && formatDate(vehicle.licenceEndsOn)],
              ['التأمين لحد', vehicle.insuranceEndsOn && formatDate(vehicle.insuranceEndsOn)],
            ]}
          />
          {isOn('documents') && canSomewhere('bookings.manage') && (
            <div>
              <button type="button" className="btn o s" onClick={() => setDialog('papers')}>
                الرخصة والتأمين
              </button>
            </div>
          )}
          {canSomewhere('vehicles.change_identity') && (
            <div className="row">
              <button type="button" className="btn o s" onClick={() => setDialog('engine')}>
                الموتور اتغير
              </button>
              <button type="button" className="btn o s" onClick={() => setDialog('transfer')}>
                نقل الملكية
              </button>
              <button type="button" className="btn o s" onClick={() => setDialog('correct')}>
                تصحيح البيانات
              </button>
            </div>
          )}
        </section>
        <section className="card stack">
          <h2>تاريخ المواتير</h2>
          {vehicle.engines.map((engine) => (
            <div key={`${engine.number}${engine.fittedAt}`}>
              <div className="row sp">
                <b>
                  <Code>{engine.number}</Code>
                </b>
                {!engine.removedAt && <Tag of={['الحالي', 'info']} />}
              </div>
              <div className="mute small">
                {engine.fittedOdometer > 0 || engine.fittedElsewhere ? 'اتركب' : 'مع العربية من'}{' '}
                {formatDate(engine.fittedAt)} على {km(engine.fittedOdometer)}
                {engine.fittedElsewhere && '، بره المركز'}
                {engine.removedAt &&
                  `، واتشال ${formatDate(engine.removedAt)} على ${km(engine.removedOdometer)}`}
              </div>
            </div>
          ))}
        </section>
        <section className="card stack">
          <h2>الضمان</h2>
          <Loaded from={history}>
            {({ warranties }) =>
              warranties.length ? (
                warranties.map((w) => (
                  <div key={w.id} className="row sp">
                    <span>{w.nameAr}</span>
                    <Tag
                      of={w.valid ? [`لحد ${formatDate(w.endsOn)}`, 'good'] : ['خلص', 'quiet']}
                    />
                  </div>
                ))
              ) : (
                <p className="mute">مفيش ضمان مسجل.</p>
              )
            }
          </Loaded>
        </section>
      </aside>
      {dialog === 'engine' && (
        <Dialog title="الموتور اتغير بره المركز" onClose={() => setDialog(null)}>
          <p>لو الموتور بيتغير عندنا دلوقتي، سجله من أمر الشغل.</p>
          <Form
            submit="سجل الموتور"
            onSubmit={async (fields) => {
              await api.post(`/vehicles/${vehicle.id}/engine`, {
                engineNumber: fields.text('engine'),
                odometer: fields.number('odometer'),
                fittedAt: fields.text('day'),
              });
              done();
            }}
          >
            <Field
              label="رقم الموتور الجديد"
              name="engine"
              className="ltr"
              autoComplete="off"
              required
            />
            <div className="row">
              <NumberField label="العداد وقتها (كم)" name="odometer" required />
              <Field
                label="اتركب يوم"
                name="day"
                type="date"
                max={localDay()}
                defaultValue={localDay()}
                required
              />
            </div>
          </Form>
        </Dialog>
      )}
      {dialog === 'papers' && (
        <Dialog title="الرخصة والتأمين" onClose={() => setDialog(null)}>
          <p>العميل بيوصله تنبيه قبل كل تاريخ بشهر وبأسبوع.</p>
          <Form
            submit="حفظ"
            onSubmit={async (fields) => {
              await api.put(`/vehicles/${vehicle.id}/documents`, {
                licenceEndsOn: fields.text('licence') || null,
                insuranceEndsOn: fields.text('insurance') || null,
              });
              done();
            }}
          >
            <div className="row">
              <Field
                label="الرخصة بتنتهي يوم"
                name="licence"
                type="date"
                defaultValue={vehicle.licenceEndsOn ?? ''}
              />
              <Field
                label="التأمين بينتهي يوم"
                name="insurance"
                type="date"
                defaultValue={vehicle.insuranceEndsOn ?? ''}
              />
            </div>
          </Form>
        </Dialog>
      )}
      {dialog === 'correct' && (
        <Correct vehicle={vehicle} onClose={() => setDialog(null)} onDone={done} />
      )}
      {dialog === 'transfer' && (
        <Transfer vehicle={vehicle} onClose={() => setDialog(null)} onDone={done} />
      )}
    </div>
  );
}

type DialogProps = { vehicle: FullVehicle; onClose: () => void; onDone: () => void };

function Correct({ vehicle, onClose, onDone }: DialogProps) {
  const models = useApi<CarModel[]>('/catalog/car-models');
  return (
    <Dialog title="تصحيح بيانات العربية" onClose={onClose}>
      <p>للغلط في الكتابة بس. اسمك والقيمة القديمة بيتسجلوا.</p>
      <Loaded from={models}>
        {(list) => (
          <Form
            submit="حفظ"
            onSubmit={async (fields) => {
              await api.patch(`/vehicles/${vehicle.id}`, {
                modelId: fields.text('model'),
                year: fields.number('year'),
                plate: fields.text('plate'),
                chassisNumber: fields.text('chassis'),
                engineNumber: fields.text('engine'),
                odometer: fields.number('odometer'),
              });
              onDone();
            }}
          >
            <div className="row">
              <Select
                label="الموديل"
                name="model"
                options={modelOptions(list)}
                defaultValue={vehicle.model.id}
              />
              <NumberField label="سنة الصنع" name="year" defaultValue={vehicle.year} required />
            </div>
            <div className="row">
              <Field label="اللوحة" name="plate" defaultValue={vehicle.plate} required />
              <NumberField
                label="العداد (كم)"
                name="odometer"
                defaultValue={vehicle.odometer}
                required
              />
            </div>
            <div className="row">
              <Field
                label="رقم الشاسيه"
                name="chassis"
                className="ltr"
                defaultValue={vehicle.chassisNumber}
                required
              />
              <Field
                label="رقم الموتور"
                name="engine"
                className="ltr"
                defaultValue={vehicle.engineNumber ?? ''}
                required
              />
            </div>
          </Form>
        )}
      </Loaded>
    </Dialog>
  );
}

function Transfer({ vehicle, onClose, onDone }: DialogProps) {
  const [owner, setOwner] = useState<Customer | null>(null);
  return (
    <Dialog title="نقل العربية لمالك جديد" onClose={onClose}>
      <p>المالك الجديد هيشوف الصيانات والقطع، من غير اسم المالك القديم ولا فواتيره.</p>
      {owner ? (
        <>
          <p>
            المالك الجديد: <b>{owner.name}</b>
          </p>
          <div className="row">
            <Act
              run={async () => {
                await api.post(`/vehicles/${vehicle.id}/transfer`, { customerId: owner.id });
                onDone();
              }}
            >
              انقل الملكية
            </Act>
            <button type="button" className="btn o" onClick={() => setOwner(null)}>
              حد تاني
            </button>
          </div>
        </>
      ) : (
        <CustomerPicker canCreate onPick={setOwner} />
      )}
    </Dialog>
  );
}
