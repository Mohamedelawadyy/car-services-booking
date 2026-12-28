import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().default(3000),
  DATABASE_URL: z.string().min(1),
  /** Signs access tokens. Different for every buyer. */
  JWT_SECRET: z.string().min(32),
  /** 32 random bytes in base64. Encrypts connection details, hashes codes. */
  ENCRYPTION_KEY: z
    .string()
    .refine((v) => Buffer.from(v, 'base64').length === 32, 'must be 32 bytes in base64'),
  /** Origins of the dashboard, separated by commas. */
  CORS_ORIGINS: z
    .string()
    .default('')
    .transform((v) => v.split(',').map((o) => o.trim()).filter(Boolean)),
  /**
   * How many proxies stand in front of the server. Set it exactly: too high
   * lets a client fake its address and dodge the limits on codes.
   */
  TRUSTED_PROXIES: z.coerce.number().int().min(0).default(0),
  /** Photos are kept here. Back it up together with the database. */
  FILES_DIR: z.string().min(1).default('./files'),
  WHATSAPP_API_URL: z.url().default('https://graph.facebook.com/v25.0'),
  FIREBASE_CERTS_URL: z
    .url()
    .default(
      'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com',
    ),
});

export type Env = z.output<typeof envSchema>;
export const ENV = Symbol('ENV');

export function readEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    // Names and reasons only: never print the values.
    const problems = result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`);
    throw new Error(`Invalid environment:\n${problems.join('\n')}`);
  }
  return result.data;
}
