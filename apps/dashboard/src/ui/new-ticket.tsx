'use client';

import { useState } from 'react';
import { api } from '@/lib/api';
import { allows, useSession } from '@/lib/session-context';
import type { Contact } from '@/lib/types';
import { CustomerPicker } from './customer-picker';
import { Area, Dialog, Field, Form, Select, useToast } from './kit';

/** For a customer who complains by phone or at the desk. */
export function NewTicket({
  customer,
  onClose,
  onOpened,
}: {
  customer?: Contact;
  onClose: () => void;
  onOpened?: (id: string) => void;
}) {
  const { me, branch, branches, canSomewhere } = useSession();
  const toast = useToast();
  const [chosen, setChosen] = useState(customer);
  return (
    <Dialog title="شكوى جديدة" onClose={onClose}>
      {chosen ? (
        <Form
          submit="سجل الشكوى"
          onSubmit={async (fields) => {
            const { id } = await api.post<{ id: string }>('/tickets', {
              customerId: chosen.id,
              branchId: fields.text('branch'),
              subject: fields.text('subject'),
              body: fields.text('body'),
            });
            toast('الشكوى اتسجلت ووصلت لخدمة العملاء.');
            onOpened?.(id);
            onClose();
          }}
        >
          <p>
            العميل: <b>{chosen.name}</b>
          </p>
          <Select
            label="على فرع"
            name="branch"
            defaultValue={branch.id}
            options={branches
              .filter((b) => allows(me, 'tickets.open', b.id))
              .map((b) => [b.id, b.nameAr])}
          />
          <Field label="الموضوع" name="subject" minLength={3} maxLength={120} required />
          <Area label="التفاصيل" name="body" required />
        </Form>
      ) : canSomewhere('customers.view') ? (
        <CustomerPicker canCreate={canSomewhere('bookings.manage')} onPick={setChosen} />
      ) : (
        <p>محتاج صلاحية إنك تشوف العملاء عشان تختار صاحب الشكوى.</p>
      )}
    </Dialog>
  );
}
