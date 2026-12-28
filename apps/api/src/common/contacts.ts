import { z } from 'zod';

/** Arabic and Persian digits, as an Arabic keyboard types them. */
export const latinDigits = (value: string): string =>
  value
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));

/** Egyptian mobile numbers only, stored as +201XXXXXXXXX. */
export function normalizePhone(value: string): string | null {
  const digits = latinDigits(value).replace(/[\s()+-]/g, '');
  const match = /^(?:0020|20|0)?(1[0125]\d{8})$/.exec(digits);
  return match ? `+20${match[1]}` : null;
}

export function normalizeEmail(value: string): string | null {
  const result = z.email().max(254).safeParse(value.trim().toLowerCase());
  return result.success ? result.data : null;
}

const normalized = (normalize: (v: string) => string | null, message: string) =>
  z.string().max(300).transform((value, ctx) => {
    const result = normalize(value);
    if (result === null) {
      ctx.addIssue({ code: 'custom', message });
      return z.NEVER;
    }
    return result;
  });

export const phoneSchema = normalized(normalizePhone, 'invalid_phone');
export const emailSchema = normalized(normalizeEmail, 'invalid_email');
export const nameSchema = z.string().trim().min(2).max(100);
