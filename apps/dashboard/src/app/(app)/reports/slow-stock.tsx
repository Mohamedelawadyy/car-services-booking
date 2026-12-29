'use client';

import { useState } from 'react';
import { downloadCsv } from '@/lib/download';
import { formatDate, formatMoney, formatNumber, localDay } from '@/lib/format';
import type { SlowParts } from '@/lib/types';
import { useApi } from '@/lib/use-api';
import { Code, Empty, Loaded, Money, Tabs } from '@/ui/kit';
import { Figure } from './figure';

/** Money that sits on the shelf. */
export function SlowStock() {
  const [days, setDays] = useState<'60' | '90' | '180' | '365'>('90');
  const report = useApi<SlowParts>(`/reports/slow-parts?days=${days}`);
  return (
    <>
      <Tabs
        label="ما خرجتش من المخزن من"
        value={days}
        onChange={setDays}
        options={[
          ['60', 'شهرين'],
          ['90', '3 شهور'],
          ['180', '6 شهور'],
          ['365', 'سنة'],
        ]}
      />
      <Loaded from={report}>
        {({ count, value, parts }) => (
          <>
            <div className="figures">
              <Figure name="فلوس واقفة في المخزن" value={formatMoney(value)} />
              <Figure name="أصناف" value={formatNumber(count)} />
            </div>
            <section className="card list">
              {parts.length ? (
                <table>
                  <thead>
                    <tr>
                      <th>القطعة</th>
                      <th>المخزن</th>
                      <th>الموجود</th>
                      <th>قيمتها بالجملة</th>
                      <th>آخر مرة خرجت</th>
                    </tr>
                  </thead>
                  <tbody>
                    {parts.map((part) => (
                      <tr key={`${part.partId}${part.warehouseAr}`}>
                        <td>
                          {part.nameAr}{' '}
                          <span className="mute small">
                            <Code>{part.sku}</Code>
                          </span>
                        </td>
                        <td>{part.warehouseAr}</td>
                        <td className="n">{part.onHand}</td>
                        <td>
                          <Money value={part.value} />
                        </td>
                        <td>
                          {part.lastOutAt
                            ? formatDate(part.lastOutAt)
                            : `ولا مرة، موجودة من ${formatDate(part.since)}`}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <Empty>مفيش قطع راكدة. كل حاجة بتتحرك.</Empty>
              )}
            </section>
            {parts.length > 0 && (
              <div>
                <button
                  type="button"
                  className="btn o"
                  onClick={() =>
                    downloadCsv(`slow-parts-${localDay()}`, [
                      ['القطعة', 'الرقم', 'المخزن', 'الموجود', 'القيمة', 'آخر مرة خرجت'],
                      ...parts.map((p) => [
                        p.nameAr,
                        p.sku,
                        p.warehouseAr,
                        p.onHand,
                        p.value,
                        p.lastOutAt ? localDay(p.lastOutAt) : '',
                      ]),
                    ])
                  }
                >
                  تنزيل (CSV)
                </button>
              </div>
            )}
          </>
        )}
      </Loaded>
    </>
  );
}
