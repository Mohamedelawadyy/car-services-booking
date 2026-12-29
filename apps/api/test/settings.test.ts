import { provision } from '../src/cli/setup.js';
import { brand, type Client, startApp, type TestApp } from './support/app.js';

let t: TestApp;
let gm: Client;

beforeAll(async () => {
  t = await startApp();
  gm = await t.signIn('gm@example.com');
});
afterAll(() => t.stop());

const whatsApp = {
  phoneNumberId: '555000',
  accessToken: 'very-secret-token',
  templateName: 'sign_in_code',
};

describe('the confirmation method', () => {
  it('goes live only after a real code arrives', async () => {
    const before = await t.client().post('/auth/code', { target: '01000000001' }).expect(400);
    expect(before.body.code).toBe('sign_in_not_ready');

    const saved = await gm.put('/settings/otp/channels/WHATSAPP', whatsApp).expect(200);
    const channel = saved.body.channels.find((c: { method: string }) => c.method === 'WHATSAPP');
    expect(channel).toMatchObject({ ready: false, pending: { phoneNumberId: '555000' } });

    const early = await gm
      .patch('/settings/otp', { primary: 'WHATSAPP', fallback: null })
      .expect(400);
    expect(early.body.code).toBe('method_not_tested');

    const sent = await gm
      .post('/settings/otp/channels/WHATSAPP/test', { target: '01000000002' })
      .expect(200);
    const answer = {
      requestId: sent.body.requestId,
      code: t.providers.lastWhatsAppCode('+201000000002'),
    };
    // A test code does not sign anyone in.
    await t.client().post('/auth/code/verify', answer).expect(400);
    await gm.post('/settings/otp/channels/WHATSAPP/test/confirm', answer).expect(200);
    await gm.patch('/settings/otp', { primary: 'WHATSAPP', fallback: null }).expect(200);

    const config = await t.client().get('/config').expect(200);
    expect(config.body).toEqual({
      brandId: 'nova',
      nameAr: 'نوفا سيرفس',
      nameEn: 'Nova Service',
      features: [],
      currency: 'EGP',
      signIn: { primary: 'WHATSAPP', fallback: null, codeLength: 6 },
    });
    await t.client().post('/auth/code', { target: '01000000001' }).expect(200);
  });

  it('keeps the working details while new ones wait for a test', async () => {
    await gm
      .put('/settings/otp/channels/WHATSAPP', { ...whatsApp, phoneNumberId: '666000' })
      .expect(200);
    await t.client().post('/auth/code', { target: '01000000003' }).expect(200);
    expect(t.providers.messages.at(-1)!.path).toBe('/555000/messages');

    const sent = await gm
      .post('/settings/otp/channels/WHATSAPP/test', { target: '01000000004' })
      .expect(200);
    expect(t.providers.messages.at(-1)!.path).toBe('/666000/messages');
    // Changed after the test was sent, so that test proves nothing.
    await gm
      .put('/settings/otp/channels/WHATSAPP', { ...whatsApp, phoneNumberId: '777000' })
      .expect(200);
    const stale = await gm
      .post('/settings/otp/channels/WHATSAPP/test/confirm', {
        requestId: sent.body.requestId,
        code: t.providers.lastWhatsAppCode('+201000000004'),
      })
      .expect(409);
    expect(stale.body.code).toBe('channel_changed');
  });

  it('tells the manager why a test failed', async () => {
    t.providers.state.whatsAppFails = true;
    const response = await gm
      .post('/settings/otp/channels/WHATSAPP/test', { target: '01000000005' })
      .expect(502);
    t.providers.state.whatsAppFails = false;
    expect(response.body.reason).toContain('Template does not exist');
  });

  it('never shows or stores a secret in the clear', async () => {
    const settings = await gm.get('/settings/otp').expect(200);
    const rows = await t.prisma.otpChannel.findMany();
    const log = await t.prisma.auditLog.findMany();
    expect(JSON.stringify([settings.body, rows, log])).not.toContain('very-secret-token');
  });

  it('names a wrong field without repeating its value', async () => {
    const response = await gm
      .put('/settings/otp/channels/WHATSAPP', { ...whatsApp, phoneNumberId: 'secret text' })
      .expect(400);
    expect(response.body).toMatchObject({ code: 'invalid_input' });
    expect(JSON.stringify(response.body)).toContain('phoneNumberId');
    expect(JSON.stringify(response.body)).not.toContain('secret text');
    await gm.put('/settings/otp/channels/PIGEON', {}).expect(404);
  });
});

it('keeps the business details', async () => {
  const response = await gm
    .patch('/settings/business', { nameAr: 'اسم جديد', vatRegistered: true, vatRate: 14 })
    .expect(200);
  expect(response.body).toMatchObject({ nameAr: 'اسم جديد', vatRegistered: true, vatRate: 14 });
  await gm.patch('/settings/business', { vatRate: 140 }).expect(400);
});

it('answers the health check', async () => {
  await t.client().get('/health').expect(200, { status: 'ok' });
});

describe('preparing a buyer', () => {
  it('changes nothing the second time', async () => {
    const again = await provision(t.prisma, brand, { name: 'Other', email: 'other@example.com' });
    expect(again).toBeNull();
    expect(await t.prisma.staff.count()).toBe(1);
    const { nameAr } = await t.prisma.businessSettings.findUniqueOrThrow({ where: { id: 1 } });
    expect(nameAr).toBe('اسم جديد');
  });

  it('refuses a database that belongs to another buyer', async () => {
    await expect(
      provision(t.prisma, { ...brand, id: 'madar' }, { name: 'Other', email: 'o@example.com' }),
    ).rejects.toThrow('belongs to "nova"');
  });
});
