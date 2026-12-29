import { Body, Controller, Get, Headers, HttpCode, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { z } from 'zod';
import {
  AllowTemporaryPassword,
  CurrentStaff,
  type StaffActor,
  StaffOnly,
} from '../access/auth.js';
import { AuditService } from '../audit/audit.service.js';
import { emailSchema } from '../common/contacts.js';
import { badRequest, tooMany, unauthorized } from '../common/errors.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { refreshSchema, SessionService } from '../sessions/session.service.js';
import { activeFeatures } from '../settings/features.js';
import { hashPassword, passwordMatches, passwordSchema } from './passwords.js';
import { viewStaff } from './staff.service.js';

const MAX_FAILURES = 8;
const LOCK_MINUTES = 15;

const loginSchema = z.strictObject({ email: emailSchema, password: z.string().max(200) });
const changeSchema = z.strictObject({
  currentPassword: z.string().max(200),
  newPassword: passwordSchema,
});

@Controller('staff/auth')
export class StaffAuthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sessions: SessionService,
    private readonly audit: AuditService,
  ) {}

  @Post('login')
  @HttpCode(200)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  async login(
    @Body({ schema: loginSchema }) body: z.output<typeof loginSchema>,
    @Headers('user-agent') userAgent?: string,
  ) {
    const wrong = unauthorized('wrong_credentials', 'Wrong email or password');
    const staff = await this.prisma.staff.findUnique({ where: { email: body.email } });
    if (staff?.lockedUntil && staff.lockedUntil > new Date()) {
      const seconds = Math.ceil((staff.lockedUntil.getTime() - Date.now()) / 1000);
      throw tooMany('account_locked', 'Too many wrong passwords', seconds);
    }
    if (!(await passwordMatches(staff?.passwordHash ?? null, body.password)) || !staff) {
      if (staff) await this.recordFailure(staff.id);
      throw wrong;
    }
    if (!staff.active) throw wrong;

    await this.prisma.staff.update({
      where: { id: staff.id },
      data: { failedLogins: 0, lockedUntil: null, lastLoginAt: new Date() },
    });
    const tokens = await this.sessions.start(this.prisma, 'staff', staff.id, userAgent);
    return { tokens, mustChangePassword: staff.mustChangePassword };
  }

  @Post('refresh')
  @HttpCode(200)
  refresh(@Body({ schema: refreshSchema }) body: z.output<typeof refreshSchema>) {
    return this.sessions.refresh('staff', body.refreshToken);
  }

  @Post('logout')
  @HttpCode(204)
  @StaffOnly()
  @AllowTemporaryPassword()
  async logout(@CurrentStaff() actor: StaffActor) {
    await this.sessions.end(actor.sessionId);
  }

  @Get('me')
  @StaffOnly()
  @AllowTemporaryPassword()
  async me(@CurrentStaff() { staff, access }: StaffActor) {
    return { ...viewStaff(staff), access, features: await activeFeatures(this.prisma) };
  }

  @Post('password')
  @HttpCode(204)
  @StaffOnly()
  @AllowTemporaryPassword()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async changePassword(
    @CurrentStaff() { staff, sessionId }: StaffActor,
    @Body({ schema: changeSchema }) body: z.output<typeof changeSchema>,
  ) {
    if (!(await passwordMatches(staff.passwordHash, body.currentPassword))) {
      throw badRequest('wrong_password', 'The current password is wrong');
    }
    if (body.newPassword === body.currentPassword) {
      throw badRequest('same_password', 'Choose a different password');
    }
    const passwordHash = await hashPassword(body.newPassword);
    await this.prisma.$transaction(async (tx) => {
      await tx.staff.update({
        where: { id: staff.id },
        data: { passwordHash, mustChangePassword: false },
      });
      await this.sessions.endAll(tx, 'staff', staff.id, sessionId);
      await this.audit.log(tx, {
        staffId: staff.id,
        action: 'staff.password_changed',
        entity: 'staff',
        entityId: staff.id,
      });
    });
  }

  private async recordFailure(id: string): Promise<void> {
    const { failedLogins } = await this.prisma.staff.update({
      where: { id },
      data: { failedLogins: { increment: 1 } },
    });
    if (failedLogins >= MAX_FAILURES) {
      await this.prisma.staff.update({
        where: { id },
        data: { failedLogins: 0, lockedUntil: new Date(Date.now() + LOCK_MINUTES * 60_000) },
      });
    }
  }
}
