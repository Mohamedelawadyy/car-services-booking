import { randomInt } from 'node:crypto';
import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { ApiError, badRequest, tooMany } from '../common/errors.js';
import { Secrets } from '../common/secrets.js';
import { v7 as uuid } from '../common/uuid.js';
import type { OtpMethod, OtpPurpose, OtpRequest } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { type ChannelConfig, ChannelSender, FirebaseVerifier } from './channels.js';

export const CODE_LENGTH = 6;
const CODE_MINUTES = 5;
const MAX_ATTEMPTS = 5;
const RESEND_SECONDS = 60;
/** Limits for one phone or email, and for one address on the network. */
const MAX_PER_TARGET_HOUR = 5;
const MAX_PER_IP_HOUR = 30;
/** Phones' clocks and Google's may differ a little from ours. */
const CLOCK_SKEW_MS = 30_000;
const HOUR_MS = 3_600_000;

export interface SendInput {
  method: OtpMethod;
  config: ChannelConfig;
  purpose: OtpPurpose;
  target: string;
  ip: string | undefined;
  customerId?: string;
}

export interface SentCode {
  requestId: string;
  method: OtpMethod;
  expiresInSeconds: number;
  resendInSeconds: number;
}

/** What the person brings back: our code, or Firebase's token. */
export interface Answer {
  requestId: string;
  code?: string;
  idToken?: string;
}

const wrongCode = () => badRequest('wrong_code', 'The code is wrong or has expired');

@Injectable()
export class OtpService {
  private readonly logger = new Logger(OtpService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly secrets: Secrets,
    private readonly sender: ChannelSender,
    private readonly firebase: FirebaseVerifier,
  ) {}

  async send(input: SendInput): Promise<SentCode> {
    const { method, config, target } = input;
    const id = uuid();
    const code =
      method === 'FIREBASE_SMS'
        ? null
        : String(randomInt(10 ** CODE_LENGTH)).padStart(CODE_LENGTH, '0');
    await this.reserve(id, code, input);

    if (code !== null) {
      const { nameAr } = await this.prisma.businessSettings.findUniqueOrThrow({
        where: { id: 1 },
      });
      const message = { target, code, minutes: CODE_MINUTES, centerName: nameAr };
      try {
        if (method === 'WHATSAPP') {
          await this.sender.sendWhatsApp(config as ChannelConfig<'WHATSAPP'>, message);
        } else {
          await this.sender.sendEmail(config as ChannelConfig<'EMAIL'>, message);
        }
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        this.logger.error(`Could not send a code by ${method}: ${reason}`);
        await this.prisma.otpRequest.update({ where: { id }, data: { consumedAt: new Date() } });
        throw new ApiError(
          HttpStatus.BAD_GATEWAY,
          'code_not_sent',
          'The code could not be sent',
          // The manager who is testing needs the reason. Customers do not.
          input.purpose === 'CHANNEL_TEST' ? { reason: reason.slice(0, 500) } : {},
        );
      }
    }
    return {
      requestId: id,
      method,
      expiresInSeconds: CODE_MINUTES * 60,
      resendInSeconds: RESEND_SECONDS,
    };
  }

  /**
   * Checks an answer and uses the request up. `configFor` gives the Firebase
   * project to check against.
   */
  async confirm(
    answer: Answer,
    purpose: OtpPurpose,
    configFor: (method: OtpMethod) => Promise<ChannelConfig | null>,
  ): Promise<OtpRequest> {
    // Counting first means that parallel guesses cannot get extra attempts.
    const { count } = await this.prisma.otpRequest.updateMany({
      where: {
        id: answer.requestId,
        purpose,
        consumedAt: null,
        expiresAt: { gt: new Date() },
        attempts: { lt: MAX_ATTEMPTS },
      },
      data: { attempts: { increment: 1 } },
    });
    if (count === 0) throw wrongCode();
    const request = await this.prisma.otpRequest.findUniqueOrThrow({
      where: { id: answer.requestId },
    });

    const correct =
      request.method === 'FIREBASE_SMS'
        ? await this.firebaseConfirms(request, answer.idToken, await configFor(request.method))
        : request.codeHash !== null &&
          answer.code !== undefined &&
          this.secrets.codeMatches(request.id, answer.code, request.codeHash);
    if (!correct) throw wrongCode();

    const used = await this.prisma.otpRequest.updateMany({
      where: { id: request.id, consumedAt: null },
      data: { consumedAt: new Date() },
    });
    if (used.count === 0) throw wrongCode();
    return request;
  }

  private async firebaseConfirms(
    request: OtpRequest,
    idToken: string | undefined,
    config: ChannelConfig | null,
  ): Promise<boolean> {
    if (!idToken || !config) return false;
    const proof = await this.firebase.verify(config as ChannelConfig<'FIREBASE_SMS'>, idToken);
    return (
      proof !== null &&
      proof.phone === request.target &&
      // An older token would let a stolen one be used again.
      proof.signedInAt.getTime() >= request.createdAt.getTime() - CLOCK_SKEW_MS
    );
  }

  /** Applies the limits and saves the request, one at a time per target. */
  private async reserve(id: string, code: string | null, input: SendInput): Promise<void> {
    const { method, purpose, target, ip, customerId } = input;
    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`otp:${target}`}, 0))::text`;
      const since = new Date(Date.now() - HOUR_MS);
      const recent = await tx.otpRequest.findMany({
        where: { target, createdAt: { gt: since } },
        orderBy: { createdAt: 'desc' },
      });
      const last = recent.find((r) => r.method === method);
      const waited = last ? (Date.now() - last.createdAt.getTime()) / 1000 : Infinity;
      if (waited < RESEND_SECONDS) {
        throw tooMany('wait_to_resend', 'Wait before another code', Math.ceil(RESEND_SECONDS - waited));
      }
      const fromIp = ip ? await tx.otpRequest.count({ where: { ip, createdAt: { gt: since } } }) : 0;
      if (recent.length >= MAX_PER_TARGET_HOUR || fromIp >= MAX_PER_IP_HOUR) {
        throw tooMany('too_many_codes', 'Too many codes, try later', HOUR_MS / 1000);
      }
      // A new code cancels the ones before it.
      await tx.otpRequest.updateMany({
        where: { target, purpose, consumedAt: null },
        data: { consumedAt: new Date() },
      });
      await tx.otpRequest.create({
        data: {
          id,
          method,
          purpose,
          target,
          ip,
          customerId,
          codeHash: code === null ? null : this.secrets.hashCode(id, code),
          expiresAt: new Date(Date.now() + CODE_MINUTES * 60_000),
        },
      });
    });
  }
}
