'use client';

import { useState } from 'react';
import { api, query } from '@/lib/api';
import { formatMoment, latinDigits } from '@/lib/format';
import { useSession } from '@/lib/session-context';
import { movementKind } from '@/lib/texts';
import type { Movement, Part, Permission, StockRow, Warehouse } from '@/lib/types';
import { useApi } from '@/lib/use-api';
import {
  Check,
  Code,
  Dialog,
  Empty,
  Facts,
  Field,
  Form,
  Loaded,
  Money,
  NumberField,
  Tabs,
  Tag,
  useSettled,
} from '@/ui/kit';
import { Labels } from './labels';
import { PartForm } from './part-form';

type Can = (permission: Permission) => boolean;

export function StockList({ warehouse, can }: { warehouse: Warehouse; can: Can }) {
  const [text, setText] = useState('');
  const [low, setLow] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const search = useSettled(latinDigits(text.trim()));
  const rows = useApi<StockRow[]>(`/stock${query({ warehouseId: warehouse.id, search, low })}`);
  const seesCost = can('stock.view_cost');
  const open = rows.data?.find((r) => r.partId === openId);
  return (
    <>
      <div className="card row" style={{ alignItems: 'end' }}>
        <Field
          label="ابحث"
          type="search"
          placeholder="الاسم أو الرقم، أو اقرا الباركود"
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
        <Check
          label="القطع اللي قربت تخلص بس"
          checked={low}
          onChange={(e) => setLow(e.target.checked)}
        />
      </div>
      <Loaded from={rows}>
        {(list) =>
          list.length ? (
            <section className="card list">
              <table>
                <thead>
                  <tr>
                    <th>القطعة</th>
                    <th>الرقم</th>
                    <th>موجود</th>
                    <th>محجوز</th>
                    <th>متاح</th>
                    <th>حد التنبيه</th>
                    {seesCost && <th>سعر الجملة</th>}
                    <th>سعر البيع</th>
                    <th>الحالة</th>
                  </tr>
                </thead>
                <tbody>
                  {list.map((row) => (
                    <tr key={row.partId} className={row.low ? 'low' : undefined}>
                      <td>
                        <button
                          type="button"
                          className="link"
                          onClick={() => setOpenId(row.partId)}
                        >
                          {row.nameAr}
                        </button>
                      </td>
                      <td>
                        <Code>{row.sku}</Code>
                      </td>
                      <td className="n">{row.onHand}</td>
                      <td className="n">{row.reserved}</td>
                      <td className="n">
                        <b>{row.available}</b>
                      </td>
                      <td className="n">{row.alertAt}</td>
                      {seesCost && (
                        <td>
                          <Money value={row.averageCost ?? 0} />
                        </td>
                      )}
                      <td>
                        <Money value={row.salePrice} />
                      </td>
                      <td>
                        <Tag
                          of={
                            row.available <= 0
                              ? ['خلصت', 'bad']
                              : row.low
                                ? ['قربت تخلص', 'warn']
                                : ['متوفرة', 'good']
                          }
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          ) : (
            <Empty>
              {search || low
                ? 'مفيش قطع بالبحث ده.'
                : 'المخزن فاضي. القطعة بتظهر هنا بعد أول استلام.'}
            </Empty>
          )
        }
      </Loaded>
      {open && (
        <PartDialog
          row={open}
          warehouse={warehouse}
          can={can}
          onClose={() => setOpenId(null)}
          onChanged={() => void rows.mutate()}
        />
      )}
    </>
  );
}

function PartDialog({
  row,
  warehouse,
  can,
  onClose,
  onChanged,
}: {
  row: StockRow;
  warehouse: Warehouse;
  can: Can;
  onClose: () => void;
  onChanged: () => void;
}) {
  const { canSomewhere } = useSession();
  const [view, setView] = useState<'moves' | 'adjust' | 'alert' | 'labels'>('moves');
  const [editing, setEditing] = useState(false);
  const moves = useApi<Movement[]>(
    `/stock/movements${query({ warehouseId: warehouse.id, partId: row.partId })}`,
  );
  const parts = useApi<Part[]>(
    editing ? `/parts${query({ search: row.sku.length > 1 ? row.sku : row.nameAr })}` : null,
  );
  const part = parts.data?.find((p) => p.id === row.partId);
  const changed = () => {
    onChanged();
    void moves.mutate();
    setView('moves');
  };
  return (
    <Dialog title={row.nameAr} onClose={onClose} wide>
      <Facts
        of={[
          ['الرقم', <Code key="s">{row.sku}</Code>],
          ['الباركود', row.barcode && <Code>{row.barcode}</Code>],
          [
            'المخزن',
            `${warehouse.nameAr}: موجود ${row.onHand}، محجوز ${row.reserved}، متاح ${row.available}`,
          ],
        ]}
      />
      <div className="row sp">
        <Tabs
          label="القطعة"
          value={view}
          onChange={setView}
          options={[
            ['moves', 'الحركة'] as const,
            ...(can('stock.adjust')
              ? ([
                  ['adjust', 'تسوية جرد'],
                  ['alert', 'حد التنبيه'],
                ] as const)
              : []),
            ['labels', 'طباعة باركود'] as const,
          ]}
        />
        {canSomewhere('catalog.manage') && (
          <button type="button" className="btn o" onClick={() => setEditing(true)}>
            تعديل القطعة
          </button>
        )}
      </div>
      {view === 'moves' && (
        <Loaded from={moves}>
          {(list) => (
            <table>
              <thead>
                <tr>
                  <th>الوقت</th>
                  <th>الحركة</th>
                  <th>الكمية</th>
                  <th>بقى</th>
                  <th>مين</th>
                </tr>
              </thead>
              <tbody>
                {list.map((m) => (
                  <tr key={m.id}>
                    <td className="n">{formatMoment(m.createdAt)}</td>
                    <td>
                      {movementKind[m.kind] ?? m.kind}
                      {m.bookingNumber && ` (حجز ${m.bookingNumber})`}
                      {m.reason && <div className="mute small">{m.reason}</div>}
                    </td>
                    <td>
                      <bdi className="n" dir="ltr">
                        {signed(m.onHandDelta || m.reservedDelta)}
                      </bdi>
                    </td>
                    <td className="n">{m.onHandAfter}</td>
                    <td>{m.staff ?? 'النظام'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Loaded>
      )}
      {view === 'adjust' && (
        <Form
          submit="سجل الجرد"
          onSubmit={async (fields) => {
            await api.post('/stock/adjustments', {
              warehouseId: warehouse.id,
              partId: row.partId,
              counted: fields.number('counted'),
              reason: fields.text('reason'),
            });
            changed();
          }}
        >
          <div className="row">
            <NumberField
              label="العدد اللي عديته على الرف"
              name="counted"
              defaultValue={row.onHand}
              required
            />
            <Field label="السبب" name="reason" minLength={3} required />
          </div>
        </Form>
      )}
      {view === 'alert' && (
        <Form
          submit="حفظ"
          onSubmit={async (fields) => {
            await api.put(`/stock/warehouses/${warehouse.id}/parts/${row.partId}/alert`, {
              alertAt: fields.number('alertAt'),
            });
            changed();
          }}
        >
          <NumberField
            label="نبهني لما المتاح يوصل لـ"
            name="alertAt"
            defaultValue={row.alertAt}
            required
          />
        </Form>
      )}
      {view === 'labels' && <Labels row={row} />}
      {editing && part && (
        <PartForm
          part={part}
          onClose={() => setEditing(false)}
          onDone={() => {
            setEditing(false);
            void parts.mutate();
            onChanged();
          }}
        />
      )}
    </Dialog>
  );
}

const signed = (value: number) => (value > 0 ? `+${value}` : String(value));
