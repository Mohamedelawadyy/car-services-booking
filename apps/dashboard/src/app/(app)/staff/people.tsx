'use client';

import { useState } from 'react';
import { api } from '@/lib/api';
import { formatMoment, formatPhone } from '@/lib/format';
import { useSession } from '@/lib/session-context';
import type { Role, StaffMember } from '@/lib/types';
import { Act, Check, Dialog, Field, Form, Select, Tag } from '@/ui/kit';

interface Assignment {
  roleId: string;
  /** Empty = every branch. */
  branchId: string;
}

export function People({
  people,
  roles,
  onChanged,
}: {
  people: StaffMember[];
  roles: Role[];
  onChanged: () => void;
}) {
  const [open, setOpen] = useState<StaffMember | 'new' | null>(null);
  const [password, setPassword] = useState<{ name: string; value: string } | null>(null);
  return (
    <>
      <div>
        <button type="button" className="btn" onClick={() => setOpen('new')}>
          موظف جديد
        </button>
      </div>
      <section className="card list">
        <table>
          <thead>
            <tr>
              <th>الاسم</th>
              <th>الإيميل</th>
              <th>الدور والفرع</th>
              <th>آخر دخول</th>
              <th>الحالة</th>
            </tr>
          </thead>
          <tbody>
            {people.map((p) => (
              <tr key={p.id} className={p.active ? undefined : 'off'}>
                <td>
                  <button type="button" className="link" onClick={() => setOpen(p)}>
                    {p.name}
                  </button>
                </td>
                <td>
                  <bdi>{p.email}</bdi>
                </td>
                <td>
                  {p.roles
                    .map((r) => `${r.nameAr}، ${r.branch?.nameAr ?? 'كل الفروع'}`)
                    .join(' / ')}
                </td>
                <td>{p.lastLoginAt ? formatMoment(p.lastLoginAt) : 'لسه ما دخلش'}</td>
                <td>
                  <Tag of={p.active ? ['شغال', 'good'] : ['موقوف', 'quiet']} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      {open && (
        <PersonDialog
          person={open === 'new' ? null : open}
          roles={roles}
          onClose={() => setOpen(null)}
          onSaved={() => {
            setOpen(null);
            onChanged();
          }}
          onPassword={(name, value) => setPassword({ name, value })}
        />
      )}
      {password && (
        <Dialog title="كلمة السر المؤقتة" onClose={() => setPassword(null)}>
          <p>ادي كلمة السر دي لـ {password.name}. مش هتظهر تاني، وهيغيرها أول ما يدخل.</p>
          <p style={{ fontSize: 24, fontWeight: 700 }} dir="ltr">
            {password.value}
          </p>
        </Dialog>
      )}
    </>
  );
}

function PersonDialog({
  person,
  roles,
  onClose,
  onSaved,
  onPassword,
}: {
  person: StaffMember | null;
  roles: Role[];
  onClose: () => void;
  onSaved: () => void;
  onPassword: (name: string, value: string) => void;
}) {
  const [given, setGiven] = useState<Assignment[]>(
    () =>
      person?.roles.map((r) => ({ roleId: r.roleId, branchId: r.branch?.id ?? '' })) ?? [
        { roleId: '', branchId: '' },
      ],
  );
  return (
    <Dialog title={person?.name ?? 'موظف جديد'} onClose={onClose}>
      <Form
        submit="حفظ"
        onSubmit={async (fields) => {
          const assignments = given.map((a) => ({
            roleId: a.roleId,
            branchId: a.branchId || null,
          }));
          const details = { name: fields.text('name'), phone: fields.text('phone') || null };
          if (person) {
            await api.patch(`/staff/${person.id}`, {
              ...details,
              active: fields.checked('active'),
            });
            await api.put(`/staff/${person.id}/roles`, { roles: assignments });
          } else {
            const { temporaryPassword } = await api.post<{ temporaryPassword: string }>('/staff', {
              ...details,
              email: fields.text('email'),
              roles: assignments,
            });
            onPassword(details.name, temporaryPassword);
          }
          onSaved();
        }}
        extra={
          person && (
            <Act
              className="btn o"
              confirm="كلمة السر الحالية هتقف، وهيطلع من كل الأجهزة."
              run={async () => {
                const { temporaryPassword } = await api.post<{ temporaryPassword: string }>(
                  `/staff/${person.id}/reset-password`,
                );
                onPassword(person.name, temporaryPassword);
                onClose();
              }}
            >
              كلمة سر مؤقتة جديدة
            </Act>
          )
        }
      >
        <div className="row">
          <Field label="الاسم" name="name" defaultValue={person?.name} minLength={2} required />
          <Field
            label="الموبايل (اختياري)"
            name="phone"
            type="tel"
            className="ltr"
            defaultValue={formatPhone(person?.phone ?? null)}
          />
        </div>
        {!person && (
          <Field
            label="الإيميل"
            name="email"
            type="email"
            className="ltr"
            autoComplete="off"
            required
          />
        )}
        <Assignments roles={roles} given={given} onChange={setGiven} />
        {person && (
          <Check name="active" label="يقدر يدخل على النظام" defaultChecked={person.active} />
        )}
      </Form>
    </Dialog>
  );
}

function Assignments({
  roles,
  given,
  onChange,
}: {
  roles: Role[];
  given: Assignment[];
  onChange: (list: Assignment[]) => void;
}) {
  const { branches } = useSession();
  const set = (index: number, change: Partial<Assignment>) =>
    onChange(given.map((a, i) => (i === index ? { ...a, ...change } : a)));
  return (
    <>
      {given.map((a, index) => {
        const locked = roles.find((r) => r.id === a.roleId)?.locked;
        return (
          <div key={index} className="row" style={{ alignItems: 'end' }}>
            <Select
              label="الدور"
              empty="اختار"
              required
              value={a.roleId}
              options={roles.map((r) => [r.id, r.nameAr])}
              onChange={(event) =>
                set(index, {
                  roleId: event.target.value,
                  // The general manager covers every branch.
                  ...(roles.find((r) => r.id === event.target.value)?.locked
                    ? { branchId: '' }
                    : {}),
                })
              }
            />
            <Select
              label="الفرع"
              empty="كل الفروع"
              disabled={locked}
              value={a.branchId}
              options={branches.map((b) => [b.id, b.nameAr])}
              onChange={(event) => set(index, { branchId: event.target.value })}
            />
            {given.length > 1 && (
              <button
                type="button"
                className="btn o danger"
                onClick={() => onChange(given.filter((_, i) => i !== index))}
              >
                شيل
              </button>
            )}
          </div>
        );
      })}
      <div>
        <button
          type="button"
          className="link"
          onClick={() => onChange([...given, { roleId: '', branchId: '' }])}
        >
          دور تاني لنفس الشخص
        </button>
      </div>
    </>
  );
}
