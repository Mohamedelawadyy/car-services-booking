import type { OtpMethod } from '../src/generated/prisma/client.js';
import { CleanupService } from '../src/common/cleanup.service.js';
import { normalizePhone } from '../src/common/contacts.js';
import { ChannelStore } from '../src/otp/channel-store.js';
import { type Client, startApp, type TestApp } from './support/app.js';

const PROJECT = 'nova-service';
let t: TestApp;

beforeAll(async () => {
  t = await startApp();
  const store = t.app.get(ChannelStore);
  const verifiedAt = new Date();
  await t.prisma.otpChannel.createMany({
    data: [
      {
        method: 'WHATSAPP',
        verifiedAt,
        config: store.encrypt('WHATSAPP', {
          phoneNumberId: '1234567890',
          accessToken: 'whatsapp-token',
          templateName: 'sign_in_code',
          templateLanguage: 'ar',
        }),
      },
      {
        method: 'EMAIL',
        verifiedAt,
        config: store.encrypt('EMAIL', {
          host: '127.0.0.1',
          port: t.providers.smtpPort,
          secure: false,
          username: '',
          password: '',
          from: 'codes@example.com',
        }),
      },
      {
        method: 'FIREBASE_SMS',
        verifiedAt,
        config: store.encrypt('FIREBASE_SMS', { projectId: PROJECT }),
      },
    ],
  });
});
afterAll(() => t.stop());
beforeEach(() => use('WHATSAPP', 'EMAIL'));

const use = (primary: OtpMethod, fallback: OtpMethod | null = null) =>
  t.prisma.otpSettings.update({ where: { id: 1 }, data: { primary, fallback } });

/** Lets a test ask for a second code without waiting a minute. */
const skipWait = () =>
  t.prisma.$executeRaw`UPDATE otp_requests SET created_at = created_at - interval '2 minutes'`;

const codeFor = (target: string) =>
  target.includes('@')
    ? t.providers.lastEmailCode(target)
    : t.providers.lastWhatsAppCode(normalizePhone(target)!);

/** Asks for a code, reads it from the fake inbox and sends it back. */
async function prove(client: Client, target: string, extra: object = {}) {
  const method = target.includes('@') ? 'EMAIL' : 'WHATSAPP';
  const sent = await client.post('/auth/code', { method, target, ...extra }).expect(200);
  return client.post('/auth/code/verify', {
    requestId: sent.body.requestId,
    code: codeFor(target),
    ...extra,
  });
}

async function register(phone: string, email: string) {
  const client = t.client();
  const { body } = await prove(client, phone);
  const response = await client
    .post('/auth/register', { proofToken: body.proofToken, name: 'أحمد سامي', phone, email })
    .expect(201);
  return { id: response.body.customer.id as string, tokens: response.body.tokens };
}

describe('signing in with a code', () => {
  it('sends the code with the approved WhatsApp template', async () => {
    await t.client().post('/auth/code', { target: '٠١٠٠٠٠٠٠٠٠١' }).expect(200);
    const message = t.providers.messages.at(-1)!;
    const code = t.providers.lastWhatsAppCode('+201000000001');
    expect(code).toMatch(/^\d{6}$/);
    expect(message.path).toBe('/1234567890/messages');
    expect(message.authorization).toBe('Bearer whatsapp-token');
    expect(message.body).toMatchObject({
      messaging_product: 'whatsapp',
      to: '201000000001',
      template: {
        name: 'sign_in_code',
        language: { code: 'ar' },
        components: [
          { type: 'body', parameters: [{ type: 'text', text: code }] },
          { type: 'button', sub_type: 'url', index: '0', parameters: [{ text: code }] },
        ],
      },
    });
  });

  it('registers a new customer, then signs the same one in', async () => {
    const { id } = await register('01000000002', 'two@example.com');
    await skipWait();
    const again = await prove(t.client(), '+201000000002');
    expect(again.body).toMatchObject({
      status: 'signed_in',
      customer: { id, phoneVerified: true, email: 'two@example.com', emailVerified: false },
    });
    const me = await t.client(again.body.tokens.accessToken).get('/me').expect(200);
    expect(me.body.name).toBe('أحمد سامي');
  });

  it('accepts a code typed with Arabic digits', async () => {
    const client = t.client();
    const sent = await client.post('/auth/code', { target: '01000000003' }).expect(200);
    const arabic = codeFor('+201000000003').replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]!);
    const response = await client
      .post('/auth/code/verify', { requestId: sent.body.requestId, code: arabic })
      .expect(200);
    expect(response.body.status).toBe('registration_required');
  });

  it('works by email', async () => {
    const response = await prove(t.client(), 'four@example.com');
    expect(response.body.status).toBe('registration_required');
  });

  it('stops after five wrong tries, even with the right code', async () => {
    const client = t.client();
    const sent = await client.post('/auth/code', { target: '01000000005' }).expect(200);
    const code = codeFor('+201000000005');
    const wrong = code === '000000' ? '111111' : '000000';
    const { requestId } = sent.body;
    await Promise.all(
      Array.from({ length: 5 }, () =>
        client.post('/auth/code/verify', { requestId, code: wrong }).expect(400),
      ),
    );
    const last = await client.post('/auth/code/verify', { requestId, code }).expect(400);
    expect(last.body.code).toBe('wrong_code');
  });

  it('uses a code once, and refuses one that has expired', async () => {
    const client = t.client();
    const sent = await client.post('/auth/code', { target: '01000000006' }).expect(200);
    const answer = { requestId: sent.body.requestId, code: codeFor('+201000000006') };
    await client.post('/auth/code/verify', answer).expect(200);
    await client.post('/auth/code/verify', answer).expect(400);

    await skipWait();
    const second = await client.post('/auth/code', { target: '01000000006' }).expect(200);
    await t.prisma.otpRequest.update({
      where: { id: second.body.requestId },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    await client
      .post('/auth/code/verify', {
        requestId: second.body.requestId,
        code: codeFor('+201000000006'),
      })
      .expect(400);
  });

  it('limits how many codes one phone can get', async () => {
    const target = '01000000007';
    const both = await Promise.all([
      t.client().post('/auth/code', { target }),
      t.client().post('/auth/code', { target }),
    ]);
    expect(new Set(both.map((r) => r.status))).toEqual(new Set([200, 429]));
    const refused = both.find((r) => r.status === 429)!;
    expect(refused.body).toMatchObject({ code: 'wait_to_resend' });
    expect(refused.body.retryAfterSeconds).toBeGreaterThan(50);

    for (let i = 0; i < 4; i++) {
      await skipWait();
      await t.client().post('/auth/code', { target }).expect(200);
    }
    await skipWait();
    const sixth = await t.client().post('/auth/code', { target }).expect(429);
    expect(sixth.body.code).toBe('too_many_codes');
  });

  it('says so when the code could not be sent, without the reason', async () => {
    t.providers.state.whatsAppFails = true;
    try {
      const response = await t.client().post('/auth/code', { target: '01000000008' }).expect(502);
      expect(response.body).toEqual({
        code: 'code_not_sent',
        message: 'The code could not be sent',
      });
    } finally {
      t.providers.state.whatsAppFails = false;
    }
  });

  it('names the wrong fields', async () => {
    const response = await t
      .client()
      .post('/auth/register', { proofToken: 'x', name: 'ا', phone: '123', email: 'nope' })
      .expect(400);
    expect(response.body.code).toBe('invalid_input');
    expect(response.body.fields.map((f: { path: string }) => f.path)).toEqual([
      'name',
      'phone',
      'email',
    ]);
  });

  it('only registers with the contact that was proved', async () => {
    const client = t.client();
    const { body } = await prove(client, '01000000009');
    const response = await client
      .post('/auth/register', {
        proofToken: body.proofToken,
        name: 'Someone',
        phone: '01099999999',
        email: 'nine@example.com',
      })
      .expect(400);
    expect(response.body.code).toBe('contact_not_proved');
  });
});

describe('Firebase SMS', () => {
  beforeEach(() => use('FIREBASE_SMS'));

  const attempt = async (target: string, claims: object, project = PROJECT) => {
    const client = t.client();
    const sent = await client.post('/auth/code', { target }).expect(200);
    const idToken = await t.providers.firebaseToken({ ...claims }, project);
    return client.post('/auth/code/verify', { requestId: sent.body.requestId, idToken });
  };

  it('accepts a fresh token for the same phone', async () => {
    const response = await attempt('01100000001', { phone_number: '+201100000001' });
    expect(response.status).toBe(200);
    expect(response.body.status).toBe('registration_required');
  });

  it.each([
    ['another phone', { phone_number: '+201100000099' }, PROJECT],
    ['another project', { phone_number: '+201100000002' }, 'someone-else'],
    [
      'an old sign-in',
      { phone_number: '+201100000002', auth_time: Math.floor(Date.now() / 1000) - 600 },
      PROJECT,
    ],
    [
      'another kind of sign-in',
      { phone_number: '+201100000002', firebase: { sign_in_provider: 'custom' } },
      PROJECT,
    ],
  ])('refuses a token for %s', async (_, claims, project) => {
    await skipWait();
    const response = await attempt('01100000002', claims, project);
    expect(response.status).toBe(400);
    expect(response.body.code).toBe('wrong_code');
  });
});

describe('when the center changes the method', () => {
  it('never signs in through a contact that was not confirmed', async () => {
    const { id } = await register('01200000001', 'owner@example.com');
    await use('EMAIL');

    const client = t.client();
    const byEmail = await prove(client, 'owner@example.com');
    expect(byEmail.body.status).toBe('confirm_other_contact');
    expect(byEmail.body.tokens).toBeUndefined();
    expect(byEmail.body.methods).toEqual(['WHATSAPP', 'FIREBASE_SMS']);

    // The old method is closed to everyone except someone part way through.
    await skipWait();
    const closed = await client
      .post('/auth/code', { method: 'WHATSAPP', target: '01200000001' })
      .expect(400);
    expect(closed.body.code).toBe('method_unavailable');

    const proofToken = byEmail.body.proofToken;
    const joined = await prove(client, '+201200000001', { proofToken });
    expect(joined.body).toMatchObject({
      status: 'signed_in',
      customer: { id, phoneVerified: true, emailVerified: true },
    });

    await skipWait();
    const next = await prove(t.client(), 'owner@example.com');
    expect(next.body).toMatchObject({ status: 'signed_in', customer: { id } });
  });

  it('lets the real owner of a mistyped email register', async () => {
    await register('01200000002', 'typo@example.com');
    const client = t.client();
    const { body } = await prove(client, 'typo@example.com');
    const response = await client
      .post('/auth/register', {
        proofToken: body.proofToken,
        name: 'Real Owner',
        phone: '01200000003',
        email: 'typo@example.com',
      })
      .expect(201);
    expect(response.body.customer.emailVerified).toBe(true);
  });
});

describe('sessions', () => {
  it('replaces the refresh token, and ends the session when an old one returns', async () => {
    const { tokens } = await register('01500000001', 'session@example.com');
    const client = t.client();
    const second = await client
      .post('/auth/refresh', { refreshToken: tokens.refreshToken })
      .expect(200);
    // Within half a minute the old one still works, for a lost answer.
    const third = await client
      .post('/auth/refresh', { refreshToken: tokens.refreshToken })
      .expect(200);
    await t.client(third.body.accessToken).get('/me').expect(200);
    await client.post('/auth/refresh', { refreshToken: second.body.refreshToken }).expect(401);

    await t.prisma.$executeRaw`UPDATE sessions SET rotated_at = rotated_at - interval '1 minute'`;
    await client.post('/auth/refresh', { refreshToken: tokens.refreshToken }).expect(401);
    await t.client(third.body.accessToken).get('/me').expect(401);
  });

  it('signs out at once', async () => {
    const { tokens } = await register('01500000002', 'logout@example.com');
    const client = t.client(tokens.accessToken);
    await client.post('/auth/logout').expect(204);
    await client.get('/me').expect(401);
    await client.post('/auth/refresh', { refreshToken: tokens.refreshToken }).expect(401);
  });

  it('keeps customers out of staff routes', async () => {
    const { tokens } = await register('01500000003', 'curious@example.com');
    const client = t.client(tokens.accessToken);
    await client.get('/staff').expect(401);
    await client.get('/settings/otp').expect(401);
    await client.post('/staff/auth/refresh', { refreshToken: tokens.refreshToken }).expect(401);
  });
});

describe('the account', () => {
  it('confirms a new phone before using it', async () => {
    const { tokens } = await register('01500000010', 'move@example.com');
    const other = await register('01500000011', 'other@example.com');
    const client = t.client(tokens.accessToken);
    const send = (target: string) =>
      client.post('/me/contacts/code', { method: 'WHATSAPP', target }).expect(200);

    const sent = await send('01500000012');
    const answer = { requestId: sent.body.requestId, code: codeFor('+201500000012') };
    // Somebody else cannot use the code on their own account, or to sign in.
    await t.client(other.tokens.accessToken).post('/me/contacts/confirm', answer).expect(400);
    await t.client().post('/auth/code/verify', answer).expect(400);
    const done = await client.post('/me/contacts/confirm', answer).expect(200);
    expect(done.body).toMatchObject({ phone: '+201500000012', phoneVerified: true });

    await skipWait();
    const taken = await send('01500000011');
    const response = await client
      .post('/me/contacts/confirm', {
        requestId: taken.body.requestId,
        code: codeFor('+201500000011'),
      })
      .expect(409);
    expect(response.body.code).toBe('contact_in_use');
  });

  it('removes personal details when the customer deletes it', async () => {
    const { id, tokens } = await register('01500000020', 'bye@example.com');
    const client = t.client(tokens.accessToken);
    await client.delete('/me').expect(204);
    await client.get('/me').expect(401);
    expect(await t.prisma.customer.findUniqueOrThrow({ where: { id } })).toMatchObject({
      name: null,
      phone: null,
      email: null,
    });
    await skipWait();
    const again = await prove(t.client(), '+201500000020');
    expect(again.body.status).toBe('registration_required');
  });
});

it('cleans up old codes and sessions', async () => {
  const later = Date.now() + 200 * 86_400_000;
  await t.app.get(CleanupService).run(later);
  expect(await t.prisma.otpRequest.count()).toBe(0);
  expect(await t.prisma.session.count()).toBe(0);
});
