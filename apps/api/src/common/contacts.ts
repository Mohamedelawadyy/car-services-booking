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

/** Numbers are compared without spaces and dashes, which people type differently. */
const compact = (value: string): string => latinDigits(value).replace(/[\s-]/g, '').toUpperCase();

/**
 * A full 17-character chassis number never contains I, O or Q, so those are
 * misread digits. Older cars may have a shorter number.
 */
export function normalizeChassis(value: string): string | null {
  let chassis = compact(value);
  if (chassis.length === 17) chassis = chassis.replace(/[OQ]/g, '0').replaceAll('I', '1');
  return /^[A-Z0-9]{6,17}$/.test(chassis) ? chassis : null;
}

export function normalizeEngine(value: string): string | null {
  const engine = compact(value);
  return /^[A-Z0-9]{4,25}$/.test(engine) ? engine : null;
}

/** Plates keep their spaces, because Arabic letters join without them. */
export const normalizePlate = (value: string): string =>
  latinDigits(value).trim().replace(/\s+/g, ' ').toUpperCase();

export const chassisSchema = normalized(normalizeChassis, 'invalid_chassis');
export const engineSchema = normalized(normalizeEngine, 'invalid_engine');
export const plateSchema = z.string().transform(normalizePlate).pipe(z.string().min(2).max(20));
