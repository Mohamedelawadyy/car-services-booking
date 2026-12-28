'use client';

import { useState } from 'react';
import { api } from '@/lib/api';
import { permissionText } from '@/lib/texts';
import type { Role } from '@/lib/types';
import { Act, Check, Dialog, Field, Form } from '@/ui/kit';
import type { RoleList } from './page';

/** Who may do what. A click on a role changes it. */
export function Roles({ list, onChanged }: { list: RoleList; onChanged: () => void }) {
  const [open, setOpen] = useState<Role | 'new' | null>(null);
  const done = () => {
    setOpen(null);
    onChanged();
  };
  const role = open === 'new' ? null : open;
  return (
    <>
      <div>
        <button type="button" className="btn" onClick={() => setOpen('new')}>
          دور جديد
        </button>
      </div>
      <section className="card list">
        <table>
          <thead>
            <tr>
              <th>الصلاحية</th>
              {list.roles.map((r) => (
                <th key={r.id}>
                  {r.locked ? (
                    r.nameAr
                  ) : (
                    <button type="button" className="link" onClick={() => setOpen(r)}>
                      {r.nameAr}
                    </button>
                  )}
                  <div className="small">{r.people} موظف</div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {list.permissions.map((permission) => (
              <tr key={permission}>
                <td>{permissionText[permission]}</td>
                {list.roles.map((r) => {
                  const has = r.locked || r.permissions.includes(permission);
                  return (
                    <td key={r.id}>
                      <span
                        className={has ? 'yes' : 'no'}
                        role="img"
                        aria-label={has ? 'أيوه' : 'لا'}
                      />
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      {open && (
        <Dialog title={role?.nameAr ?? 'دور جديد'} onClose={() => setOpen(null)}>
          <Form
            submit="حفظ الدور"
            onSubmit={async (fields) => {
              const body = {
                nameAr: fields.text('nameAr'),
                nameEn: fields.text('nameEn'),
                permissions: fields.all('permission'),
              };
              if (role) await api.put(`/roles/${role.id}`, body);
              else await api.post('/roles', body);
              done();
            }}
            extra={
              role && (
                <Act
                  className="btn o danger"
                  confirm={`دور "${role.nameAr}" هيتمسح.`}
                  run={async () => {
                    await api.delete(`/roles/${role.id}`);
                    done();
                  }}
                >
                  مسح الدور
                </Act>
              )
            }
          >
            <div className="row">
              <Field
                label="الاسم بالعربي"
                name="nameAr"
                defaultValue={role?.nameAr}
                minLength={2}
                required
              />
              <Field
                label="الاسم بالإنجليزي"
                name="nameEn"
                className="ltr"
                defaultValue={role?.nameEn}
                minLength={2}
                required
              />
            </div>
            {list.permissions.map((permission) => (
              <Check
                key={permission}
                name="permission"
                value={permission}
                label={permissionText[permission]}
                defaultChecked={role?.permissions.includes(permission)}
              />
            ))}
          </Form>
        </Dialog>
      )}
    </>
  );
}
