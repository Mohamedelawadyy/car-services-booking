import { randomBytes } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { Permission } from '../../src/access/permissions.js';
import { configureApp } from '../../src/app.js';
import { AppModule } from '../../src/app.module.js';
import { provision } from '../../src/cli/setup.js';
import { readEnv } from '../../src/config/env.js';
import { PrismaService } from '../../src/prisma/prisma.service.js';
import { hashPassword } from '../../src/staff/passwords.js';
import { createDatabase } from './database.js';
import { startProviders } from './providers.js';

export const PASSWORD = 'correct horse battery';
const passwordHash = hashPassword(PASSWORD);

export const brand = { id: 'nova', name: { ar: 'نوفا سيرفس', en: 'Nova Service' } };

type Method = 'get' | 'post' | 'put' | 'patch' | 'delete';

/** The whole server on its own database, with fake WhatsApp, Google and email. */
export async function startApp() {
  const [database, providers] = await Promise.all([createDatabase(), startProviders()]);
  const env = readEnv({
    NODE_ENV: 'test',
    DATABASE_URL: database.url,
    JWT_SECRET: randomBytes(32).toString('hex'),
    ENCRYPTION_KEY: randomBytes(32).toString('base64'),
    WHATSAPP_API_URL: providers.url,
    FIREBASE_CERTS_URL: `${providers.url}/certs`,
    TRUSTED_PROXIES: '1',
  });
  const module = await Test.createTestingModule({ imports: [AppModule.with(env)] }).compile();
  const app = module.createNestApplication<NestExpressApplication>({ logger: false });
  configureApp(app, env);
  await app.init();
  const prisma = app.get(PrismaService);
  await provision(prisma, brand, { name: 'General Manager', email: 'gm@example.com' });
  await prisma.staff.updateMany({
    data: { passwordHash: await passwordHash, mustChangePassword: false },
  });

  let visitors = 0;
  /** Every caller gets its own address, so limits do not leak between tests. */
  const client = (token?: string, ip = `10.0.${++visitors >> 8}.${visitors & 255}`) => {
    const send = (method: Method) => (path: string, body?: object) => {
      const call = request(app.getHttpServer())[method](`/v1${path}`).set('x-forwarded-for', ip);
      if (token) call.set('authorization', `Bearer ${token}`);
      return body ? call.send(body) : call;
    };
    return {
      get: send('get'),
      post: send('post'),
      put: send('put'),
      patch: send('patch'),
      delete: send('delete'),
    };
  };

  const signIn = async (email: string, password = PASSWORD) => {
    const response = await client().post('/staff/auth/login', { email, password }).expect(200);
    return client(response.body.tokens.accessToken);
  };

  return {
    app,
    prisma,
    providers,
    client,
    signIn,
    /** A staff member made straight in the database. */
    addStaff: async (email: string, roles: { roleId: string; branchId: string | null }[]) =>
      prisma.staff.create({
        data: {
          name: email.split('@')[0]!,
          email,
          passwordHash: await passwordHash,
          mustChangePassword: false,
          roles: { create: roles },
        },
      }),
    addRole: async (nameEn: string, permissions: Permission[]) =>
      prisma.role.create({
        data: {
          nameAr: nameEn,
          nameEn,
          permissions: { create: permissions.map((permission) => ({ permission })) },
        },
      }),
    addBranch: (nameEn: string) => prisma.branch.create({ data: { nameAr: nameEn, nameEn } }),
    stop: async () => {
      await app.close();
      await providers.stop();
      await database.drop();
    },
  };
}

export type TestApp = Awaited<ReturnType<typeof startApp>>;
export type Client = ReturnType<TestApp['client']>;
