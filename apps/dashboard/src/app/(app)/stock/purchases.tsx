'use client';

import { useState } from 'react';
import { api, query } from '@/lib/api';
import { formatDate } from '@/lib/format';
import type { Purchase, Warehouse } from '@/lib/types';
import { useApi } from '@/lib/use-api';
import { Check, Code, Dialog, Empty, Form, Loaded, Money, NumberField, Tag } from '@/ui/kit';

const missing = (p: Purchase) => p.items.filter((i) => i.unitCost === null);

export function Purchases({ warehouse, seesCost }: { warehouse: Warehouse; seesCost: boolean }) {
  const [missingCost, setMissingCost] = useState(false);
  const [pricing, setPricing] = useState<Purchase | null>(null);
  const purchases = useApi<Purchase[]>(
    `/stock/purchases${query({ warehouseId: warehouse.id, missingCost })}`,
  );
  return (
    <>
      {seesCost && (
        <Check
          label="اللي ناقصها سعر الجملة بس"
          checked={missingCost}
          onChange={(event) => setMissingCost(event.target.checked)}
        />
      )}
      <Loaded from={purchases}>
        {(list) =>
          list.length ? (
            <section className="card list">
              <table>
                <thead>
                  <tr>
                    <th>التاريخ</th>
                    <th>المورد</th>
                    <th>رقم الفاتورة</th>
                    <th>القطع</th>
                    {seesCost && <th>التكلفة</th>}
                  </tr>
                </thead>
                <tbody>
                  {list.map((p) => (
                    <tr key={p.id}>
                      <td>{formatDate(p.receivedAt)}</td>
                      <td>{p.supplier.name}</td>
                      <td>
                        <Code>{p.supplierNumber}</Code>
                      </td>
                      <td>{p.items.map((i) => `${i.nameAr} (${i.quantity})`).join('، ')}</td>
                      {seesCost && (
                        <td>
                          {missing(p).length ? (
                            <span className="row">
                              <Tag of={['ناقص سعر', 'warn']} />
                              <button
                                type="button"
                                className="btn o s"
                                onClick={() => setPricing(p)}
                              >
                                اكتب السعر
                              </button>
                            </span>
                          ) : (
                            <Money
                              value={p.items.reduce(
                                (sum, i) => sum + i.quantity * (i.unitCost ?? 0),
                                0,
                              )}
                            />
                          )}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          ) : (
            <Empty>مفيش بضاعة مستلمة هنا.</Empty>
          )
        }
      </Loaded>
      {pricing && (
        <Dialog title={`أسعار الجملة، ${pricing.supplier.name}`} onClose={() => setPricing(null)}>
          <Form
            submit="حفظ الأسعار"
            onSubmit={async (fields) => {
              await api.put(`/stock/purchases/${pricing.id}/costs`, {
                items: missing(pricing).map((i) => ({
                  partId: i.partId,
                  unitCost: fields.number(i.partId),
                })),
              });
              setPricing(null);
              void purchases.mutate();
            }}
          >
            {missing(pricing).map((i) => (
              <NumberField
                key={i.partId}
                label={`${i.nameAr}، سعر القطعة (ج.م)`}
                name={i.partId}
                decimal
                required
              />
            ))}
          </Form>
        </Dialog>
      )}
    </>
  );
}
