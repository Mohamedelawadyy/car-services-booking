import { Body, Controller, Headers, HttpCode, Ip, Post } from '@nestjs/common';
import { z } from 'zod';
import { CurrentCustomer, type CustomerActor, CustomerOnly } from '../access/auth.js';
import { emailSchema, nameSchema, phoneSchema } from '../common/contacts.js';
import { Language, OtpMethod } from '../generated/prisma/client.js';
import { answerSchema } from '../otp/answer.js';
import { refreshSchema, SessionService } from '../sessions/session.service.js';
import { CustomerAuthService } from './customer-auth.service.js';

const proofToken = z.string().max(2000);
const requestSchema = z.strictObject({
  target: z.string().max(300),
  method: z.enum(OtpMethod).optional(),
  proofToken: proofToken.optional(),
});
const verifySchema = answerSchema.extend({ proofToken: proofToken.optional() });
const registerSchema = z.strictObject({
  proofToken,
  name: nameSchema,
  phone: phoneSchema,
  email: emailSchema,
  language: z.enum(Language).default('AR'),
});

/** Customers sign in with a code. There are no passwords. */
@Controller('auth')
export class CustomerAuthController {
  constructor(
    private readonly auth: CustomerAuthService,
    private readonly sessions: SessionService,
  ) {}

  @Post('code')
  @HttpCode(200)
  requestCode(
    @Body({ schema: requestSchema }) body: z.output<typeof requestSchema>,
    @Ip() ip: string,
  ) {
    return this.auth.requestCode({ ...body, ip });
  }

  @Post('code/verify')
  @HttpCode(200)
  verify(
    @Body({ schema: verifySchema }) body: z.output<typeof verifySchema>,
    @Headers('user-agent') userAgent?: string,
  ) {
    return this.auth.verifyCode(body, userAgent);
  }

  @Post('register')
  register(
    @Body({ schema: registerSchema }) body: z.output<typeof registerSchema>,
    @Headers('user-agent') userAgent?: string,
  ) {
    return this.auth.register(body, userAgent);
  }

  @Post('refresh')
  @HttpCode(200)
  refresh(@Body({ schema: refreshSchema }) body: z.output<typeof refreshSchema>) {
    return this.sessions.refresh('customer', body.refreshToken);
  }

  @Post('logout')
  @HttpCode(204)
  @CustomerOnly()
  async logout(@CurrentCustomer() actor: CustomerActor) {
    await this.sessions.end(actor.sessionId);
  }
}
