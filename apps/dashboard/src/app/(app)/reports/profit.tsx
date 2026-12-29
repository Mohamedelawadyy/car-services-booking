'use client';

import { query } from '@/lib/api';
import { downloadCsv } from '@/lib/download';
import { formatMoney } from '@/lib/format';
import type { ProfitReport } from '@/lib/types';
import { useApi } from '@/lib/use-api';
import { Code, Empty, Loaded, Money } from '@/ui/kit';
import { Figure } from './figure';

type Row = ProfitReport['branches'][number];
const COLUMNS: [string, (row: Row) => number][] = [
  ['بيع القطع', (r) => r.partsSales],
  ['الخدمات والمصنعية', (r) => r.workSales],
  ['الخصومات', (r) => 0 - r.discounts],
  ['ضريبة القيمة المضافة', (r) => 0 - r.vat],
  ['إشعارات الخصم', (r) => 0 - r.credited],
  ['تكلفة القطع', (r) => 0 - r.partsCost],
  ['الربح', (r) => r.profit],
];

/** What is left after the parts, before the expenses that the system does not know. */
export function Profit({ from, to }: { from: string; to: string }) {
  const report = useApi<ProfitReport>(`/reports/profit${query({ from, to })}`);
  return (
    <Loaded from={report}>
      {({ branches, parts }) => {
        const sum = (read: (row: Row) => number) => branches.reduce((t, b) => t + read(b), 0);
        return (
          <>
            <div className="figures">
              <Figure name="الربح" value={formatMoney(sum((b) => b.profit))} />
              <Figure
                name="ربح القطع قبل الخصم"
                value={formatMoney(sum((b) => b.partsSales - b.partsCost))}
              />
              <Figure name="الخدمات والمصنعية" value={formatMoney(sum((b) => b.workSales))} />
              <Figure name="الخصومات" value={formatMoney(sum((b) => b.discounts))} />
            </div>
            <p className="mute">
              الربح هنا قبل المرتبات والإيجار والمصاريف، لأنها مش متسجلة في النظام.
            </p>
            <section className="card list">
              <table>
                <thead>
                  <tr>
                    <th>الفرع</th>
                    {COLUMNS.map(([name]) => (
                      <th key={name}>{name}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {branches.map((branch) => (
                    <tr key={branch.id}>
                      <td>{branch.nameAr}</td>
                      {COLUMNS.map(([name, read]) => (
                        <td key={name}>
                          <Money value={read(branch)} />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
            <section className="card list">
              <h2 style={{ padding: 12 }}>أكتر القطع ربحًا (قبل الخصم على الفاتورة)</h2>
              {parts.length ? (
                <table>
                  <thead>
                    <tr>
                      <th>القطعة</th>
                      <th>اتباع</th>
                      <th>البيع</th>
                      <th>التكلفة</th>
                      <th>الربح</th>
                      <th>النسبة</th>
                    </tr>
                  </thead>
                  <tbody>
                    {parts.map((part) => (
                      <tr key={part.sku}>
                        <td>
                          {part.nameAr}{' '}
                          <span className="mute small">
                            <Code>{part.sku}</Code>
                          </span>
                        </td>
                        <td className="n">{part.quantity}</td>
                        <td>
                          <Money value={part.sales} />
                        </td>
                        <td>
                          <Money value={part.cost} />
                        </td>
                        <td>
                          <Money value={part.profit} />
                        </td>
                        <td className="n">
                          {part.sales > 0 && `${Math.round((part.profit / part.sales) * 100)}%`}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <Empty>مفيش قطع اتباعت في الفترة دي.</Empty>
              )}
            </section>
            <div>
              <button
                type="button"
                className="btn o"
                onClick={() =>
                  downloadCsv(`profit-${from}-${to}`, [
                    ['الفرع', ...COLUMNS.map(([name]) => name)],
                    ...branches.map((b) => [b.nameAr, ...COLUMNS.map(([, read]) => read(b))]),
                  ])
                }
              >
                تنزيل (CSV)
              </button>
            </div>
          </>
        );
      }}
    </Loaded>
  );
}
