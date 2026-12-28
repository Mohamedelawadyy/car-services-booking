import { readBrand } from '@/lib/brand';
import { LoginForm } from './form';

export default async function Login() {
  const { name } = await readBrand();
  return (
    <div className="login">
      <title>{`دخول | ${name.ar}`}</title>
      <div className="card">
        <div className="row">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/brand/logo.png"
            alt=""
            width={56}
            height={56}
            style={{ borderRadius: 'var(--rb)' }}
          />
          <div>
            <h1>{name.ar}</h1>
            <p className="mute">لوحة التحكم</p>
          </div>
        </div>
        <LoginForm />
      </div>
    </div>
  );
}
