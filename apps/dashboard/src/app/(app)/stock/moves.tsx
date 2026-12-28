'use client';

import { useState } from 'react';
import { api, ApiError } from '@/lib/api';
import { latinDigits } from '@/lib/format';
import type { Part, Person, Warehouse } from '@/lib/types';
import { useApi } from '@/lib/use-api';
import { Code, Dialog, Field, Form, Select } from '@/ui/kit';
import { PartPicker } from '@/ui/part-picker';

interface Line {
  part: Part;
  quantity: string;
  cost: string;
}

/** Reading the same barcode again counts one more. */
const added = (lines: Line[], part: Part): Line[] =>
  lines.some((l) => l.part.id === part.id)
    ? lines.map((l) =>
        l.part.id === part.id ? { ...l, quantity: String(Number(l.quantity) + 1) } : l,
      )
    : [...lines, { part, quantity: '1', cost: '' }];

function Lines({
  lines,
  onChange,
  withCost,
}: {
  lines: Line[];
  onChange: (lines: Line[]) => void;
  withCost: boolean;
}) {
  const set = (id: string, change: Partial<Line>) =>
    onChange(lines.map((l) => (l.part.id === id ? { ...l, ...change } : l)));
  const box = { className: 'in', required: true, style: { width: 110 }, autoComplete: 'off' };
  return (
    <>
      <PartPicker label="ضيف قطعة" onPick={(part) => onChange(added(lines, part))} />
      {lines.length > 0 && (
        <table>
          <thead>
            <tr>
              <th>القطعة</th>
              <th>الكمية</th>
              {withCost && <th>سعر الجملة للقطعة</th>}
              <th aria-label="إجراءات" />
            </tr>
          </thead>
          <tbody>
            {lines.map(({ part, quantity, cost }) => (
              <tr key={part.id}>
                <td>
                  {part.nameAr}{' '}
                  <span className="mute">
                    <Code>{part.sku}</Code>
                  </span>
                </td>
                <td>
                  <input
                    {...box}
                    aria-label={`كمية ${part.nameAr}`}
                    inputMode="numeric"
                    pattern="[1-9][0-9]*"
                    title="رقم صحيح"
                    value={quantity}
                    onChange={(e) => set(part.id, { quantity: latinDigits(e.target.value) })}
                  />
                </td>
                {withCost && (
                  <td>
                    <input
                      {...box}
                      required={false}
                      aria-label={`سعر جملة ${part.nameAr}`}
                      inputMode="decimal"
                      pattern="[0-9]+([.][0-9]{1,2})?"
                      title="رقم، زي 250 أو 99.5"
                      value={cost}
                      onChange={(e) => set(part.id, { cost: latinDigits(e.target.value) })}
                    />
                  </td>
                )}
                <td>
                  <button
                    type="button"
                    className="btn o s danger"
                    onClick={() => onChange(lines.filter((l) => l.part.id !== part.id))}
                  >
                    شيل
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}

export function ReceiveDialog({
  warehouse,
  seesCost,
  onClose,
  onDone,
}: {
  warehouse: Warehouse;
  seesCost: boolean;
  onClose: () => void;
  onDone: () => void;
}) {
  const suppliers = useApi<Person[]>('/suppliers');
  const [supplierId, setSupplierId] = useState('');
  const [adding, setAdding] = useState(false);
  const [lines, setLines] = useState<Line[]>([]);
  return (
    <Dialog title={`استلام بضاعة في ${warehouse.nameAr}`} onClose={onClose} wide>
      <Form
        submit="سجل الاستلام"
        onSubmit={async (fields) => {
          if (!lines.length) throw new ApiError(0, 'no_parts');
          await api.post('/stock/purchases', {
            supplierId,
            warehouseId: warehouse.id,
            supplierNumber: fields.text('number'),
            items: lines.map((l) => ({
              partId: l.part.id,
              quantity: Number(l.quantity),
              ...(l.cost ? { unitCost: Number(l.cost) } : {}),
            })),
          });
          onDone();
        }}
      >
        <div className="row" style={{ alignItems: 'end' }}>
          <Select
            label="المورد"
            empty="اختار"
            required
            value={supplierId}
            options={(suppliers.data ?? []).map((s) => [s.id, s.name])}
            onChange={(event) => setSupplierId(event.target.value)}
          />
          <button type="button" className="btn o" onClick={() => setAdding(true)}>
            مورد جديد
          </button>
          <Field label="رقم فاتورة المورد" name="number" maxLength={60} autoComplete="off" />
        </div>
        <Lines lines={lines} onChange={setLines} withCost={seesCost} />
        {!seesCost && <p className="mute">سعر الجملة هتكمله الحسابات بعدين.</p>}
      </Form>
      {adding && (
        <Dialog title="مورد جديد" onClose={() => setAdding(false)}>
          <Form
            submit="حفظ المورد"
            onSubmit={async (fields) => {
              const { id } = await api.post<Person>('/suppliers', {
                name: fields.text('name'),
                phone: fields.optional('phone'),
              });
              await suppliers.mutate();
              setSupplierId(id);
              setAdding(false);
            }}
          >
            <Field label="الاسم" name="name" minLength={2} required />
            <Field label="التليفون (اختياري)" name="phone" className="ltr" />
          </Form>
        </Dialog>
      )}
    </Dialog>
  );
}

export function TransferDialog({
  list,
  from,
  onClose,
  onDone,
}: {
  list: Warehouse[];
  from: Warehouse;
  onClose: () => void;
  onDone: () => void;
}) {
  const [lines, setLines] = useState<Line[]>([]);
  const options = list.map((w) => [w.id, w.nameAr] as const);
  return (
    <Dialog title="تحويل بين المخازن" onClose={onClose} wide>
      <Form
        submit="سجل التحويل"
        onSubmit={async (fields) => {
          if (!lines.length) throw new ApiError(0, 'no_parts');
          await api.post('/stock/transfers', {
            fromWarehouseId: fields.text('from'),
            toWarehouseId: fields.text('to'),
            items: lines.map((l) => ({ partId: l.part.id, quantity: Number(l.quantity) })),
          });
          onDone();
        }}
      >
        <div className="row">
          <Select label="من" name="from" defaultValue={from.id} options={options} />
          <Select
            label="إلى"
            name="to"
            defaultValue={list.find((w) => w.id !== from.id)?.id}
            options={options}
          />
        </div>
        <Lines lines={lines} onChange={setLines} withCost={false} />
      </Form>
    </Dialog>
  );
}
