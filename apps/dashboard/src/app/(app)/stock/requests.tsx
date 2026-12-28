'use client';

import { useState } from 'react';
import { api, query } from '@/lib/api';
import { latinDigits } from '@/lib/format';
import type { PartRequest, Warehouse } from '@/lib/types';
import { useApi } from '@/lib/use-api';
import { Act, Code, Dialog, Empty, Field, Form, Loaded, Tag } from '@/ui/kit';

/** Parts that customers agreed to and technicians wait for. */
export function Requests({ warehouse, canMove }: { warehouse: Warehouse; canMove: boolean }) {
  const requests = useApi<PartRequest[]>(
    `/stock/requests${query({ warehouseId: warehouse.id })}`,
    30_000,
  );
  const [issuing, setIssuing] = useState<PartRequest | null>(null);
  const [releasing, setReleasing] = useState<PartRequest | null>(null);
  const done = () => {
    setIssuing(null);
    setReleasing(null);
    void requests.mutate();
  };
  return (
    <>
      <Loaded from={requests}>
        {(list) =>
          list.length ? (
            <section className="card list">
              <table>
                <thead>
                  <tr>
                    <th>القطعة</th>
                    <th>الكمية</th>
                    <th>العربية</th>
                    <th>الفني</th>
                    <th>الحالة</th>
                    <th aria-label="إجراءات" />
                  </tr>
                </thead>
                <tbody>
                  {list.map((r) => (
                    <tr key={r.itemId}>
                      <td>
                        <b>{r.nameAr}</b>
                        <div className="mute small">
                          <Code>{r.sku}</Code>
                        </div>
                      </td>
                      <td className="n">{r.quantity}</td>
                      <td>
                        {r.vehicle.model} <Code>{r.vehicle.plate}</Code>
                        <div className="mute small">حجز {r.bookingNumber}</div>
                      </td>
                      <td>{r.technician ?? 'لسه مفيش'}</td>
                      <td>
                        <Tag of={r.inStock ? ['محجوزة هنا', 'good'] : ['محتاجة توفير', 'warn']} />
                      </td>
                      <td>
                        {canMove && (
                          <div className="row">
                            {r.inStock ? (
                              <>
                                <button
                                  type="button"
                                  className="btn s"
                                  onClick={() => setIssuing(r)}
                                >
                                  صرف للفني
                                </button>
                                <button
                                  type="button"
                                  className="btn o s"
                                  onClick={() => setReleasing(r)}
                                >
                                  فك الحجز
                                </button>
                              </>
                            ) : (
                              <Act
                                className="btn o s"
                                run={async () => {
                                  await api.post(`/stock/requests/${r.itemId}/reserve`, {
                                    warehouseId: warehouse.id,
                                  });
                                  done();
                                }}
                              >
                                احجزها من هنا
                              </Act>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          ) : (
            <Empty>مفيش طلبات مستنية.</Empty>
          )
        }
      </Loaded>
      {issuing && (
        <Dialog
          title={`صرف ${issuing.nameAr} (${issuing.quantity})`}
          onClose={() => setIssuing(null)}
        >
          <Form
            submit="صرف"
            onSubmit={async (fields) => {
              await api.post(`/stock/requests/${issuing.itemId}/issue`, {
                barcode: latinDigits(fields.text('barcode')) || undefined,
              });
              done();
            }}
          >
            <Field
              label="اقرا باركود القطعة (اختياري)"
              name="barcode"
              className="ltr"
              autoComplete="off"
              help="بيتأكد إن دي القطعة الصح قبل ما تخرج."
            />
          </Form>
        </Dialog>
      )}
      {releasing && (
        <Dialog title={`فك حجز ${releasing.nameAr}`} onClose={() => setReleasing(null)}>
          <Form
            submit="فك الحجز"
            onSubmit={async (fields) => {
              await api.post(`/stock/requests/${releasing.itemId}/release`, {
                reason: fields.text('reason'),
              });
              done();
            }}
          >
            <Field label="السبب" name="reason" minLength={3} required />
          </Form>
        </Dialog>
      )}
    </>
  );
}
