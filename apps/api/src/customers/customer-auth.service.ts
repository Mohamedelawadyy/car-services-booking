import { Inject, Injectable } from '@nestjs/common';
import { jwtVerify, SignJWT } from 'jose';
import type { CustomerActor } from '../access/auth.js';
import { badRequest, conflict } from '../common/errors.js';
import { ENV, type Env } from '../config/env.js';
import type { Customer, Language, OtpMethod } from '../generated/prisma/client.js';
import { ChannelStore } from '../otp/channel-store.js';
import { contactOf } from '../otp/channels.js';
import { type Answer, OtpService, type SentCode } from '../otp/otp.service.js';
import { readTarget } from '../otp/otp-settings.service.js';
import { isUniqueViolation } from '../prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { SessionService, type Tokens } from '../sessions/session.service.js';

/** A contact that someone just proved is theirs. */
interface Proof {
  kind: 'phone' | 'email';
  value: string;
}

export type SignInResult =
  | { status: 'signed_in'; tokens: Tokens; customer: CustomerView }
  /** Nobody uses this contact. The app asks for the name and the other one. */
  | { status: 'registration_required'; proofToken: string }
  /**
   * An account lists this contact but never confirmed it, which happens when
   * the center changes the method. The owner confirms the account's other
   * contact once, by one of `methods`, and sends the proof along with it.
   */
  | { status: 'confirm_other_contact'; proofToken: string; methods: OtpMethod[] };

export interface RegisterInput {
  proofToken: string;
  name: string;
  phone: string;
  email: string;
  language: Language;
}

const PROOF_AUDIENCE = 'contact-proof';

@Injectable()
export class CustomerAuthService {
  private readonly key: Uint8Array;

  constructor(
    @Inject(ENV) env: Env,
    private readonly prisma: PrismaService,
    private readonly store: ChannelStore,
    private readonly otp: OtpService,
    private readonly sessions: SessionService,
  ) {
    this.key = new TextEncoder().encode(env.JWT_SECRET);
  }

  async requestCode(input: {
    target: string;
    method?: OtpMethod;
    proofToken?: string;
    ip: string | undefined;
  }): Promise<SentCode> {
    const settings = await this.prisma.otpSettings.findUnique({ where: { id: 1 } });
    const method = input.method ?? settings?.primary;
    if (!method) throw badRequest('sign_in_not_ready', 'No sign-in method is set up yet');

    const offered = method === settings?.primary || method === settings?.fallback;
    // Someone part way through signing in may still use an older method.
    if (!offered && !input.proofToken) throw methodUnavailable();
    if (input.proofToken) await this.readProof(input.proofToken);

    const config = await this.store.active(method);
    if (!config) throw methodUnavailable();
    // The answer is the same whether or not the contact has an account.
    return this.otp.send({
      method,
      config,
      purpose: 'SIGN_IN',
      target: readTarget(method, input.target),
      ip: input.ip,
    });
  }

  async verifyCode(
    answer: Answer & { proofToken?: string },
    userAgent?: string,
  ): Promise<SignInResult> {
    const earlier = answer.proofToken ? await this.readProof(answer.proofToken) : null;
    const request = await this.otp.confirm(answer, 'SIGN_IN', (m) => this.store.active(m));
    const proof: Proof = { kind: contactOf(request.method), value: request.target };

    const customer = (await this.findVerified(proof)) ?? (await this.claimUnowned(proof));
    if (customer) {
      const linked = earlier ? await this.confirmListed(customer, earlier) : customer;
      return this.signIn(linked, userAgent);
    }

    const proofToken = await this.signProof(proof);
    const methods = await this.methodsForOther(proof);
    return methods.length > 0
      ? { status: 'confirm_other_contact', proofToken, methods }
      : { status: 'registration_required', proofToken };
  }

  async register(input: RegisterInput, userAgent?: string): Promise<SignInResult> {
    const proof = await this.readProof(input.proofToken);
    if (input[proof.kind] !== proof.value) {
      throw badRequest('contact_not_proved', `Register with the ${proof.kind} that was confirmed`);
    }
    try {
      const customer = await this.prisma.customer.create({
        data: {
          name: input.name,
          phone: input.phone,
          email: input.email,
          language: input.language,
          [`${proof.kind}VerifiedAt`]: new Date(),
        },
      });
      return await this.signIn(customer, userAgent);
    } catch (error) {
      if (isUniqueViolation(error)) throw contactInUse();
      throw error;
    }
  }

  /** A signed-in customer confirms a contact, new or already listed. */
  async requestContactCode(
    { customer }: CustomerActor,
    method: OtpMethod,
    target: string,
    ip: string | undefined,
  ): Promise<SentCode> {
    const config = await this.store.active(method);
    if (!config) throw methodUnavailable();
    return this.otp.send({
      method,
      config,
      purpose: 'VERIFY_CONTACT',
      target: readTarget(method, target),
      ip,
      customerId: customer.id,
    });
  }

  async confirmContact({ customer }: CustomerActor, answer: Answer): Promise<CustomerView> {
    const pending = await this.prisma.otpRequest.findUnique({ where: { id: answer.requestId } });
    if (pending?.customerId !== customer.id) {
      throw badRequest('wrong_code', 'The code is wrong or has expired');
    }
    const request = await this.otp.confirm(answer, 'VERIFY_CONTACT', (m) => this.store.active(m));
    return viewCustomer(
      await this.saveVerified(customer.id, {
        kind: contactOf(request.method),
        value: request.target,
      }),
    );
  }

  private findVerified({ kind, value }: Proof): Promise<Customer | null> {
    return this.prisma.customer.findFirst({
      where: { [kind]: value, [`${kind}VerifiedAt`]: { not: null }, deletedAt: null },
    });
  }

  /**
   * The reception makes accounts for people who call. Nobody has confirmed
   * anything on those, so the first to prove the contact is the owner.
   */
  private async claimUnowned({ kind, value }: Proof): Promise<Customer | null> {
    const unowned = await this.prisma.customer.findFirst({
      where: { [kind]: value, phoneVerifiedAt: null, emailVerifiedAt: null, deletedAt: null },
      orderBy: { createdAt: 'desc' },
    });
    return unowned && this.saveVerified(unowned.id, { kind, value });
  }

  /** Confirms the earlier contact, but only if the account already lists it. */
  private async confirmListed(customer: Customer, earlier: Proof): Promise<Customer> {
    if (customer[earlier.kind] !== earlier.value || customer[`${earlier.kind}VerifiedAt`]) {
      return customer;
    }
    return this.saveVerified(customer.id, earlier);
  }

  private async saveVerified(customerId: string, { kind, value }: Proof): Promise<Customer> {
    try {
      return await this.prisma.customer.update({
        where: { id: customerId },
        data: { [kind]: value, [`${kind}VerifiedAt`]: new Date() },
      });
    } catch (error) {
      if (isUniqueViolation(error)) throw contactInUse();
      throw error;
    }
  }

  /** Working methods for the other contact of accounts that list this one. */
  private async methodsForOther({ kind, value }: Proof): Promise<OtpMethod[]> {
    const other = kind === 'phone' ? 'email' : 'phone';
    const listed = await this.prisma.customer.count({
      where: { [kind]: value, [`${other}VerifiedAt`]: { not: null }, deletedAt: null },
    });
    if (listed === 0) return [];
    return (await this.store.readyMethods()).filter((m) => contactOf(m) === other);
  }

  private async signIn(customer: Customer, userAgent?: string): Promise<SignInResult> {
    const tokens = await this.sessions.start(this.prisma, 'customer', customer.id, userAgent);
    return { status: 'signed_in', tokens, customer: viewCustomer(customer) };
  }

  private signProof(proof: Proof): Promise<string> {
    return new SignJWT({ kind: proof.kind, value: proof.value })
      .setProtectedHeader({ alg: 'HS256' })
      .setAudience(PROOF_AUDIENCE)
      .setExpirationTime('15m')
      .sign(this.key);
  }

  private async readProof(token: string): Promise<Proof> {
    try {
      const { payload } = await jwtVerify(token, this.key, {
        algorithms: ['HS256'],
        audience: PROOF_AUDIENCE,
        requiredClaims: ['exp'],
      });
      return { kind: payload['kind'] as Proof['kind'], value: payload['value'] as string };
    } catch {
      throw badRequest('proof_expired', 'Confirm the contact again');
    }
  }
}

const methodUnavailable = () => badRequest('method_unavailable', 'This method is not available');
const contactInUse = () => conflict('contact_in_use', 'Another account uses this contact');

export type CustomerView = ReturnType<typeof viewCustomer>;

export const viewCustomer = (customer: Customer) => ({
  id: customer.id,
  name: customer.name,
  phone: customer.phone,
  phoneVerified: customer.phoneVerifiedAt !== null,
  email: customer.email,
  emailVerified: customer.emailVerifiedAt !== null,
  language: customer.language,
  /** Agreed to get offers. */
  marketing: customer.marketingAt !== null,
});
