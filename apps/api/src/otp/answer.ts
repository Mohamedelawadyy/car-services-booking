import { z } from 'zod';
import { latinDigits } from '../common/contacts.js';
import { CODE_LENGTH } from './otp.service.js';

/** Our code, or the ID token that Firebase gives the app. */
export const answerSchema = z.object({
  requestId: z.uuid(),
  code: z
    .string()
    .max(20)
    .transform((v) => latinDigits(v).trim())
    .pipe(z.string().length(CODE_LENGTH))
    .optional(),
  idToken: z.string().max(5000).optional(),
});
