'use client';

import { useState } from 'react';
import { api, query } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { useSession } from '@/lib/session-context';
import { itemKind } from '@/lib/texts';
import type { History, ItemKind, Named, Part, Service } from '@/lib/types';
import { useApi } from '@/lib/use-api';
import { Area, Code, Dialog, Field, Form, Money, NumberField, Select, Tabs } from '@/ui/kit';
import { PartPicker } from '@/ui/part-picker';
import type { OrderProps } from './page';

/** Extra work. The customer is asked before anything is done. */
export function AddItem({ order, update, onClose }: OrderProps & { onClose: () => void }) {
  const { canSomewhere } = useSession();
  const [kind, setKind] = useState<ItemKind>('PART');
  const [part, setPart] = useState<Part | null>(null);
  const services = useApi<Service[]>(
    `/catalog/services${query({ modelId: order.vehicle.model.id, branchId: order.branch.id })}`,
  );
  const history = useApi<History>(
    canSomewhere('customers.view') ? `/vehicles/${order.vehicle.id}/history` : null,
  );
  const warranties =
    history.data?.warranties.filter((w) => w.valid && (kind === 'LABOUR' || w.kind === kind)) ?? [];

  return (
    <Dialog title="إضافة لأمر الشغل" onClose={onClose}>
      <Tabs
        label="النوع"
        value={kind}
        onChange={setKind}
        options={[
          ['PART', itemKind.PART],
          ['SERVICE', itemKind.SERVICE],
          ['LABOUR', itemKind.LABOUR],
        ]}
      />
      {kind === 'PART' && !part && <PartPicker modelId={order.vehicle.model.id} onPick={setPart} />}
      {(kind !== 'PART' || part) && (
        <Form
          key={kind}
          submit="ابعت للعميل يوافق"
          onSubmit={async (fields) => {
            const common = {
              quantity: kind === 'PART' ? fields.number('quantity') : 1,
              reason: fields.text('reason'),
              warrantyId: fields.optional('warranty'),
            };
            const item =
              kind === 'PART'
                ? { kind, partId: part?.id }
                : kind === 'SERVICE'
                  ? { kind, serviceId: fields.text('service') }
                  : {
                      kind,
                      description: fields.text('description'),
                      unitPrice: fields.number('price'),
                      warrantyDays: fields.number('warrantyDays'),
                    };
            await update(api.post(`/work-orders/${order.id}/items`, { ...item, ...common }));
            onClose();
          }}
        >
          {kind === 'PART' && part && (
            <>
              <div className="row sp">
                <span>
                  <b>{part.nameAr}</b> <Code>{part.sku}</Code>
                </span>
                <Money value={part.salePrice} />
                <button type="button" className="link" onClick={() => setPart(null)}>
                  قطعة تانية
                </button>
              </div>
              <Availability partId={part.id} />
              <NumberField label="الكمية" name="quantity" defaultValue="1" required />
            </>
          )}
          {kind === 'SERVICE' && (
            <Select
              label="الخدمة"
              name="service"
              empty="اختار"
              required
              options={(services.data ?? []).map((s) => [s.id, `${s.nameAr}، ${s.price} ج.م`])}
            />
          )}
          {kind === 'LABOUR' && (
            <>
              <Field
                label="المصنعية"
                name="description"
                placeholder="تركيب تيل فرامل أمامي"
                minLength={2}
                required
              />
              <div className="row">
                <NumberField label="السعر" name="price" decimal required />
                <NumberField label="الضمان (أيام)" name="warrantyDays" defaultValue="0" required />
              </div>
            </>
          )}
          <Area label="السبب (العميل بيشوفه)" name="reason" rows={2} maxLength={500} />
          {warranties.length > 0 && (
            <Select
              label="تحت ضمان قديم؟ لو اخترته السعر هيبقى صفر"
              name="warranty"
              empty="لا"
              options={warranties.map((w) => [w.id, `${w.nameAr}، لحد ${formatDate(w.endsOn)}`])}
            />
          )}
        </Form>
      )}
    </Dialog>
  );
}

/** How many are free here and in the other warehouses. */
function Availability({ partId }: { partId: string }) {
  const rows = useApi<{ warehouse: Named; available: number }[]>(`/parts/${partId}/availability`);
  if (!rows.data) return null;
  const some = rows.data.filter((r) => r.available > 0);
  return (
    <p className={some.length ? 'mute' : 'error'}>
      {some.length
        ? `المتاح: ${some.map((r) => `${r.warehouse.nameAr} ${r.available}`).join('، ')}`
        : 'القطعة دي خلصانة من كل المخازن.'}
    </p>
  );
}
