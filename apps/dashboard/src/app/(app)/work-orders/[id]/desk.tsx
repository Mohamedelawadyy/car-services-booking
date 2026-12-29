'use client';

import { useState } from 'react';
import { api } from '@/lib/api';
import type { Permission } from '@/lib/types';
import { Act, Dialog, Form, LinkButton, Money, NumberField } from '@/ui/kit';
import { PaymentForm } from '@/ui/payment-form';
import type { OrderProps } from './page';

/** The end of the visit: invoice, payment, keys. */
export function Desk({ order, update, can }: OrderProps & { can: (p: Permission) => boolean }) {
  const [dialog, setDialog] = useState<'invoice' | 'pay' | null>(null);
  const { invoice } = order;
  const path = `/work-orders/${order.id}`;
  const reload = () => update(api.get(path));
  const close = () => setDialog(null);
  if (order.status !== 'READY' && !invoice) return null;
  const nothingToPay = order.total === 0;
  return (
    <section className="card stack">
      <h2>الحساب والتسليم</h2>
      {order.offer && (
        <div className="sum">
          <span>
            عرض {order.offer.titleAr} ({order.offer.percent}%)
          </span>
          <b>
            <Money value={-order.offer.discount} />
          </b>
        </div>
      )}
      <div className="sum">
        <span>الإجمالي</span>
        <b>
          <Money value={order.total} />
        </b>
      </div>
      {invoice && (
        <div className="sum">
          <span>الباقي على العميل</span>
          <b>
            <Money value={invoice.balance} />
          </b>
        </div>
      )}
      <div className="row">
        {!invoice && !nothingToPay && can('invoices.issue') && (
          <button type="button" className="btn" onClick={() => setDialog('invoice')}>
            طلع الفاتورة
          </button>
        )}
        {invoice && invoice.balance > 0 && can('invoices.issue') && (
          <button type="button" className="btn" onClick={() => setDialog('pay')}>
            تحصيل
          </button>
        )}
        {invoice && can('invoices.view') && (
          <LinkButton href={`/invoices/${invoice.id}`}>فاتورة {invoice.number}</LinkButton>
        )}
        {order.status === 'READY' &&
          (invoice ? invoice.balance <= 0 : nothingToPay) &&
          can('work_orders.update') &&
          can('work_orders.view') && (
            <Act
              confirm="العميل استلم العربية؟ الضمان بيبدأ من النهارده."
              run={() => update(api.post(`${path}/deliver`))}
            >
              سلم العربية
            </Act>
          )}
      </div>
      {!invoice && !nothingToPay && (
        <p className="mute small">العربية بتتسلم بعد ما الفاتورة تطلع وتتدفع كلها.</p>
      )}
      {dialog === 'invoice' && (
        <Dialog title="إصدار الفاتورة" onClose={close}>
          <p>بعد الإصدار البنود مش بتتعدل، والعميل بيشوف الفاتورة في الأبلكيشن.</p>
          <Form
            submit="إصدار"
            onSubmit={async (fields) => {
              await api.post(`${path}/invoice`, { discount: fields.numberOrNull('discount') ?? 0 });
              await reload();
              close();
            }}
          >
            {can('invoices.discount') && (
              <NumberField
                help={order.offer ? 'خصم العرض بيتشال لوحده، فما تكتبوش هنا.' : undefined}
                label="خصم (ج.م)"
                name="discount"
                decimal
                placeholder="0"
              />
            )}
          </Form>
        </Dialog>
      )}
      {dialog === 'pay' && invoice && (
        <Dialog title={`تحصيل فاتورة ${invoice.number}`} onClose={close}>
          <PaymentForm
            invoiceId={invoice.id}
            most={invoice.balance}
            onDone={async () => {
              await reload();
              close();
            }}
          />
        </Dialog>
      )}
    </section>
  );
}
