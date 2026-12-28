import { Inject, Injectable } from '@nestjs/common';
import { decodeProtectedHeader, importX509, jwtVerify } from 'jose';
import { createTransport } from 'nodemailer';
import { z } from 'zod';
import { emailSchema } from '../common/contacts.js';
import { ENV, type Env } from '../config/env.js';
import type { OtpMethod } from '../generated/prisma/client.js';

const text = z.string().trim().min(1).max(1000);

/** Connection details for each method, as the dashboard sends them. */
export const channelConfigs = {
  WHATSAPP: z.strictObject({
    phoneNumberId: z.string().trim().regex(/^\d+$/),
    accessToken: text,
    /** An approved template of the authentication category, with a copy button. */
    templateName: z.string().trim().regex(/^[a-z0-9_]+$/),
    templateLanguage: z.string().trim().regex(/^[a-z]{2}(_[A-Z]{2})?$/).default('ar'),
  }),
  EMAIL: z.strictObject({
    host: text,
    port: z.number().int().min(1).max(65535),
    /** true = TLS from the start (465). false = STARTTLS (587). */
    secure: z.boolean(),
    username: z.string().trim().max(300).default(''),
    password: z.string().max(1000).default(''),
    from: emailSchema,
  }),
  FIREBASE_SMS: z.strictObject({
    projectId: z.string().trim().regex(/^[a-z0-9-]+$/),
  }),
} satisfies Record<OtpMethod, z.ZodType>;

export type ChannelConfig<M extends OtpMethod = OtpMethod> = z.output<(typeof channelConfigs)[M]>;

/** Fields that never leave the server once saved. */
const SECRET_FIELDS = ['accessToken', 'password'];

export const publicConfig = (config: object): Record<string, unknown> =>
  Object.fromEntries(Object.entries(config).filter(([key]) => !SECRET_FIELDS.includes(key)));

export const contactOf = (method: OtpMethod): 'phone' | 'email' =>
  method === 'EMAIL' ? 'email' : 'phone';

export interface CodeMessage {
  target: string;
  code: string;
  minutes: number;
  centerName: string;
}

const TIMEOUT_MS = 10_000;

@Injectable()
export class ChannelSender {
  constructor(@Inject(ENV) private readonly env: Env) {}

  async sendWhatsApp(config: ChannelConfig<'WHATSAPP'>, message: CodeMessage): Promise<void> {
    const parameters = [{ type: 'text', text: message.code }];
    const response = await fetch(
      `${this.env.WHATSAPP_API_URL}/${config.phoneNumberId}/messages`,
      {
        method: 'POST',
        signal: AbortSignal.timeout(TIMEOUT_MS),
        headers: {
          authorization: `Bearer ${config.accessToken}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to: message.target.replace('+', ''),
          type: 'template',
          template: {
            name: config.templateName,
            language: { code: config.templateLanguage },
            components: [
              { type: 'body', parameters },
              { type: 'button', sub_type: 'url', index: '0', parameters },
            ],
          },
        }),
      },
    );
    if (!response.ok) {
      const body = (await response.json().catch(() => null)) as {
        error?: { message?: string; code?: number };
      } | null;
      throw new Error(
        `WhatsApp answered ${response.status}: ${body?.error?.message ?? 'no details'}`,
      );
    }
  }

  async sendEmail(config: ChannelConfig<'EMAIL'>, message: CodeMessage): Promise<void> {
    const transport = createTransport({
      host: config.host,
      port: config.port,
      secure: config.secure,
      // Without TLS from the start, refuse to send the password in the clear.
      requireTLS: !config.secure && config.username !== '',
      auth: config.username ? { user: config.username, pass: config.password } : undefined,
      connectionTimeout: TIMEOUT_MS,
      greetingTimeout: TIMEOUT_MS,
      socketTimeout: TIMEOUT_MS,
    });
    try {
      await transport.sendMail({
        from: { name: message.centerName, address: config.from },
        to: message.target,
        subject: `${message.code} كود الدخول | ${message.centerName}`,
        text: [
          `كود الدخول بتاعك: ${message.code}`,
          `الكود شغال ${message.minutes} دقايق. ما تديهوش لحد.`,
          '',
          `Your sign-in code: ${message.code}`,
          `It works for ${message.minutes} minutes. Do not share it.`,
        ].join('\n'),
      });
    } finally {
      transport.close();
    }
  }
}

export interface FirebaseProof {
  phone: string;
  signedInAt: Date;
}

/**
 * Google sends and checks Firebase codes. The app then hands over an ID token,
 * which is verified here as described in
 * https://firebase.google.com/docs/auth/admin/verify-id-tokens
 */
@Injectable()
export class FirebaseVerifier {
  private certs: { byKid: Record<string, string>; until: number } | null = null;

  constructor(@Inject(ENV) private readonly env: Env) {}

  async verify(config: ChannelConfig<'FIREBASE_SMS'>, idToken: string): Promise<FirebaseProof | null> {
    let kid: string | undefined;
    try {
      kid = decodeProtectedHeader(idToken).kid;
    } catch {
      return null;
    }
    // Outside the next try: failing to reach Google is not a wrong code.
    const cert = kid ? (await this.certificates())[kid] : undefined;
    if (!cert) return null;
    try {
      const { payload } = await jwtVerify(idToken, await importX509(cert, 'RS256'), {
        algorithms: ['RS256'],
        audience: config.projectId,
        issuer: `https://securetoken.google.com/${config.projectId}`,
        requiredClaims: ['sub', 'exp', 'iat', 'auth_time', 'phone_number'],
      });
      const provider = (payload['firebase'] as { sign_in_provider?: string } | undefined)
        ?.sign_in_provider;
      if (!payload.sub || provider !== 'phone') return null;
      return {
        phone: String(payload['phone_number']),
        signedInAt: new Date(Number(payload['auth_time']) * 1000),
      };
    } catch {
      return null;
    }
  }

  private async certificates(): Promise<Record<string, string>> {
    if (this.certs && this.certs.until > Date.now()) return this.certs.byKid;
    const response = await fetch(this.env.FIREBASE_CERTS_URL, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`Google keys answered ${response.status}`);
    const byKid = (await response.json()) as Record<string, string>;
    const maxAge = /max-age=(\d+)/.exec(response.headers.get('cache-control') ?? '')?.[1];
    this.certs = { byKid, until: Date.now() + Number(maxAge ?? 0) * 1000 };
    return byKid;
  }
}
