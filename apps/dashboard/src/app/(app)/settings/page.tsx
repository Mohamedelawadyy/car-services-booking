'use client';

import { useState } from 'react';
import { api } from '@/lib/api';
import type { Business } from '@/lib/types';
import { useApi } from '@/lib/use-api';
import { Check, Field, Form, Loaded, NumberField, Page, Tabs, useToast } from '@/ui/kit';
import { Extras } from './extras';
import { CodeSettings } from './code-settings';

export default function Settings() {
  const [view, setView] = useState<'code' | 'business' | 'extras'>('code');
  return (
    <Page title="الإعدادات">
      <Tabs
        label="القسم"
        value={view}
        onChange={setView}
        options={[
          ['code', 'كود التأكيد'],
          ['business', 'بيانات المركز والفواتير'],
          ['extras', 'الإضافات'],
        ]}
      />
      {view === 'code' && <CodeSettings />}
      {view === 'business' && <BusinessSettings />}
      {view === 'extras' && <Extras />}
    </Page>
  );
}

function BusinessSettings() {
  const toast = useToast();
  const business = useApi<Business>('/settings/business');
  return (
    <Loaded from={business}>
      {(b) => (
        <section className="card">
          <Form
            submit="حفظ"
            onSubmit={async (fields) => {
              await business.mutate(
                api.patch<Business>('/settings/business', {
                  nameAr: fields.text('nameAr'),
                  nameEn: fields.text('nameEn'),
                  vatRegistered: fields.checked('vat'),
                  vatRate: fields.number('rate'),
                  taxNumber: fields.text('taxNumber') || null,
                  ticketReplyHours: fields.number('hours'),
                  remindBeforeKm: fields.number('remindKm'),
                  remindBeforeDays: fields.number('remindDays'),
                }),
                { revalidate: false },
              );
              toast('اتحفظ.');
            }}
          >
            <div className="row">
              <Field
                label="اسم المركز على الفاتورة بالعربي"
                name="nameAr"
                defaultValue={b.nameAr}
                minLength={2}
                required
              />
              <Field
                label="بالإنجليزي"
                name="nameEn"
                className="ltr"
                defaultValue={b.nameEn}
                minLength={2}
                required
              />
            </div>
            <Check
              name="vat"
              label="المركز مسجل في ضريبة القيمة المضافة (الأسعار شاملة الضريبة، والفاتورة بتوضح قيمتها)"
              defaultChecked={b.vatRegistered}
            />
            <div className="row">
              <NumberField
                label="نسبة الضريبة %"
                name="rate"
                decimal
                defaultValue={b.vatRate}
                required
              />
              <Field
                label="الرقم الضريبي"
                name="taxNumber"
                className="ltr"
                defaultValue={b.taxNumber ?? ''}
              />
              <NumberField
                label="نرد على الشكوى خلال كام ساعة"
                name="hours"
                defaultValue={b.ticketReplyHours}
                required
              />
            </div>
            <div className="row">
              <NumberField
                label="نفكر العميل بالصيانة قبلها بكام كم"
                name="remindKm"
                defaultValue={b.remindBeforeKm}
                required
              />
              <NumberField
                label="أو قبلها بكام يوم"
                name="remindDays"
                defaultValue={b.remindBeforeDays}
                required
              />
            </div>
          </Form>
        </section>
      )}
    </Loaded>
  );
}
