'use client';

import { api } from '@/lib/api';
import { paymentMethod } from '@/lib/texts';
import type { PaymentMethod } from '@/lib/types';
import { Field, Form, NumberField, Select } from './kit';

export const paymentOptions = Object.entries(paymentMethod) as [PaymentMethod, string][];

/** Takes a payment, or gives money back when `refund` is set. */
export const PaymentForm = ({
  invoiceId,
  most,
  refund,
  onDone,
}: {
  invoiceId: string;
  most: number;
  refund?: boolean;
  onDone: () => Promise<void>;
}) => (
  <Form
    submit={refund ? 'رجع الفلوس' : 'سجل الدفع'}
    onSubmit={async (fields) => {
      await api.post(`/invoices/${invoiceId}/${refund ? 'refunds' : 'payments'}`, {
        method: fields.text('method'),
        amount: fields.number('amount'),
        ...(refund ? { reason: fields.text('reason') } : {}),
      });
      await onDone();
    }}
  >
    <div className="row">
      <Select label="الطريقة" name="method" options={paymentOptions} />
      <NumberField
        label="المبلغ (ج.م)"
        name="amount"
        decimal
        defaultValue={String(most)}
        required
      />
    </div>
    {refund && <Field label="السبب" name="reason" minLength={3} required />}
  </Form>
);
