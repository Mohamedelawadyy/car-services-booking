'use client';

import { useParams } from 'next/navigation';
import { useState } from 'react';
import { api } from '@/lib/api';
import { formatDate, formatMoment, formatPhone } from '@/lib/format';
import { allows, useSession } from '@/lib/session-context';
import { paymentMethod } from '@/lib/texts';
import type { Invoice, Permission } from '@/lib/types';
import { useApi } from '@/lib/use-api';
import { invoiceState } from '@/ui/invoice-table';
import { Code, Dialog, Facts, Field, Form, Loaded, Money, NumberField, Page, Tag } from '@/ui/kit';
import { PaymentForm } from '@/ui/payment-form';

export default function InvoicePage() {
  const { id } = useParams<{ id: string }>();
  const { me } = useSession();
  const from = useApi<Invoice>(`/invoices/${id}`);
  const [dialog, setDialog] = useState<'pay' | 'credit' | 'refund' | null>(null);
  const close = () => setDialog(null);
  const done = async () => {
    await from.mutate();
    close();
  };
  return (
    <Loaded from={from}>
      {(invoice) => {
        const can = (permission: Permission) => allows(me, permission, invoice.branch.id);
        const { vehicle } = invoice;
        return (
          <Page
            title={`فاتورة ${invoice.number}`}
            note={invoice.business.nameAr}
            actions={
              <>
                <Tag of={invoiceState(invoice)} />
                {invoice.balance > 0 && can('invoices.issue') && (
                  <button type="button" className="btn" onClick={() => setDialog('pay')}>
                    تحصيل
                  </button>
                )}
                {can('invoices.discount') && invoice.credited < invoice.total && (
                  <button type="button" className="btn o" onClick={() => setDialog('credit')}>
                    إشعار خصم
                  </button>
                )}
                {can('invoices.discount') && invoice.balance < 0 && (
                  <button type="button" className="btn o" onClick={() => setDialog('refund')}>
                    رجع فلوس للعميل
                  </button>
                )}
                <a className="btn o" href={`/api/invoices/${id}/pdf`} target="_blank">
                  PDF
                </a>
                <button type="button" className="btn o" onClick={() => print()}>
                  طباعة
                </button>
              </>
            }
          >
            <div className="card row sp" style={{ alignItems: 'start', gap: 36 }}>
              <Facts
                of={[
                  ['العميل', invoice.customer.name],
                  [
                    'الموبايل',
                    invoice.customer.phone && <Code>{formatPhone(invoice.customer.phone)}</Code>,
                  ],
                  ['التاريخ', formatDate(invoice.issuedAt)],
                  ['الفرع', invoice.branch.nameAr],
                  [
                    'الرقم الضريبي',
                    invoice.business.taxNumber && <Code>{invoice.business.taxNumber}</Code>,
                  ],
                ]}
              />
              <Facts
                of={[
                  ['العربية', `${vehicle.make} ${vehicle.model} ${vehicle.year}`],
                  ['اللوحة', <Code key="p">{invoice.plate}</Code>],
                  ['الشاسيه', <Code key="c">{vehicle.chassisNumber}</Code>],
                  ['الموتور', vehicle.engineNumber && <Code>{vehicle.engineNumber}</Code>],
                  [
                    'العداد',
                    vehicle.odometer !== null && `${vehicle.odometer.toLocaleString('en-US')} كم`,
                  ],
                ]}
              />
            </div>
            <div className="cols">
              <section className="card list">
                <table>
                  <thead>
                    <tr>
                      <th>البند</th>
                      <th>الكمية</th>
                      <th>السعر</th>
                      <th>الإجمالي</th>
                      <th>الضمان لحد</th>
                    </tr>
                  </thead>
                  <tbody>
                    {invoice.items.map((item, index) => (
                      <tr key={index}>
                        <td>{item.nameAr}</td>
                        <td className="n">{item.quantity}</td>
                        <td>
                          <Money value={item.unitPrice} />
                        </td>
                        <td>
                          <Money value={item.total} />
                        </td>
                        <td>{item.warrantyEndsOn && formatDate(item.warrantyEndsOn)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
              <aside className="card">
                {invoice.discount > 0 && (
                  <>
                    <Line name="المجموع" value={invoice.subtotal} />
                    <Line name="خصم" value={-invoice.discount} />
                  </>
                )}
                {invoice.vat && (
                  <>
                    <Line name="قبل الضريبة" value={invoice.vat.beforeVat} />
                    <Line
                      name={`ضريبة القيمة المضافة ${invoice.vat.rate}%`}
                      value={invoice.vat.amount}
                    />
                  </>
                )}
                <Line name="الإجمالي" value={invoice.total} big />
                {invoice.creditNotes.map((note) => (
                  <Line
                    key={note.number}
                    name={`إشعار خصم ${note.number}: ${note.reason}`}
                    value={-note.amount}
                  />
                ))}
                {invoice.payments.map((payment) => (
                  <Line
                    key={payment.receivedAt}
                    name={`${payment.refund ? 'رجع للعميل' : 'اتدفع'} ${paymentMethod[payment.method]}، ${formatMoment(payment.receivedAt)}`}
                    value={payment.refund ? payment.amount : -payment.amount}
                  />
                ))}
                <Line name="الباقي" value={invoice.balance} big />
                <p className="mute small">أصدرها: {invoice.issuedBy}</p>
              </aside>
            </div>
            {dialog === 'pay' && (
              <Dialog title="تحصيل" onClose={close}>
                <PaymentForm invoiceId={id} most={invoice.balance} onDone={done} />
              </Dialog>
            )}
            {dialog === 'refund' && (
              <Dialog title="رجع فلوس للعميل" onClose={close}>
                <PaymentForm invoiceId={id} most={-invoice.balance} refund onDone={done} />
              </Dialog>
            )}
            {dialog === 'credit' && (
              <Dialog title="إشعار خصم" onClose={close}>
                <p>
                  الفاتورة نفسها مش بتتعدل. الإشعار بيقلل المبلغ المطلوب، ولو العميل دافع بيبقى ليه
                  الفرق.
                </p>
                <Form
                  submit="أصدر الإشعار"
                  onSubmit={async (fields) => {
                    await api.post(`/invoices/${id}/credit-notes`, {
                      amount: fields.number('amount'),
                      reason: fields.text('reason'),
                    });
                    await done();
                  }}
                >
                  <NumberField label="المبلغ (ج.م)" name="amount" decimal required />
                  <Field label="السبب" name="reason" minLength={3} required />
                </Form>
              </Dialog>
            )}
          </Page>
        );
      }}
    </Loaded>
  );
}

const Line = ({ name, value, big }: { name: string; value: number; big?: boolean }) => (
  <div className={`sum ${big ? 'big' : ''}`}>
    <span>{name}</span>
    <b>
      <Money value={value} />
    </b>
  </div>
);
