import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { ENV, type Env } from '../config/env.js';

@Injectable()
export class Secrets {
  private readonly encryptionKey: Buffer;
  private readonly codeKey: Buffer;

  constructor(@Inject(ENV) env: Env) {
    this.encryptionKey = Buffer.from(env.ENCRYPTION_KEY, 'base64');
    this.codeKey = createHmac('sha256', this.encryptionKey).update('otp-codes').digest();
  }

  /** `context` ties the result to its place, so it cannot be moved elsewhere. */
  encrypt(value: unknown, context: string): string {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.encryptionKey, iv);
    cipher.setAAD(Buffer.from(context));
    const body = Buffer.concat([cipher.update(JSON.stringify(value), 'utf8'), cipher.final()]);
    return Buffer.concat([iv, cipher.getAuthTag(), body]).toString('base64');
  }

  decrypt(value: string, context: string): unknown {
    const data = Buffer.from(value, 'base64');
    const decipher = createDecipheriv('aes-256-gcm', this.encryptionKey, data.subarray(0, 12), {
      authTagLength: 16,
    });
    decipher.setAAD(Buffer.from(context));
    decipher.setAuthTag(data.subarray(12, 28));
    const body = Buffer.concat([decipher.update(data.subarray(28)), decipher.final()]);
    return JSON.parse(body.toString('utf8'));
  }

  /** Keyed, because a 6-digit code is easy to guess from a plain hash. */
  hashCode(requestId: string, code: string): string {
    return createHmac('sha256', this.codeKey).update(`${requestId}:${code}`).digest('hex');
  }

  codeMatches(requestId: string, code: string, hash: string): boolean {
    return timingSafeEqual(
      Buffer.from(this.hashCode(requestId, code), 'hex'),
      Buffer.from(hash, 'hex'),
    );
  }
}

export const newToken = (): string => randomBytes(32).toString('base64url');
export const hashToken = (token: string): string =>
  createHash('sha256').update(token).digest('hex');
