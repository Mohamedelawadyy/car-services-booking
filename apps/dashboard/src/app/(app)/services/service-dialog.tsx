'use client';

import { useState } from 'react';
import { api } from '@/lib/api';
import { latinDigits } from '@/lib/format';
import { useSession } from '@/lib/session-context';
import { serviceKind } from '@/lib/texts';
import type { CarModel, Service } from '@/lib/types';
import {
  Act,
  Area,
  Check,
  Dialog,
  Field,
  Form,
  NumberField,
  Select,
  Tabs,
  useToast,
} from '@/ui/kit';

interface Props {
  service: Service;
  models: CarModel[];
  onChanged: () => void;
}
const modelNames = (models: CarModel[]) =>
  models.map((m) => [m.id, `${m.make} ${m.name}`] as const);
/** 1500 typed on any keyboard, or null when it is empty. */
const amount = (text: string): number | null => (text.trim() ? Number(latinDigits(text)) : null);

export function ServiceDialog({
  service,
  models,
  onClose,
  onChanged,
}: Omit<Props, 'service'> & { service: Service | null; onClose: () => void }) {
  const toast = useToast();
  const [view, setView] = useState<'details' | 'prices' | 'rules'>('details');
  const saved = () => {
    toast('اتحفظ.');
    onChanged();
  };
  return (
    <Dialog title={service ? service.nameAr : 'خدمة جديدة'} onClose={onClose} wide>
      {service && (
        <Tabs
          label="الخدمة"
          value={view}
          onChange={setView}
          options={[
            ['details', 'البيانات'],
            ['prices', 'الأسعار'],
            ['rules', 'ميعاد التذكير'],
          ]}
        />
      )}
      {view === 'details' && (
        <Form
          submit="حفظ"
          onSubmit={async (fields) => {
            const body = {
              kind: fields.text('kind'),
              nameAr: fields.text('nameAr'),
              nameEn: fields.text('nameEn'),
              descriptionAr: fields.text('descriptionAr'),
              descriptionEn: fields.text('descriptionEn'),
              durationMinutes: fields.number('duration'),
              warrantyDays: fields.number('warranty'),
              visible: fields.checked('visible'),
            };
            if (service) await api.patch(`/services/${service.id}`, body);
            else await api.post('/services', { ...body, price: fields.number('price') });
            saved();
            if (!service) onClose();
          }}
        >
          <div className="row">
            <Field
              label="الاسم بالعربي"
              name="nameAr"
              defaultValue={service?.nameAr}
              minLength={2}
              required
            />
            <Field
              label="الاسم بالإنجليزي"
              name="nameEn"
              className="ltr"
              defaultValue={service?.nameEn}
              minLength={2}
              required
            />
          </div>
          <div className="row">
            <Select
              label="النوع"
              name="kind"
              defaultValue={service?.kind}
              options={Object.entries(serviceKind)}
            />
            <NumberField
              label="المدة (دقيقة)"
              name="duration"
              defaultValue={service?.durationMinutes ?? 60}
              required
            />
            <NumberField
              label="الضمان (أيام)"
              name="warranty"
              defaultValue={service?.warrantyDays ?? 0}
              required
            />
            {!service && <NumberField label="السعر (ج.م)" name="price" decimal required />}
          </div>
          <Area
            label="الوصف بالعربي"
            name="descriptionAr"
            rows={2}
            defaultValue={service?.descriptionAr}
          />
          <Area
            label="الوصف بالإنجليزي"
            name="descriptionEn"
            rows={2}
            dir="ltr"
            defaultValue={service?.descriptionEn}
          />
          <Check
            name="visible"
            label="تظهر للعميل في الأبلكيشن"
            defaultChecked={service?.visible ?? true}
          />
        </Form>
      )}
      {service && view === 'prices' && (
        <Prices service={service} models={models} onChanged={saved} />
      )}
      {service && view === 'rules' && <Rules service={service} models={models} onChanged={saved} />}
    </Dialog>
  );
}

/** One price for everyone, and others for a model, a branch, or both. */
function Prices({ service, models, onChanged }: Props) {
  const { branches } = useSession();
  const [price, setPrice] = useState(String(service.price));
  const [rows, setRows] = useState(() =>
    service.exceptions.map((e) => ({
      modelId: e.modelId ?? '',
      branchId: e.branchId ?? '',
      price: String(e.price),
    })),
  );
  const set = (index: number, change: Partial<(typeof rows)[number]>) =>
    setRows(rows.map((r, i) => (i === index ? { ...r, ...change } : r)));
  return (
    <div className="stack">
      <NumberField
        label="السعر الأساسي (ج.م)"
        value={price}
        onChange={(e) => setPrice(e.target.value)}
      />
      <h3>أسعار مختلفة</h3>
      {rows.map((row, index) => (
        <div key={index} className="row" style={{ alignItems: 'end' }}>
          <Select
            label="الموديل"
            empty="كل الموديلات"
            value={row.modelId}
            options={modelNames(models)}
            onChange={(e) => set(index, { modelId: e.target.value })}
          />
          <Select
            label="الفرع"
            empty="كل الفروع"
            value={row.branchId}
            options={branches.map((b) => [b.id, b.nameAr])}
            onChange={(e) => set(index, { branchId: e.target.value })}
          />
          <NumberField
            label="السعر"
            value={row.price}
            onChange={(e) => set(index, { price: e.target.value })}
          />
          <button
            type="button"
            className="btn o danger"
            onClick={() => setRows(rows.filter((_, i) => i !== index))}
          >
            شيل
          </button>
        </div>
      ))}
      <div className="row">
        <button
          type="button"
          className="btn o"
          onClick={() => setRows([...rows, { modelId: '', branchId: '', price }])}
        >
          سعر لموديل أو فرع
        </button>
        <Act
          run={async () => {
            await api.put(`/services/${service.id}/prices`, {
              price: amount(price),
              exceptions: rows.map((r) => ({
                modelId: r.modelId || null,
                branchId: r.branchId || null,
                price: amount(r.price),
              })),
            });
            onChanged();
          }}
        >
          حفظ الأسعار
        </Act>
      </div>
    </div>
  );
}

/** When the app tells the customer that this service is due again. */
function Rules({ service, models, onChanged }: Props) {
  const [rows, setRows] = useState(() =>
    service.rules.map((r) => ({
      modelId: r.modelId ?? '',
      everyKm: r.everyKm?.toString() ?? '',
      everyMonths: r.everyMonths?.toString() ?? '',
    })),
  );
  const set = (index: number, change: Partial<(typeof rows)[number]>) =>
    setRows(rows.map((r, i) => (i === index ? { ...r, ...change } : r)));
  return (
    <div className="stack">
      <p className="mute">
        الأبلكيشن بيفكر العميل بالخدمة دي على حسب العداد أو الوقت، اللي ييجي الأول.
      </p>
      {rows.map((row, index) => (
        <div key={index} className="row" style={{ alignItems: 'end' }}>
          <Select
            label="الموديل"
            empty="كل الموديلات"
            value={row.modelId}
            options={modelNames(models)}
            onChange={(e) => set(index, { modelId: e.target.value })}
          />
          <NumberField
            label="كل كام كم"
            value={row.everyKm}
            onChange={(e) => set(index, { everyKm: e.target.value })}
          />
          <NumberField
            label="كل كام شهر"
            value={row.everyMonths}
            onChange={(e) => set(index, { everyMonths: e.target.value })}
          />
          <button
            type="button"
            className="btn o danger"
            onClick={() => setRows(rows.filter((_, i) => i !== index))}
          >
            شيل
          </button>
        </div>
      ))}
      <div className="row">
        <button
          type="button"
          className="btn o"
          onClick={() => setRows([...rows, { modelId: '', everyKm: '10000', everyMonths: '6' }])}
        >
          إضافة ميعاد
        </button>
        <Act
          run={async () => {
            await api.put(`/services/${service.id}/rules`, {
              rules: rows.map((r) => ({
                modelId: r.modelId || null,
                everyKm: amount(r.everyKm),
                everyMonths: amount(r.everyMonths),
              })),
            });
            onChanged();
          }}
        >
          حفظ المواعيد
        </Act>
      </div>
    </div>
  );
}
