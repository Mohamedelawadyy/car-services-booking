import { Inject, Injectable } from '@nestjs/common';
import { jwtVerify, SignJWT } from 'jose';
import { z } from 'zod';
import { unauthorized } from '../common/errors.js';
import { hashToken, newToken } from '../common/secrets.js';
import { ENV, type Env } from '../config/env.js';
import type { Session } from '../generated/prisma/client.js';
import type { Db } from '../prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

export type Audience = 'customer' | 'staff';

export interface Tokens {
  accessToken: string;
  refreshToken: string;
  /** Seconds until the access token ends. */
  expiresIn: number;
}

export const refreshSchema = z.strictObject({ refreshToken: z.string().max(200) });

const ACCESS_SECONDS = 15 * 60;
const LIFETIME_DAYS: Record<Audience, number> = { customer: 90, staff: 7 };
/** A phone may lose the answer to a refresh and send the old token again. */
const REUSE_GRACE_MS = 30_000;
const DAY_MS = 86_400_000;

const personOf = (audience: Audience, id: string) =>
  audience === 'customer' ? { customerId: id } : { staffId: id };

@Injectable()
export class SessionService {
  private readonly key: Uint8Array;

  constructor(
    @Inject(ENV) env: Env,
    private readonly prisma: PrismaService,
  ) {
    this.key = new TextEncoder().encode(env.JWT_SECRET);
  }

  async start(
    db: Db,
    audience: Audience,
    personId: string,
    userAgent?: string,
  ): Promise<Tokens> {
    const refreshToken = newToken();
    const session = await db.session.create({
      data: {
        ...personOf(audience, personId),
        tokenHash: hashToken(refreshToken),
        expiresAt: new Date(Date.now() + LIFETIME_DAYS[audience] * DAY_MS),
        userAgent: userAgent?.slice(0, 300),
      },
    });
    return this.tokens(audience, personId, session.id, refreshToken);
  }

  /** Every refresh replaces the token. Using a replaced one ends the session. */
  async refresh(audience: Audience, refreshToken: string): Promise<Tokens> {
    const hash = hashToken(refreshToken);
    const session = await this.prisma.session.findFirst({
      where: { OR: [{ tokenHash: hash }, { previousHash: hash }] },
      include: { staff: true, customer: true },
    });
    const personId = audience === 'customer' ? session?.customerId : session?.staffId;
    if (!session || !personId || !isLive(session)) throw unauthorized('session_ended');
    if (session.staff?.active === false || session.customer?.deletedAt) {
      throw unauthorized('session_ended');
    }

    const replaced = session.tokenHash !== hash;
    const age = Date.now() - (session.rotatedAt?.getTime() ?? 0);
    if (replaced && age > REUSE_GRACE_MS) {
      await this.end(session.id);
      throw unauthorized('session_ended');
    }

    const next = newToken();
    const { count } = await this.prisma.session.updateMany({
      // Matching the current hash lets only one of two parallel calls win.
      where: { id: session.id, tokenHash: session.tokenHash, revokedAt: null },
      data: {
        tokenHash: hashToken(next),
        previousHash: hash,
        // Within the grace time the clock keeps running from the first use.
        rotatedAt: replaced ? session.rotatedAt : new Date(),
        expiresAt: new Date(Date.now() + LIFETIME_DAYS[audience] * DAY_MS),
      },
    });
    if (count === 0) throw unauthorized('retry_refresh', 'Another refresh just finished');
    return this.tokens(audience, personId, session.id, next);
  }

  /** The person and session that an access token names. Says nothing about whether they are still allowed. */
  async readAccessToken(
    audience: Audience,
    token: string,
  ): Promise<{ personId: string; sessionId: string }> {
    try {
      const { payload } = await jwtVerify(token, this.key, {
        algorithms: ['HS256'],
        audience,
        requiredClaims: ['sub', 'sid', 'exp'],
      });
      return { personId: payload.sub as string, sessionId: payload['sid'] as string };
    } catch {
      throw unauthorized('token_expired', 'The access token is not valid');
    }
  }

  async end(sessionId: string): Promise<void> {
    await this.prisma.session.updateMany({
      where: { id: sessionId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async endAll(db: Db, audience: Audience, personId: string, exceptId?: string): Promise<void> {
    await db.session.updateMany({
      where: {
        ...personOf(audience, personId),
        revokedAt: null,
        ...(exceptId ? { id: { not: exceptId } } : {}),
      },
      data: { revokedAt: new Date() },
    });
  }

  private async tokens(
    audience: Audience,
    personId: string,
    sessionId: string,
    refreshToken: string,
  ): Promise<Tokens> {
    const accessToken = await new SignJWT({ sid: sessionId })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(personId)
      .setAudience(audience)
      .setIssuedAt()
      .setExpirationTime(`${ACCESS_SECONDS}s`)
      .sign(this.key);
    return { accessToken, refreshToken, expiresIn: ACCESS_SECONDS };
  }
}

export const isLive = (session: Pick<Session, 'revokedAt' | 'expiresAt'>): boolean =>
  session.revokedAt === null && session.expiresAt.getTime() > Date.now();
