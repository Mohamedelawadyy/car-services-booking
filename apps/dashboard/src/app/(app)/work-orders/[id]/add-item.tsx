'use client';

import { useState } from 'react';
import { api, query } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { useSession } from '@/lib/session-context';
import { itemKind } from '@/lib/texts';
import type { History, ItemKind, Named, Part, Service, WorkOrder } from '@/lib/types';
import { useApi } from '@/lib/use-api';
import {
  Area,
  Code,
  Dialog,
  Field,
  Form,
  Money,
  NumberField,
  Select,
  Tabs,
  useToast,
} from '@/ui/kit';
import { PhotoPicker, photoForm } from '@/ui/photo-button';
import { PartPicker } from '@/ui/part-picker';
import type { OrderProps } from './page';

/** Extra work. The customer is asked before anything is done. */
export function AddItem({ order, update, onClose }: OrderProps & { onClose: () => void }) {
  const { canSomewhere, isOn } = useSession();
  const [photo, setPhoto] = useState<File | null>(null);
  const toast = useToast();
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
            const path = `/work-orders/${order.id}`;
            const before = new Set(order.items.map((i) => i.id));
            const added = await api.post<WorkOrder>(`${path}/items`, { ...item, ...common });
            await update(Promise.resolve(added));
            onClose();
            const itemId = added.items.find((i) => !before.has(i.id))?.id;
            if (!photo || !itemId) return;
            try {
              await update(api.upload(`${path}/photos`, photoForm(photo, { itemId })));
            } catch {
              // The item is with the customer already, so only the photo is left to do.
              toast('البند اتبعت، بس الصورة ما اترفعتش. ضيفها من جدول البنود.', true);
            }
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
          {isOn('item_photos') && (
            <PhotoPicker label="صورة القطعة التالفة (العميل بيشوفها جنب السعر)" onPick={setPhoto} />
          )}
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
