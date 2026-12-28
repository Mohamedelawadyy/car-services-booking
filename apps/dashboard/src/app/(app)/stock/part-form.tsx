'use client';

import { useState } from 'react';
import { api } from '@/lib/api';
import type { CarModel, Part } from '@/lib/types';
import { useApi } from '@/lib/use-api';
import { Check, Dialog, Field, Form, NumberField, useToast } from '@/ui/kit';

export function PartForm({
  part,
  onClose,
  onDone,
}: {
  part?: Part;
  onClose: () => void;
  onDone: () => void;
}) {
  const toast = useToast();
  const models = useApi<CarModel[]>('/catalog/car-models');
  const [everyCar, setEveryCar] = useState(!part?.modelIds.length);
  return (
    <Dialog title={part ? 'تعديل القطعة' : 'قطعة جديدة'} onClose={onClose}>
      <Form
        submit="حفظ"
        onSubmit={async (fields) => {
          const body = {
            sku: fields.text('sku'),
            barcode: fields.optional('barcode'),
            nameAr: fields.text('nameAr'),
            nameEn: fields.text('nameEn'),
            salePrice: fields.number('salePrice'),
            warrantyDays: fields.number('warrantyDays'),
            modelIds: everyCar ? [] : fields.all('model'),
          };
          if (part) await api.patch(`/parts/${part.id}`, body);
          else {
            await api.post('/parts', body);
            toast('القطعة اتسجلت. هتظهر في المخزن بعد أول استلام.');
          }
          onDone();
        }}
      >
        <div className="row">
          <Field
            label="الاسم بالعربي"
            name="nameAr"
            defaultValue={part?.nameAr}
            minLength={2}
            required
          />
          <Field
            label="الاسم بالإنجليزي"
            name="nameEn"
            className="ltr"
            defaultValue={part?.nameEn}
            minLength={2}
            required
          />
        </div>
        <div className="row">
          <Field label="رقم القطعة" name="sku" className="ltr" defaultValue={part?.sku} required />
          <Field
            label="الباركود (اختياري)"
            name="barcode"
            className="ltr"
            autoComplete="off"
            defaultValue={part?.barcode ?? ''}
            // Readers end with Enter, which would save the form too early.
            onKeyDown={(event) => event.key === 'Enter' && event.preventDefault()}
          />
        </div>
        <div className="row">
          <NumberField
            label="سعر البيع (ج.م)"
            name="salePrice"
            decimal
            defaultValue={part?.salePrice}
            required
          />
          <NumberField
            label="الضمان (أيام)"
            name="warrantyDays"
            defaultValue={part?.warrantyDays ?? 0}
            required
          />
        </div>
        <Check
          label="مناسبة لكل الموديلات"
          checked={everyCar}
          onChange={(e) => setEveryCar(e.target.checked)}
        />
        {!everyCar && (
          <div className="stack" style={{ gap: 6 }}>
            {models.data?.map((m) => (
              <Check
                key={m.id}
                name="model"
                value={m.id}
                label={`${m.make} ${m.name}`}
                defaultChecked={part?.modelIds.includes(m.id)}
              />
            ))}
          </div>
        )}
      </Form>
    </Dialog>
  );
}
