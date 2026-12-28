import Link from 'next/link';
import { formatDate } from '@/lib/format';
import type { Tone } from '@/lib/texts';
import type { InvoiceSummary } from '@/lib/types';
import { Code, Empty, Money, Tag } from './kit';

export const invoiceState = (invoice: InvoiceSummary): [string, Tone] => {
  if (invoice.balance > 0) return ['باقي عليه فلوس', 'warn'];
  if (invoice.balance < 0) return ['ليه فلوس عندنا', 'bad'];
  return ['مدفوعة', 'good'];
};

export function InvoiceTable({ list }: { list: InvoiceSummary[] }) {
  if (!list.length) return <Empty>مفيش فواتير.</Empty>;
  return (
    <table>
      <thead>
        <tr>
          <th>الرقم</th>
          <th>التاريخ</th>
          <th>العميل</th>
          <th>اللوحة</th>
          <th>الفرع</th>
          <th>الإجمالي</th>
          <th>الباقي</th>
          <th>الحالة</th>
        </tr>
      </thead>
      <tbody>
        {list.map((invoice) => (
          <tr key={invoice.id}>
            <td>
              <Link href={`/invoices/${invoice.id}`}>
                <Code>{invoice.number}</Code>
              </Link>
            </td>
            <td>{formatDate(invoice.issuedAt)}</td>
            <td>{invoice.customer.name}</td>
            <td>
              <Code>{invoice.plate}</Code>
            </td>
            <td>{invoice.branch.nameAr}</td>
            <td>
              <Money value={invoice.total - invoice.credited} />
            </td>
            <td>
              <Money value={invoice.balance} />
            </td>
            <td>
              <Tag of={invoiceState(invoice)} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
