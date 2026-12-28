'use client';

import { useState } from 'react';
import { useSession } from '@/lib/session-context';
import { serviceKind } from '@/lib/texts';
import type { CarModel, Service } from '@/lib/types';
import { useApi } from '@/lib/use-api';
import { Empty, Loaded, Money, Page, Tabs, Tag } from '@/ui/kit';
import { ModelDialog } from './model-dialog';
import { ServiceDialog } from './service-dialog';

export default function Services() {
  const { branches } = useSession();
  const [view, setView] = useState<'services' | 'models'>('services');
  const [open, setOpen] = useState<Service | CarModel | 'new' | null>(null);
  const services = useApi<Service[]>('/services');
  const models = useApi<CarModel[]>('/car-models');
  const close = () => setOpen(null);
  const exceptionsText = ({ exceptions }: Service) => {
    if (!exceptions.length) return '';
    const names = exceptions.map((e) =>
      [
        models.data?.find((m) => m.id === e.modelId)?.name,
        branches.find((b) => b.id === e.branchId)?.nameAr,
      ]
        .filter(Boolean)
        .join('، '),
    );
    return `سعر مختلف: ${names.join(' / ')}`;
  };
  return (
    <Page
      title="الخدمات والأسعار"
      note="العميل بيشوف التعديل في الأبلكيشن على طول"
      actions={
        <button type="button" className="btn" onClick={() => setOpen('new')}>
          {view === 'services' ? 'خدمة جديدة' : 'موديل جديد'}
        </button>
      }
    >
      <Tabs
        label="القسم"
        value={view}
        onChange={setView}
        options={[
          ['services', 'الخدمات'],
          ['models', 'موديلات العربيات'],
        ]}
      />
      {view === 'services' ? (
        <Loaded from={services}>
          {(list) => (
            <section className="card list">
              <table>
                <thead>
                  <tr>
                    <th>الخدمة</th>
                    <th>النوع</th>
                    <th>المدة</th>
                    <th>السعر</th>
                    <th>الضمان</th>
                    <th>الأبلكيشن</th>
                  </tr>
                </thead>
                <tbody>
                  {list.map((s) => (
                    <tr key={s.id}>
                      <td>
                        <button type="button" className="link" onClick={() => setOpen(s)}>
                          {s.nameAr}
                        </button>
                        <div className="mute small">{exceptionsText(s)}</div>
                      </td>
                      <td>{serviceKind[s.kind]}</td>
                      <td>{s.durationMinutes} دقيقة</td>
                      <td>
                        <Money value={s.price} />
                      </td>
                      <td>{s.warrantyDays ? `${s.warrantyDays} يوم` : 'من غير'}</td>
                      <td>
                        <Tag of={s.visible ? ['ظاهرة', 'good'] : ['مخفية', 'quiet']} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!list.length && <Empty>لسه مفيش خدمات. ضيف أول خدمة.</Empty>}
            </section>
          )}
        </Loaded>
      ) : (
        <Loaded from={models}>
          {(list) => (
            <section className="card list">
              <table>
                <thead>
                  <tr>
                    <th>الماركة</th>
                    <th>الموديل</th>
                    <th>السنين</th>
                    <th>الحالة</th>
                  </tr>
                </thead>
                <tbody>
                  {list.map((m) => (
                    <tr key={m.id}>
                      <td>{m.make}</td>
                      <td>
                        <button type="button" className="link" onClick={() => setOpen(m)}>
                          {m.name}
                        </button>
                      </td>
                      <td>
                        من {m.yearFrom} لحد {m.yearTo ?? 'دلوقتي'}
                      </td>
                      <td>
                        <Tag of={m.active ? ['شغال', 'good'] : ['موقوف', 'quiet']} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}
        </Loaded>
      )}
      {open && view === 'services' && (
        <ServiceDialog
          service={open === 'new' ? null : (open as Service)}
          models={models.data ?? []}
          onClose={close}
          onChanged={() => void services.mutate()}
        />
      )}
      {open && view === 'models' && (
        <ModelDialog
          model={open === 'new' ? null : (open as CarModel)}
          onClose={close}
          onDone={() => {
            close();
            void models.mutate();
          }}
        />
      )}
    </Page>
  );
}
