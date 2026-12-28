'use client';

import { useState } from 'react';
import { query } from '@/lib/api';
import { toCsv } from '@/lib/csv';
import { formatMoney, formatNumber, localDay } from '@/lib/format';
import type { Report } from '@/lib/types';
import { useApi } from '@/lib/use-api';
import { Empty, Field, Loaded, Money, Page } from '@/ui/kit';

type Row = Report['branches'][number];

const COLUMNS: [string, (row: Row) => string | number][] = [
  ['الفرع', (r) => r.nameAr],
  ['الحجوزات', (r) => r.bookings.total],
  ['اتسلمت', (r) => r.bookings.delivered],
  ['اتلغت', (r) => r.bookings.cancelled],
  ['ما حضرش', (r) => r.bookings.noShow],
  ['الفواتير', (r) => r.invoices],
  ['الإيراد', (r) => r.revenue],
  ['تكلفة القطع', (r) => r.partsCost ?? ''],
  ['التقييم', (r) => r.rating?.average ?? ''],
  ['عدد التقييمات', (r) => r.rating?.count ?? 0],
];

export default function Reports() {
  const [from, setFrom] = useState(() => `${localDay().slice(0, 8)}01`);
  const [to, setTo] = useState(() => localDay());
  const report = useApi<Report>(`/reports${query({ from, to })}`);
  const download = (data: Report) => {
    const csv = toCsv([
      COLUMNS.map(([name]) => name),
      ...data.branches.map((row) => COLUMNS.map(([, read]) => read(row))),
    ]);
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    link.download = `report-${from}-${to}.csv`;
    link.click();
    URL.revokeObjectURL(link.href);
  };
  return (
    <Page
      title="التقارير"
      actions={
        <>
          <button
            type="button"
            className="btn o"
            disabled={!report.data}
            onClick={() => report.data && download(report.data)}
          >
            تنزيل (CSV)
          </button>
          <button type="button" className="btn o" onClick={() => print()}>
            طباعة
          </button>
        </>
      }
    >
      <div className="card row">
        <Field
          label="من"
          type="date"
          value={from}
          max={to}
          onChange={(e) => e.target.value && setFrom(e.target.value)}
        />
        <Field
          label="لحد"
          type="date"
          value={to}
          min={from}
          onChange={(e) => e.target.value && setTo(e.target.value)}
        />
      </div>
      <Loaded from={report}>{(data) => <Result data={data} />}</Loaded>
    </Page>
  );
}

function Result({ data }: { data: Report }) {
  const seesCost = data.branches.some((b) => b.partsCost !== undefined);
  const sum = (read: (row: Row) => number) =>
    data.branches.reduce((total, b) => total + read(b), 0);
  return (
    <>
      <div className="figures">
        <Figure name="الإيراد" value={formatMoney(sum((b) => b.revenue))} />
        <Figure name="الفواتير" value={formatNumber(sum((b) => b.invoices))} />
        <Figure name="الحجوزات" value={formatNumber(sum((b) => b.bookings.total))} />
        <Figure name="ما حضرش" value={formatNumber(sum((b) => b.bookings.noShow))} />
      </div>
      <div className="halves">
        <Bars
          title="الإيراد لكل فرع"
          rows={data.branches.map((b) => [b.nameAr, b.revenue])}
          format={formatMoney}
        />
        <Bars
          title="أكتر الخدمات طلبًا"
          rows={data.topServices.map((s) => [s.nameAr, s.count])}
          format={(count) => `${formatNumber(count)} مرة`}
        />
      </div>
      <section className="card list">
        <table>
          <thead>
            <tr>
              <th>الفرع</th>
              <th>الحجوزات</th>
              <th>اتسلمت</th>
              <th>اتلغت</th>
              <th>ما حضرش</th>
              <th>الفواتير</th>
              <th>الإيراد</th>
              {seesCost && <th>تكلفة القطع</th>}
              <th>التقييم</th>
            </tr>
          </thead>
          <tbody>
            {data.branches.map((b) => (
              <tr key={b.id}>
                <td>{b.nameAr}</td>
                <td className="n">{b.bookings.total}</td>
                <td className="n">{b.bookings.delivered}</td>
                <td className="n">{b.bookings.cancelled}</td>
                <td className="n">{b.bookings.noShow}</td>
                <td className="n">{b.invoices}</td>
                <td>
                  <Money value={b.revenue} />
                </td>
                {seesCost && <td>{b.partsCost !== undefined && <Money value={b.partsCost} />}</td>}
                <td>{b.rating ? `${b.rating.average} من 5 (${b.rating.count})` : 'لسه مفيش'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </>
  );
}

const Figure = ({ name, value }: { name: string; value: string }) => (
  <div className="card">
    <div className="mute">{name}</div>
    <div className="figure n">{value}</div>
  </div>
);

/** One measure, longest first, with its value beside each bar. */
function Bars({
  title,
  rows,
  format,
}: {
  title: string;
  rows: [string, number][];
  format: (value: number) => string;
}) {
  const sorted = [...rows].sort((a, b) => b[1] - a[1]);
  const most = sorted[0]?.[1] ?? 0;
  return (
    <section className="card">
      <h2>{title}</h2>
      {most > 0 ? (
        sorted.map(([name, value]) => (
          <div key={name} className="bar" title={`${name}: ${format(value)}`}>
            <span>{name}</span>
            <i style={{ width: `${(Math.max(value, 0) / most) * 100}%` }} />
            <span className="n">{format(value)}</span>
          </div>
        ))
      ) : (
        <Empty>مفيش بيانات في الفترة دي.</Empty>
      )}
    </section>
  );
}
