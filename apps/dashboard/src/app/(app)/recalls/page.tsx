'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api } from '@/lib/api';
import { formatDate, formatNumber } from '@/lib/format';
import { useSession } from '@/lib/session-context';
import type { CarModel, RecallSummary, Service } from '@/lib/types';
import { useApi } from '@/lib/use-api';
import {
  Act,
  Area,
  Dialog,
  Empty,
  Field,
  Form,
  Loaded,
  NumberField,
  Page,
  Select,
  Tag,
} from '@/ui/kit';
import { Choices } from '../marketing/choose-customers';
import { recallCars, recallState } from './recall-text';

/** Cars that their maker wants back for a free repair. */
export default function Recalls() {
  const { isOn } = useSession();
  const recalls = useApi<RecallSummary[]>('/recalls');
  const [adding, setAdding] = useState(false);
  if (!isOn('recalls')) return <Empty>الميزة دي مقفولة من الإعدادات.</Empty>;
  return (
    <Page
      title="الاستدعاء"
      note="موديلات الشركة طلبت ترجع لإصلاح مجاني"
      actions={
        <button type="button" className="btn" onClick={() => setAdding(true)}>
          استدعاء جديد
        </button>
      }
    >
      <Loaded from={recalls}>
        {(list) =>
          list.length ? (
            <section className="card list">
              <table>
                <thead>
                  <tr>
                    <th>الاستدعاء</th>
                    <th>العربيات</th>
                    <th>اتصلح</th>
                    <th>من يوم</th>
                    <th>الحالة</th>
                  </tr>
                </thead>
                <tbody>
                  {list.map((recall) => (
                    <tr key={recall.id}>
                      <td>
                        <Link href={`/recalls/${recall.id}`}>{recall.titleAr}</Link>
                        <div className="mute small">{recallCars(recall)}</div>
                      </td>
                      <td className="n">{formatNumber(recall.cars)}</td>
                      <td className="n">{formatNumber(recall.fixed)}</td>
                      <td>{formatDate(recall.createdAt)}</td>
                      <td>
                        <Tag of={recallState(recall)} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          ) : (
            <Empty>مفيش استدعاء مسجل.</Empty>
          )
        }
      </Loaded>
      {adding && <NewRecall onClose={() => setAdding(false)} />}
    </Page>
  );
}

function NewRecall({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const models = useApi<CarModel[]>('/catalog/car-models');
  const services = useApi<Service[]>('/catalog/services');
  const free = services.data?.filter((s) => s.price === 0) ?? [];
  const [modelIds, setModelIds] = useState<string[]>([]);
  /** What was counted, waiting for a yes. */
  const [ready, setReady] = useState<{ body: object; owned: number } | null>(null);
  return (
    <Dialog title="استدعاء جديد" onClose={onClose} wide>
      {ready ? (
        <>
          <p>
            {ready.owned > 0
              ? `التنبيه هيوصل أصحاب ${formatNumber(ready.owned)} عربية على طول. ده تنبيه سلامة، فبيوصل حتى للي ما وافقش على العروض.`
              : 'مفيش عربية مسجلة تنطبق عليها البيانات دي دلوقتي. لو حد سجل واحدة بعدين، هيوصله التنبيه.'}
          </p>
          <div className="row">
            <Act
              run={async () => {
                const { id } = await api.post<{ id: string }>('/recalls', ready.body);
                router.push(`/recalls/${id}`);
              }}
            >
              ابعت الاستدعاء
            </Act>
            <button type="button" className="btn o" onClick={() => setReady(null)}>
              رجوع
            </button>
          </div>
        </>
      ) : null}
      {/* Kept while the number is shown, so going back loses nothing. */}
      <div hidden={ready !== null}>
        <Form
          submit="شوف هيوصل لكام عربية"
          onSubmit={async (fields) => {
            const cars = {
              modelIds,
              yearFrom: fields.numberOrNull('yearFrom'),
              yearTo: fields.numberOrNull('yearTo'),
              chassisNumbers: fields
                .text('chassis')
                .split(/[\s,،]+/)
                .filter(Boolean),
            };
            const { owned } = await api.post<{ owned: number }>('/recalls/count', cars);
            const titleAr = fields.text('titleAr');
            const bodyAr = fields.text('bodyAr');
            setReady({
              owned,
              body: {
                ...cars,
                titleAr,
                bodyAr,
                titleEn: fields.text('titleEn') || titleAr,
                bodyEn: fields.text('bodyEn') || bodyAr,
                serviceId: fields.text('service') || null,
              },
            });
          }}
        >
          <Choices
            label="الموديلات"
            options={(models.data ?? []).map((m) => [m.id, `${m.make} ${m.name}`])}
            value={modelIds}
            onChange={setModelIds}
          />
          <div className="row">
            <NumberField label="سنة الصنع من" name="yearFrom" maxLength={4} />
            <NumberField label="لحد" name="yearTo" maxLength={4} />
          </div>
          <Area
            label="أرقام الشاسيه لو الشركة بعتتها (كل رقم في سطر). سيبها فاضية لكل العربيات"
            name="chassis"
            dir="ltr"
          />
          <div className="row">
            <Field
              label="العيب"
              name="titleAr"
              placeholder="تغيير الوسادة الهوائية"
              minLength={2}
              maxLength={80}
              required
            />
            <Field label="بالإنجليزي (اختياري)" name="titleEn" className="ltr" maxLength={80} />
          </div>
          <div className="row">
            <Area label="التفاصيل للعميل" name="bodyAr" minLength={2} maxLength={1000} required />
            <Area label="بالإنجليزي (اختياري)" name="bodyEn" maxLength={1000} />
          </div>
          <Select
            label="الخدمة اللي العميل يحجزها"
            name="service"
            empty="من غير حجز في الأبلكيشن، العميل يكلمنا"
            options={free.map((s) => [s.id, s.nameAr])}
          />
          <p className="mute small">
            بيظهر هنا الخدمات اللي سعرها صفر بس. لو مفيش، ضيف خدمة &quot;إصلاح استدعاء&quot; بصفر من
            صفحة الخدمات.
          </p>
        </Form>
      </div>
    </Dialog>
  );
}
