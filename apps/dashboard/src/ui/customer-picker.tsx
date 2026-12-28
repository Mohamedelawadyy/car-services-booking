'use client';

import { useState } from 'react';
import { api, query } from '@/lib/api';
import { formatPhone } from '@/lib/format';
import type { CarModel, Customer } from '@/lib/types';
import { useApi } from '@/lib/use-api';
import { Code, Dialog, Empty, Field, Form, NumberField, Select, useSettled } from './kit';

/** Finds a customer by name, mobile, plate or chassis, or registers a new one. */
export function CustomerPicker({
  onPick,
  canCreate,
}: {
  onPick: (customer: Customer) => void;
  canCreate: boolean;
}) {
  const [text, setText] = useState('');
  const [creating, setCreating] = useState(false);
  const search = useSettled(text.trim());
  const found = useApi<Customer[]>(search.length >= 3 ? `/customers${query({ search })}` : null);
  return (
    <div className="stack">
      <div className="row" style={{ alignItems: 'end' }}>
        <Field
          label="ابحث عن العميل"
          type="search"
          placeholder="الاسم أو الموبايل أو اللوحة أو الشاسيه"
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
        {canCreate && (
          <button type="button" className="btn o" onClick={() => setCreating(true)}>
            عميل جديد
          </button>
        )}
      </div>
      {found.error && <p className="error">{found.error.message}</p>}
      {found.data?.length === 0 && <Empty>مفيش عميل بالبيانات دي.</Empty>}
      {!!found.data?.length && (
        <table>
          <tbody>
            {found.data.map((customer) => (
              <tr key={customer.id}>
                <td>
                  <button type="button" className="link" onClick={() => onPick(customer)}>
                    {customer.name}
                  </button>
                </td>
                <td>
                  <Code>{formatPhone(customer.phone)}</Code>
                </td>
                <td className="mute">
                  {customer.vehicles.map((v) => `${v.model.name} ${v.plate}`).join('، ')}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {creating && (
        <Dialog title="عميل جديد" onClose={() => setCreating(false)}>
          <Form
            submit="حفظ العميل"
            onSubmit={async (fields) => {
              const customer = await api.post<Customer>('/customers', {
                name: fields.text('name'),
                phone: fields.text('phone'),
                email: fields.optional('email'),
              });
              setCreating(false);
              onPick(customer);
            }}
          >
            <Field label="الاسم" name="name" required minLength={2} autoComplete="off" />
            <Field
              label="الموبايل"
              name="phone"
              type="tel"
              className="ltr"
              required
              autoComplete="off"
            />
            <Field
              label="الإيميل (اختياري)"
              name="email"
              type="email"
              className="ltr"
              autoComplete="off"
            />
          </Form>
        </Dialog>
      )}
    </div>
  );
}

export const modelOptions = (models: CarModel[]) =>
  models.map(
    (m) => [m.id, `${m.make} ${m.name} (${m.yearFrom} - ${m.yearTo ?? 'دلوقتي'})`] as const,
  );

export function AddVehicleDialog({
  customerId,
  onClose,
  onAdded,
}: {
  customerId: string;
  onClose: () => void;
  onAdded: () => void;
}) {
  const models = useApi<CarModel[]>('/catalog/car-models');
  return (
    <Dialog title="عربية جديدة" onClose={onClose}>
      <Form
        submit="حفظ العربية"
        onSubmit={async (fields) => {
          await api.post(`/customers/${customerId}/vehicles`, {
            modelId: fields.text('model'),
            year: fields.number('year'),
            plate: fields.text('plate'),
            chassisNumber: fields.text('chassis'),
            engineNumber: fields.text('engine'),
            odometer: fields.number('odometer'),
          });
          onAdded();
          onClose();
        }}
      >
        <div className="row">
          <Select
            label="الموديل"
            name="model"
            options={modelOptions(models.data ?? [])}
            empty="اختار"
            required
          />
          <NumberField label="سنة الصنع" name="year" required />
        </div>
        <div className="row">
          <Field label="اللوحة" name="plate" placeholder="ط ر ق 482" required autoComplete="off" />
          <NumberField label="العداد (كم)" name="odometer" required />
        </div>
        <div className="row">
          <Field label="رقم الشاسيه" name="chassis" className="ltr" required autoComplete="off" />
          <Field label="رقم الموتور" name="engine" className="ltr" required autoComplete="off" />
        </div>
      </Form>
    </Dialog>
  );
}
