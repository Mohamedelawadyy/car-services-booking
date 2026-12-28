'use client';

import { api } from '@/lib/api';
import { Field, Form } from '@/ui/kit';

export const LoginForm = () => (
  <Form
    submit="دخول"
    onSubmit={async (fields) => {
      const { mustChangePassword } = await api.signIn(fields.text('email'), fields.raw('password'));
      location.assign(mustChangePassword ? '/password' : '/');
    }}
  >
    <Field
      label="الإيميل"
      name="email"
      type="email"
      autoComplete="username"
      className="ltr"
      required
    />
    <Field
      label="كلمة السر"
      name="password"
      type="password"
      autoComplete="current-password"
      className="ltr"
      required
    />
  </Form>
);
