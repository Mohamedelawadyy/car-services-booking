'use client';

import { useState } from 'react';
import { api } from '@/lib/api';
import { dayToDate, formatDay, formatMinute, fromClock, localDay, toClock } from '@/lib/format';
import { useSession } from '@/lib/session-context';
import { weekdays } from '@/lib/texts';
import type { ManagedBranch } from '@/lib/types';
import { useApi } from '@/lib/use-api';
import {
  Act,
  Check,
  Dialog,
  Field,
  Form,
  Loaded,
  NumberField,
  Page,
  Tabs,
  Tag,
  useToast,
} from '@/ui/kit';

export default function Branches() {
  const { me } = useSession();
  const branches = useApi<ManagedBranch[]>('/branches');
  const [openId, setOpenId] = useState<string | null>(null);
  const everywhere = me.access.some(
    (a) => a.branchId === null && a.permissions.includes('settings.manage'),
  );
  const open = branches.data?.find((b) => b.id === openId);
  return (
    <Page
      title="الفروع والمواعيد"
      actions={
        everywhere && (
          <button type="button" className="btn" onClick={() => setOpenId('new')}>
            فرع جديد
          </button>
        )
      }
    >
      <Loaded from={branches}>
        {(list) => (
          <div className="cards">
            {list.map((b) => (
              <section key={b.id} className="card stack">
                <div className="row sp">
                  <h2>{b.nameAr}</h2>
                  <Tag of={b.active ? ['شغال', 'good'] : ['مقفول', 'quiet']} />
                </div>
                <p className="mute">{b.addressAr}</p>
                <p>{b.capacity} عربية في نفس الوقت</p>
                <table>
                  <tbody>
                    {weekdays.map(([day, name]) => {
                      const hours = b.hours.find((h) => h.weekday === day);
                      return (
                        <tr key={day}>
                          <td>{name}</td>
                          <td>
                            {hours
                              ? `${formatMinute(hours.opensMinute)} لحد ${formatMinute(hours.closesMinute)}`
                              : 'إجازة'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                <button type="button" className="btn o" onClick={() => setOpenId(b.id)}>
                  تعديل
                </button>
              </section>
            ))}
          </div>
        )}
      </Loaded>
      {(open || openId === 'new') && (
        <BranchDialog
          branch={open ?? null}
          onClose={() => setOpenId(null)}
          onChanged={() => void branches.mutate()}
        />
      )}
    </Page>
  );
}

function BranchDialog({
  branch,
  onClose,
  onChanged,
}: {
  branch: ManagedBranch | null;
  onClose: () => void;
  onChanged: () => void;
}) {
  const toast = useToast();
  const [view, setView] = useState<'details' | 'hours' | 'closures'>('details');
  const saved = () => {
    toast('اتحفظ.');
    onChanged();
  };
  return (
    <Dialog title={branch?.nameAr ?? 'فرع جديد'} onClose={onClose} wide>
      {branch && (
        <Tabs
          label="الفرع"
          value={view}
          onChange={setView}
          options={[
            ['details', 'البيانات'],
            ['hours', 'ساعات الشغل'],
            ['closures', 'الإجازات'],
          ]}
        />
      )}
      {view === 'details' && (
        <Form
          submit="حفظ"
          onSubmit={async (fields) => {
            const body = {
              nameAr: fields.text('nameAr'),
              nameEn: fields.text('nameEn'),
              addressAr: fields.text('addressAr'),
              addressEn: fields.text('addressEn'),
              phone: fields.text('phone') || null,
              capacity: fields.number('capacity'),
            };
            if (branch) {
              await api.patch(`/branches/${branch.id}`, {
                ...body,
                active: fields.checked('active'),
              });
              saved();
            } else {
              await api.post('/branches', body);
              // The menus of the whole dashboard list the branches.
              location.reload();
            }
          }}
        >
          <div className="row">
            <Field
              label="الاسم بالعربي"
              name="nameAr"
              defaultValue={branch?.nameAr}
              minLength={2}
              required
            />
            <Field
              label="الاسم بالإنجليزي"
              name="nameEn"
              className="ltr"
              defaultValue={branch?.nameEn}
              minLength={2}
              required
            />
          </div>
          <div className="row">
            <Field label="العنوان بالعربي" name="addressAr" defaultValue={branch?.addressAr} />
            <Field
              label="العنوان بالإنجليزي"
              name="addressEn"
              className="ltr"
              defaultValue={branch?.addressEn}
            />
          </div>
          <div className="row">
            <Field
              label="التليفون"
              name="phone"
              className="ltr"
              defaultValue={branch?.phone ?? ''}
            />
            <NumberField
              label="كام عربية في نفس الوقت"
              name="capacity"
              defaultValue={branch?.capacity ?? 2}
              required
            />
          </div>
          {branch ? (
            <Check
              name="active"
              label="الفرع شغال وبيظهر في الأبلكيشن"
              defaultChecked={branch.active}
            />
          ) : (
            <p className="mute">
              بعد الحفظ حدد ساعات الشغل عشان الحجز يفتح. المخزن بتاع الفرع بيتعمل لوحده.
            </p>
          )}
        </Form>
      )}
      {branch && view === 'hours' && <Hours branch={branch} onChanged={saved} />}
      {branch && view === 'closures' && <Closures branch={branch} />}
    </Dialog>
  );
}

function Hours({ branch, onChanged }: { branch: ManagedBranch; onChanged: () => void }) {
  const [open, setOpen] = useState(() => new Set(branch.hours.map((h) => h.weekday)));
  return (
    <Form
      submit="حفظ الساعات"
      onSubmit={async (fields) => {
        await api.put(`/branches/${branch.id}/hours`, {
          hours: weekdays
            .filter(([day]) => open.has(day))
            .map(([day]) => ({
              weekday: day,
              opensMinute: fromClock(fields.text(`from${day}`)),
              closesMinute: fromClock(fields.text(`to${day}`)),
            })),
        });
        onChanged();
      }}
    >
      <table>
        <tbody>
          {weekdays.map(([day, name]) => {
            const hours = branch.hours.find((h) => h.weekday === day);
            return (
              <tr key={day}>
                <td>
                  <Check
                    label={name}
                    checked={open.has(day)}
                    onChange={(event) => {
                      const next = new Set(open);
                      if (event.target.checked) next.add(day);
                      else next.delete(day);
                      setOpen(next);
                    }}
                  />
                </td>
                <td>
                  {open.has(day) ? (
                    <span className="row">
                      <input
                        className="in"
                        style={{ width: 140 }}
                        type="time"
                        name={`from${day}`}
                        aria-label={`${name} من`}
                        defaultValue={toClock(hours?.opensMinute ?? 540)}
                        required
                      />
                      لحد
                      <input
                        className="in"
                        style={{ width: 140 }}
                        type="time"
                        name={`to${day}`}
                        aria-label={`${name} لحد`}
                        defaultValue={toClock(hours?.closesMinute ?? 1020)}
                        required
                      />
                    </span>
                  ) : (
                    <span className="mute">إجازة</span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </Form>
  );
}

function Closures({ branch }: { branch: ManagedBranch }) {
  const toast = useToast();
  const closures = useApi<{ day: string; reason: string }[]>(`/branches/${branch.id}/closures`);
  return (
    <>
      <Form
        submit="اقفل اليوم"
        onSubmit={async (fields) => {
          const { existingBookings } = await api.put<{ existingBookings: number }>(
            `/branches/${branch.id}/closures/${fields.text('day')}`,
            { reason: fields.text('reason') },
          );
          await closures.mutate();
          toast(
            existingBookings
              ? `اليوم اتقفل، بس فيه ${existingBookings} حجز لسه قايم. كلم أصحابهم وغير مواعيدهم.`
              : 'اليوم اتقفل للحجز.',
            existingBookings > 0,
          );
        }}
      >
        <div className="row">
          <Field label="اليوم" name="day" type="date" min={localDay()} required />
          <Field label="السبب" name="reason" placeholder="عيد، جرد، صيانة" maxLength={200} />
        </div>
      </Form>
      <Loaded from={closures}>
        {(list) =>
          list.length ? (
            <table>
              <tbody>
                {list.map((c) => (
                  <tr key={c.day}>
                    <td>{formatDay(dayToDate(c.day))}</td>
                    <td>{c.reason}</td>
                    <td>
                      <Act
                        className="btn o s"
                        run={async () => {
                          await api.delete(`/branches/${branch.id}/closures/${c.day}`);
                          await closures.mutate();
                        }}
                      >
                        افتحه تاني
                      </Act>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="mute">مفيش أيام مقفولة جاية.</p>
          )
        }
      </Loaded>
    </>
  );
}
