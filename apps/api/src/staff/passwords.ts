import { randomInt } from 'node:crypto';
import { hash, verify } from '@node-rs/argon2';
import { z } from 'zod';

export const passwordSchema = z.string().min(10).max(200);

/** Argon2id with the library's defaults, which follow the OWASP advice. */
export const hashPassword = (password: string): Promise<string> => hash(password);

const nobody = hash('nobody has this password');

/** Takes as long for an unknown email, so timing does not reveal accounts. */
export async function passwordMatches(stored: string | null, password: string): Promise<boolean> {
  const matches = await verify(stored ?? (await nobody), password);
  return stored !== null && matches;
}

/** Easy to read out: no letters or digits that look alike. */
export function temporaryPassword(): string {
  const alphabet = 'abcdefghjkmnpqrstuvwxyz23456789';
  const group = () =>
    Array.from({ length: 4 }, () => alphabet[randomInt(alphabet.length)]).join('');
  return `${group()}-${group()}-${group()}`;
}
