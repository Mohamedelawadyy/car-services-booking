'use client';

import Link from 'next/link';
import { type ReactNode, useState } from 'react';
import useSWR from 'swr';
import { api, type ApiError } from '@/lib/api';
import { clean, periods, presets } from '@/lib/audience';
import { downloadCsv } from '@/lib/download';
import { formatDate, formatNumber, formatPhone, latinDigits, localDay } from '@/lib/format';
import { useSession } from '@/lib/session-context';
import { callOutcome } from '@/lib/texts';
import type { Audience, AudiencePerson, AudienceResult, CallOutcome } from '@/lib/types';
import {
  Act,
  Check,
  Code,
  Dialog,
  Empty,
  Field,
  Form,
  Loaded,
  Money,
  NumberField,
  Select,
  Tag,
  useSettled,
  useToast,
} from '@/ui/kit';
import { NewCampaign } from './new-campaign';
import { useNames } from './names';

interface Props {
  audience: Audience;
  setAudience: (audience: Audience) => void;
  /** After a campaign was made from this list. */
  onCampaign: () => void;
}

export function ChooseCustomers({ audience, setAudience, onCampaign }: Props) {
  const { canEverywhere } = useSession();
  const [dialog, setDialog] = useState<'campaign' | AudiencePerson | null>(null);
  // Typing a number should not ask the server at each digit.
  const key = useSettled(JSON.stringify(clean(audience)), 350);
  const result = useSWR<AudienceResult, ApiError>(
    ['/audience', key],
    () => api.post<AudienceResult>('/audience', { audience: JSON.parse(key) as Audience }),
    { keepPreviousData: true },
  );
  return (
    <>
      <div className="tabs" role="group" aria-label="قوايم جاهزة">
        {presets.map(([name, preset]) => (
          <button
            key={name}
            type="button"
            aria-pressed={same(preset, audience)}
            onClick={() => setAudience(preset)}
          >
            {name}
          </button>
        ))}
      </div>
      <Filters audience={audience} setAudience={setAudience} />
      <Loaded from={result}>
        {(found) => (
          <>
            <div className="figures">
              <Figure name="عميل في القايمة" value={found.total} />
              <Figure name="الرسالة هتوصلهم" value={found.reachable} />
              <Figure name="ما وافقوش على العروض" value={found.notAgreed} />
              <Figure name="وافقوا ومش داخلين الأبلكيشن" value={found.notInApp} />
              {found.tooSoon > 0 && <Figure name="وصلتهم رسالة خلال أسبوع" value={found.tooSoon} />}
            </div>
            <section className="card list">
              <div className="row sp" style={{ padding: '10px 12px' }}>
                <h2>العملاء</h2>
                <div className="row">
                  <Act
                    className="btn o"
                    disabled={found.total === 0}
                    confirm={`هتنزل أسامي وتليفونات ${found.total} عميل. اسمك هيتسجل مع التنزيل.`}
                    run={() => download(audience)}
                  >
                    تنزيل (CSV)
                  </Act>
                  {canEverywhere('campaigns.manage') && (
                    <button
                      type="button"
                      className="btn"
                      disabled={found.total === 0}
                      onClick={() => setDialog('campaign')}
                    >
                      اعمل حملة للقايمة دي
                    </button>
                  )}
                </div>
              </div>
              <People found={found} onCall={setDialog} />
            </section>
          </>
        )}
      </Loaded>
      {dialog === 'campaign' && (
        <NewCampaign
          audience={clean(audience)}
          onClose={() => setDialog(null)}
          onSaved={onCampaign}
        />
      )}
      {dialog && dialog !== 'campaign' && (
        <CallDialog
          person={dialog}
          onClose={() => setDialog(null)}
          onSaved={() => {
            setDialog(null);
            void result.mutate();
          }}
        />
      )}
    </>
  );
}

const same = (a: Audience, b: Audience): boolean => {
  const text = (value: Audience) =>
    JSON.stringify(Object.entries(clean(value)).sort(([x], [y]) => x.localeCompare(y)));
  return text(a) === text(b);
};

const Figure = ({ name, value }: { name: string; value: number }) => (
  <div className="card">
    <div className="mute">{name}</div>
    <div className="figure n">{formatNumber(value)}</div>
  </div>
);

async function download(audience: Audience) {
  const people = await api.post<AudiencePerson[]>('/audience/export', {
    audience: clean(audience),
  });
  downloadCsv(`customers-${localDay()}`, [
    [
      'الاسم',
      'الموبايل',
      'العربية',
      'اللوحة',
      'العداد',
      'الزيارات',
      'آخر زيارة',
      'صرف',
      'موافق على العروض',
      'آخر مكالمة',
    ],
    ...people.flatMap((p) =>
      (p.cars.length ? p.cars : [null]).map((car) => [
        p.name ?? '',
        // The quote keeps the first zero in Excel, and is not shown as a formula.
        formatPhone(p.phone),
        car ? `${car.model} ${car.year}` : '',
        car?.plate ?? '',
        car?.odometer ?? '',
        car?.visits ?? 0,
        car?.lastVisitAt ? localDay(car.lastVisitAt) : '',
        p.spent,
        p.agreed ? 'نعم' : 'لا',
        p.lastCall ? `${localDay(p.lastCall.at)} ${callOutcome[p.lastCall.outcome][0]}` : '',
      ]),
    ),
  ]);
}

function People({
  found,
  onCall,
}: {
  found: AudienceResult;
  onCall: (person: AudiencePerson) => void;
}) {
  if (found.total === 0) return <Empty>مفيش عملاء بالفلاتر دي.</Empty>;
  return (
    <>
      <table>
        <thead>
          <tr>
            <th>العميل</th>
            <th>العربية</th>
            <th>آخر زيارة</th>
            <th>صرف</th>
            <th>العروض</th>
            <th>آخر مكالمة</th>
            <th aria-label="إجراءات" />
          </tr>
        </thead>
        <tbody>
          {found.people.map((p) => (
            <tr key={p.id}>
              <td>
                <Link href={`/customers/${p.id}`}>{p.name ?? 'من غير اسم'}</Link>
                <div className="small">
                  {p.phone ? (
                    <a href={`tel:${p.phone}`}>
                      <Code>{formatPhone(p.phone)}</Code>
                    </a>
                  ) : (
                    <span className="mute">مفيش موبايل</span>
                  )}
                </div>
              </td>
              <td>
                {p.cars.map((car) => (
                  <div key={car.id}>
                    {car.model} {car.year}{' '}
                    <span className="mute small">
                      <Code>{car.plate}</Code>
                    </span>
                  </div>
                ))}
                {p.cars.length === 0 && <span className="mute">مفيش عربية</span>}
              </td>
              <td>
                {p.cars.map((car) => (
                  <div key={car.id}>
                    {car.lastVisitAt ? (
                      formatDate(car.lastVisitAt)
                    ) : (
                      <span className="mute">ما جاش</span>
                    )}
                  </div>
                ))}
              </td>
              <td>
                <Money value={p.spent} />
                {p.stars !== null && <div className="mute small">تقييمه {p.stars} من 5</div>}
              </td>
              <td>
                <Tag
                  of={
                    !p.agreed
                      ? ['ما وافقش', 'quiet']
                      : p.inApp
                        ? ['هتوصله', 'good']
                        : ['مش داخل الأبلكيشن', 'warn']
                  }
                />
              </td>
              <td>
                {p.lastCall && (
                  <>
                    <Tag of={callOutcome[p.lastCall.outcome]} />
                    <div className="mute small">
                      {formatDate(p.lastCall.at)}، {p.lastCall.by}
                    </div>
                    {p.lastCall.note && <div className="small">{p.lastCall.note}</div>}
                  </>
                )}
              </td>
              <td>
                <button type="button" className="btn o s" onClick={() => onCall(p)}>
                  سجل مكالمة
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {found.total > found.people.length && (
        <p className="mute" style={{ padding: 12 }}>
          ظاهر أول {found.people.length} من {formatNumber(found.total)}. التنزيل فيه الكل.
        </p>
      )}
    </>
  );
}

function CallDialog({
  person,
  onClose,
  onSaved,
}: {
  person: AudiencePerson;
  onClose: () => void;
  onSaved: () => void;
}) {
  const toast = useToast();
  return (
    <Dialog title={`مكالمة ${person.name ?? 'العميل'}`} onClose={onClose}>
      <Form
        submit="حفظ"
        onSubmit={async (fields) => {
          await api.post(`/audience/${person.id}/calls`, {
            outcome: fields.text('outcome') as CallOutcome,
            note: fields.text('note'),
          });
          toast('المكالمة اتسجلت.');
          onSaved();
        }}
      >
        <Select
          label="النتيجة"
          name="outcome"
          empty="اختار"
          required
          options={Object.entries(callOutcome).map(([value, [text]]) => [value, text])}
        />
        <Field label="ملاحظة" name="note" maxLength={500} />
      </Form>
    </Dialog>
  );
}

type NumberKey = {
  [K in keyof Audience]-?: Audience[K] extends number | undefined ? K : never;
}[keyof Audience];

function Filters({ audience, setAudience }: Pick<Props, 'audience' | 'setAudience'>) {
  const names = useNames();
  const { branches } = useSession();
  const set = (changes: Audience) => setAudience({ ...audience, ...changes });

  const number = (key: NumberKey, label: string) => (
    <NumberField
      label={label}
      value={audience[key] ?? ''}
      onChange={(event) => {
        const digits = latinDigits(event.target.value).replace(/\D/g, '').slice(0, 7);
        set({ [key]: digits === '' ? undefined : Number(digits) });
      }}
    />
  );
  const time = (key: NumberKey, label: string) => (
    <Select
      label={label}
      empty="أي وقت"
      value={audience[key] ?? ''}
      options={periods.map(([days, text]) => [String(days), text])}
      onChange={(event) => set({ [key]: Number(event.target.value) || undefined })}
    />
  );
  const service = (key: 'didServiceId' | 'notServiceId', label: string) => (
    <Select
      label={label}
      empty="أي خدمة"
      value={audience[key] ?? ''}
      options={names.serviceList.map((s) => [s.id, s.nameAr])}
      onChange={(event) => set({ [key]: event.target.value || undefined })}
    />
  );
  const yes = (key: 'serviceDue' | 'declined' | 'skipBooked', label: string) => (
    <Check
      label={label}
      checked={audience[key] ?? false}
      onChange={(event) => set({ [key]: event.target.checked || undefined })}
    />
  );
  return (
    <section className="card filters">
      <Group title="الزيارات">
        <div className="row">
          {time('lastVisitFrom', 'ما جاش من')}
          {time('lastVisitTo', 'جه خلال آخر')}
        </div>
        <div className="row">
          {number('visitsFrom', 'زياراته من')}
          {number('visitsTo', 'لحد')}
        </div>
        <div className="row">
          {service('didServiceId', 'عمل خدمة')}
          {service('notServiceId', 'عمره ما عمل')}
        </div>
        {branches.length > 1 && (
          <Choices
            label="جه فرع"
            options={branches.map((b) => [b.id, b.nameAr])}
            value={audience.branchIds ?? []}
            onChange={(branchIds) => set({ branchIds })}
          />
        )}
      </Group>
      <Group title="العربية">
        <Choices
          label="الموديل"
          options={names.modelList.map((m) => [m.id, `${m.make} ${m.name}`])}
          value={audience.modelIds ?? []}
          onChange={(modelIds) => set({ modelIds })}
        />
        <div className="row">
          {number('yearFrom', 'سنة الصنع من')}
          {number('yearTo', 'لحد')}
        </div>
        <div className="row">
          {number('odometerFrom', 'العداد من (كم)')}
          {number('odometerTo', 'لحد')}
        </div>
        {time('warrantyEndsWithin', 'ضمانه بيخلص خلال')}
        {yes('serviceDue', 'ميعاد صيانته الدورية قرب')}
      </Group>
      <Group title="العميل">
        <div className="row">
          {number('spentFrom', 'صرف من (ج.م)')}
          {number('spentTo', 'لحد')}
        </div>
        <Select
          label="آخر تقييم"
          empty="أي تقييم"
          value={
            stars.find(
              ([, , a]) => a.starsFrom === audience.starsFrom && a.starsTo === audience.starsTo,
            )?.[0] ?? ''
          }
          options={stars.map(([key, text]) => [key, text])}
          onChange={(event) =>
            set(
              stars.find(([key]) => key === event.target.value)?.[2] ?? {
                starsFrom: undefined,
                starsTo: undefined,
              },
            )
          }
        />
        <div className="row">
          {time('joinedWithin', 'سجل خلال آخر')}
          {time('notCalledFor', 'محدش كلمه من')}
        </div>
        {yes('declined', 'رفض شغل ولسه ما اتعملش')}
        {yes('skipBooked', 'من غير اللي حاجزين دلوقتي')}
        <div>
          <button type="button" className="link" onClick={() => setAudience({})}>
            امسح الفلاتر
          </button>
        </div>
      </Group>
    </section>
  );
}

const stars: [string, string, Audience][] = [
  ['bad', 'ضعيف (1 أو 2)', { starsFrom: undefined, starsTo: 2 }],
  ['middle', 'متوسط (3)', { starsFrom: 3, starsTo: 3 }],
  ['good', 'حلو (4 أو 5)', { starsFrom: 4, starsTo: undefined }],
];

const Group = ({ title, children }: { title: string; children: ReactNode }) => (
  <fieldset>
    <legend>{title}</legend>
    <div className="stack">{children}</div>
  </fieldset>
);

/** Several of a few. None chosen means any. */
export const Choices = ({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: [string, string][];
  value: string[];
  onChange: (value: string[]) => void;
}) => (
  <div role="group" aria-label={label} className="field">
    <span>{label}</span>
    <div className="choices">
      {options.map(([id, text]) => (
        <Check
          key={id}
          label={text}
          checked={value.includes(id)}
          onChange={(event) =>
            onChange(event.target.checked ? [...value, id] : value.filter((v) => v !== id))
          }
        />
      ))}
    </div>
  </div>
);
