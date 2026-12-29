'use client';

import { useState } from 'react';
import { api } from '@/lib/api';
import { formatMoment } from '@/lib/format';
import { useSession } from '@/lib/session-context';
import { damagePlace } from '@/lib/texts';
import type { DamagePlace, Inspection, WorkOrder } from '@/lib/types';
import { Act, Area, Dialog, Facts, Field, Form, Select, Tag } from '@/ui/kit';
import { PhotoButton } from '@/ui/photo-button';
import { type OrderProps, PhotoStrip } from './page';

const PLACES = Object.entries(damagePlace);
const FUEL = [
  'فاضي',
  'تمن',
  'ربع',
  'تلات أتمان',
  'نص',
  'خمس أتمان',
  'تلات تربع',
  'سبع أتمان',
  'مليان',
];

/** The car as it came in. Protects both sides, so it closes once the customer agrees. */
export function CheckIn({
  order,
  update,
  works,
  desk,
}: OrderProps & { works: boolean; desk: boolean }) {
  const { isOn } = useSession();
  const [editing, setEditing] = useState(false);
  const { inspection } = order;
  const path = `/work-orders/${order.id}`;
  // What was recorded before the switch went off still shows.
  if (!inspection && !(isOn('check_in') && works)) return null;
  const open = works && isOn('check_in') && !inspection?.confirmedAt;
  return (
    <section className="card stack">
      <div className="row sp">
        <h2>فحص الاستلام</h2>
        {inspection && (
          <Tag
            of={
              inspection.confirmedAt
                ? [`العميل وافق ${formatMoment(inspection.confirmedAt)}`, 'good']
                : ['مستني موافقة العميل', 'warn']
            }
          />
        )}
      </div>
      {inspection ? (
        <>
          <Facts
            of={[
              ['البنزين', FUEL[inspection.fuel]],
              [
                'الخدوش',
                inspection.damages.length
                  ? inspection.damages.map((d, i) => (
                      <div key={i}>
                        {damagePlace[d.place]}: {d.note}
                      </div>
                    ))
                  : 'مفيش',
              ],
              ['حاجات في العربية', inspection.belongings || 'مفيش'],
              ['الموافقة', inspection.confirmedHere && 'اتسجلت من الاستقبال'],
            ]}
          />
          <PhotoStrip
            order={order}
            update={update}
            photos={inspection.photos}
            works={Boolean(open)}
          />
          {open && (
            <div className="row">
              <PhotoButton<WorkOrder>
                className="btn o"
                path={`${path}/photos`}
                fields={{ arrival: 'true' }}
                onDone={update}
              >
                صور العربية
              </PhotoButton>
              <button type="button" className="btn o" onClick={() => setEditing(true)}>
                تعديل
              </button>
              {desk && (
                <Act
                  className="btn o"
                  confirm="العميل شاف الفحص ووافق عليه قدامك؟ اسمك هيتسجل، وبعدها الفحص بيتقفل."
                  run={() => update(api.post(`${path}/inspection/confirm`))}
                >
                  العميل وافق هنا
                </Act>
              )}
            </div>
          )}
        </>
      ) : (
        <>
          <p>سجل حالة العربية قبل ما الشغل يبدأ. العميل بيراجعها ويوافق عليها من الأبلكيشن.</p>
          <div>
            <button type="button" className="btn" onClick={() => setEditing(true)}>
              سجل الفحص
            </button>
          </div>
        </>
      )}
      {editing && (
        <InspectionForm
          inspection={inspection}
          onClose={() => setEditing(false)}
          onSave={async (body) => {
            await update(api.put(`${path}/inspection`, body));
            setEditing(false);
          }}
        />
      )}
    </section>
  );
}

type Draft = Pick<Inspection, 'fuel' | 'damages' | 'belongings'>;

function InspectionForm({
  inspection,
  onClose,
  onSave,
}: {
  inspection: Inspection | null;
  onClose: () => void;
  onSave: (body: Draft) => Promise<void>;
}) {
  const [damages, setDamages] = useState(() =>
    (inspection?.damages ?? []).map((damage, key) => ({ ...damage, key })),
  );
  const [nextKey, setNextKey] = useState(damages.length);
  return (
    <Dialog title="فحص الاستلام" onClose={onClose}>
      <Form
        submit="حفظ وإرسال للعميل"
        onSubmit={(fields) =>
          onSave({
            fuel: fields.number('fuel'),
            damages: damages.map(({ key }) => ({
              place: fields.text(`place-${key}`) as DamagePlace,
              note: fields.text(`note-${key}`),
            })),
            belongings: fields.text('belongings'),
          })
        }
      >
        <Select
          label="البنزين"
          name="fuel"
          empty="اختار"
          required
          defaultValue={inspection?.fuel ?? ''}
          options={FUEL.map((text, eighths) => [String(eighths), text])}
        />
        {damages.map((damage) => (
          <div key={damage.key} className="row" style={{ alignItems: 'end' }}>
            <Select
              label="المكان"
              name={`place-${damage.key}`}
              defaultValue={damage.place}
              options={PLACES}
            />
            <Field
              label="الخدش أو الكسر"
              name={`note-${damage.key}`}
              defaultValue={damage.note}
              minLength={2}
              maxLength={200}
              required
            />
            <button
              type="button"
              className="btn o s danger"
              onClick={() => setDamages(damages.filter((d) => d.key !== damage.key))}
            >
              شيل
            </button>
          </div>
        ))}
        <div>
          <button
            type="button"
            className="btn o"
            onClick={() => {
              setDamages([...damages, { key: nextKey, place: 'FRONT', note: '' }]);
              setNextKey(nextKey + 1);
            }}
          >
            {damages.length ? 'خدش كمان' : 'في خدش أو كسر'}
          </button>
        </div>
        <Area
          label="حاجات العميل سايبها في العربية"
          name="belongings"
          rows={2}
          maxLength={1000}
          defaultValue={inspection?.belongings}
        />
      </Form>
    </Dialog>
  );
}
