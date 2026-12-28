'use client';

import { useState } from 'react';
import { api } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { otpMethod } from '@/lib/texts';
import type { OtpMethod, OtpSettings } from '@/lib/types';
import { useApi } from '@/lib/use-api';
import {
  Check,
  Dialog,
  Field,
  type Fields,
  Form,
  Loaded,
  NumberField,
  Select,
  Tag,
  useToast,
} from '@/ui/kit';

type Channel = OtpSettings['channels'][number];

/** How customers get their confirmation code. */
export function CodeSettings() {
  const toast = useToast();
  const settings = useApi<OtpSettings>('/settings/otp');
  const [open, setOpen] = useState<OtpMethod | null>(null);
  const keep = (next: OtpSettings) => void settings.mutate(next, { revalidate: false });
  return (
    <Loaded from={settings}>
      {(s) => {
        const ready = s.channels
          .filter((c) => c.ready)
          .map((c) => [c.method, otpMethod[c.method]] as const);
        const channel = s.channels.find((c) => c.method === open);
        return (
          <>
            <section className="card stack">
              <h2>العميل بياخد الكود إزاي؟</h2>
              {ready.length ? (
                <Form
                  key={`${s.primary}${s.fallback}`}
                  submit="حفظ الاختيار"
                  onSubmit={async (fields) => {
                    keep(
                      await api.patch<OtpSettings>('/settings/otp', {
                        primary: fields.text('primary'),
                        fallback: fields.text('fallback') || null,
                      }),
                    );
                    toast('اتحفظ. الكود الجاي هيتبعت بالطريقة دي.');
                  }}
                >
                  <div className="row">
                    <Select
                      label="الطريقة الأساسية"
                      name="primary"
                      required
                      defaultValue={s.primary ?? ''}
                      empty={s.primary ? undefined : 'اختار'}
                      options={ready}
                    />
                    <Select
                      label="لو ما وصلش"
                      name="fallback"
                      defaultValue={s.fallback ?? ''}
                      empty="مفيش بديل"
                      options={ready}
                    />
                  </div>
                </Form>
              ) : (
                <p className="error">
                  مفيش طريقة شغالة، فالعملاء مش هيقدروا يسجلوا. اربط طريقة من تحت.
                </p>
              )}
            </section>
            <div className="cards">
              {s.channels.map((c) => (
                <section key={c.method} className="card stack">
                  <div className="row sp">
                    <h2>{otpMethod[c.method]}</h2>
                    <Tag of={c.ready ? ['شغالة', 'good'] : ['مش مربوطة', 'quiet']} />
                  </div>
                  <p className="mute">
                    {about[c.method]}
                    {c.verifiedAt && ` آخر تجربة ناجحة ${formatDate(c.verifiedAt)}.`}
                  </p>
                  {c.pending && <p>فيه بيانات جديدة محفوظة ولسه ما اتجربتش.</p>}
                  <div>
                    <button type="button" className="btn o" onClick={() => setOpen(c.method)}>
                      {c.ready ? 'تعديل الربط' : 'اربطها'}
                    </button>
                  </div>
                </section>
              ))}
            </div>
            {channel && (
              <ChannelDialog
                channel={channel}
                onClose={() => setOpen(null)}
                onSaved={() => void settings.mutate()}
                onTested={(next) => {
                  keep(next);
                  setOpen(null);
                  toast('الكود صح، والطريقة بقت شغالة.');
                }}
              />
            )}
          </>
        );
      }}
    </Loaded>
  );
}

const about: Record<OtpMethod, string> = {
  WHATSAPP: 'من رقم المركز على واتساب للأعمال. Meta بتحاسب على كل رسالة.',
  EMAIL: 'من إيميل المركز. من غير تكلفة على كل رسالة.',
  FIREBASE_SMS: 'رسالة عادية من Firebase. Google بتحاسب على كل رسالة.',
};

function ChannelDialog({
  channel,
  onClose,
  onSaved,
  onTested,
}: {
  channel: Channel;
  onClose: () => void;
  onSaved: () => void;
  onTested: (settings: OtpSettings) => void;
}) {
  const { method } = channel;
  const [saved, setSaved] = useState(Boolean(channel.pending));
  const [requestId, setRequestId] = useState<string | null>(null);
  const path = `/settings/otp/channels/${method}`;
  const old = (name: string) => {
    const value = (channel.pending ?? channel.config)?.[name];
    return value === undefined || value === null ? '' : String(value);
  };
  if (!saved) {
    return (
      <Dialog title={`ربط ${otpMethod[method]}`} onClose={onClose}>
        <p className="mute">
          البيانات دي بتتخزن مشفرة، والعملاء بيفضلوا على الطريقة الحالية لحد ما تجربها.
        </p>
        <Form
          submit="حفظ وتجربة"
          onSubmit={async (fields) => {
            await api.put(path, read[method](fields));
            onSaved();
            setSaved(true);
          }}
        >
          <Inputs method={method} old={old} />
        </Form>
      </Dialog>
    );
  }
  const change = (
    <button type="button" className="link" onClick={() => setSaved(false)}>
      عدل البيانات
    </button>
  );
  return (
    <Dialog title={`تجربة ${otpMethod[method]}`} onClose={onClose}>
      {method === 'FIREBASE_SMS' ? (
        <>
          <p>
            رسايل Firebase بتتبعت من الأبلكيشن نفسه، فالتجربة محتاجة نسخة الأبلكيشن المربوطة بمشروع
            Firebase بتاع المركز. البيانات محفوظة لحد ما النسخة دي تجهز.
          </p>
          <div>{change}</div>
        </>
      ) : requestId ? (
        <Form
          key="confirm"
          submit="تأكيد"
          onSubmit={async (fields) => {
            onTested(
              await api.post<OtpSettings>(`${path}/test/confirm`, {
                requestId,
                code: fields.text('code'),
              }),
            );
          }}
        >
          <Field
            label="الكود اللي وصلك"
            name="code"
            className="ltr"
            inputMode="numeric"
            autoComplete="one-time-code"
            required
            autoFocus
          />
        </Form>
      ) : (
        <Form
          key="send"
          submit="ابعت كود"
          onSubmit={async (fields) => {
            const sent = await api.post<{ requestId: string }>(`${path}/test`, {
              target: fields.text('target'),
            });
            setRequestId(sent.requestId);
          }}
          extra={change}
        >
          <Field
            label={method === 'EMAIL' ? 'ابعت الكود لإيميلك' : 'ابعت الكود لرقم واتساب بتاعك'}
            name="target"
            type={method === 'EMAIL' ? 'email' : 'tel'}
            className="ltr"
            required
          />
        </Form>
      )}
    </Dialog>
  );
}

const read: Record<OtpMethod, (fields: Fields) => object> = {
  WHATSAPP: (f) => ({
    phoneNumberId: f.text('phoneNumberId'),
    accessToken: f.raw('accessToken').trim(),
    templateName: f.text('templateName'),
    templateLanguage: f.text('templateLanguage'),
  }),
  EMAIL: (f) => ({
    host: f.text('host'),
    port: f.number('port'),
    secure: f.checked('secure'),
    username: f.text('username'),
    password: f.raw('password'),
    from: f.text('from'),
  }),
  FIREBASE_SMS: (f) => ({ projectId: f.text('projectId') }),
};

function Inputs({ method, old }: { method: OtpMethod; old: (name: string) => string }) {
  const field = (name: string) => ({
    name,
    defaultValue: old(name),
    className: 'ltr',
    autoComplete: 'off',
  });
  if (method === 'WHATSAPP') {
    return (
      <>
        <Field
          label="Phone number ID"
          {...field('phoneNumberId')}
          inputMode="numeric"
          pattern="[0-9]+"
          required
        />
        <Field
          label="Access token"
          name="accessToken"
          type="password"
          className="ltr"
          autoComplete="new-password"
          help="اكتبه تاني مع كل تعديل، لأنه مش بيظهر بعد الحفظ."
          required
        />
        <div className="row">
          <Field
            label="اسم القالب"
            {...field('templateName')}
            pattern="[a-z0-9_]+"
            title="حروف إنجليزي صغيرة وأرقام و _"
            required
          />
          <Field
            label="لغة القالب"
            {...field('templateLanguage')}
            defaultValue={old('templateLanguage') || 'ar'}
            required
          />
        </div>
      </>
    );
  }
  if (method === 'FIREBASE_SMS') {
    return (
      <Field label="Firebase project ID" {...field('projectId')} pattern="[a-z0-9\-]+" required />
    );
  }
  return (
    <>
      <div className="row">
        <Field
          label="سيرفر الإيميل (SMTP)"
          {...field('host')}
          placeholder="smtp.example.com"
          required
        />
        <NumberField
          label="البورت"
          name="port"
          className="ltr"
          defaultValue={old('port') || '587'}
          required
        />
      </div>
      <Check
        name="secure"
        label="TLS من أول الاتصال (بورت 465)"
        defaultChecked={old('secure') === 'true'}
      />
      <div className="row">
        <Field label="اسم المستخدم" {...field('username')} />
        <Field
          label="كلمة السر"
          name="password"
          type="password"
          className="ltr"
          autoComplete="new-password"
          help="اكتبها تاني مع كل تعديل."
        />
      </div>
      <Field label="الإيميل اللي بيبعت" {...field('from')} type="email" required />
    </>
  );
}
