'use client';

import { api } from '@/lib/api';
import type { Me } from '@/lib/types';
import { useApi } from '@/lib/use-api';
import { Field, Form } from '@/ui/kit';

export default function Password() {
  const me = useApi<Me>('/staff/auth/me');
  const password = { type: 'password', className: 'ltr', required: true };
  return (
    <div className="login">
      <title>كلمة السر</title>
      <div className="card">
        <h1>غير كلمة السر</h1>
        <p className="mute">
          {me.data?.mustChangePassword
            ? 'دي كلمة سر مؤقتة. اختار كلمة سر ليك لوحدك عشان تكمل.'
            : '10 حروف أو أكتر.'}
        </p>
        <Form
          submit="حفظ"
          onSubmit={async (fields) => {
            await api.post('/staff/auth/password', {
              currentPassword: fields.raw('current'),
              newPassword: fields.raw('new'),
            });
            location.assign('/');
          }}
          extra={!me.data?.mustChangePassword && <a href="/">رجوع</a>}
        >
          <Field
            label="كلمة السر الحالية"
            name="current"
            autoComplete="current-password"
            {...password}
          />
          <Field
            label="كلمة السر الجديدة"
            name="new"
            autoComplete="new-password"
            minLength={10}
            help="10 حروف على الأقل"
            {...password}
          />
        </Form>
      </div>
    </div>
  );
}
