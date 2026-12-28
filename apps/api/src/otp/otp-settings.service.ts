import { Injectable } from '@nestjs/common';
import type { StaffActor } from '../access/auth.js';
import { AuditService } from '../audit/audit.service.js';
import { normalizeEmail, normalizePhone } from '../common/contacts.js';
import { badRequest, conflict } from '../common/errors.js';
import { OtpMethod } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ChannelStore } from './channel-store.js';
import { type ChannelConfig, contactOf, publicConfig } from './channels.js';
import { type Answer, OtpService, type SentCode } from './otp.service.js';

/** The contact that a method sends to, cleaned up, or an error. */
export function readTarget(method: OtpMethod, value: string): string {
  const kind = contactOf(method);
  const target = kind === 'phone' ? normalizePhone(value) : normalizeEmail(value);
  if (!target) throw badRequest(`invalid_${kind}`, `Not a valid ${kind}`);
  return target;
}

@Injectable()
export class OtpSettingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly store: ChannelStore,
    private readonly otp: OtpService,
    private readonly audit: AuditService,
  ) {}

  async read() {
    const [settings, rows] = await Promise.all([
      this.prisma.otpSettings.findUnique({ where: { id: 1 } }),
      this.prisma.otpChannel.findMany(),
    ]);
    return {
      primary: settings?.primary ?? null,
      fallback: settings?.fallback ?? null,
      channels: Object.values(OtpMethod).map((method) => {
        const row = rows.find((r) => r.method === method);
        const show = (value: string | null | undefined) =>
          value ? publicConfig(this.store.decrypt(method, value)) : null;
        return {
          method,
          ready: Boolean(row?.config),
          verifiedAt: row?.verifiedAt ?? null,
          config: show(row?.config),
          pending: show(row?.pending),
        };
      }),
    };
  }

  /** Saved aside. Customers keep getting codes the old way until it is tested. */
  async saveChannel<M extends OtpMethod>(actor: StaffActor, method: M, config: ChannelConfig<M>) {
    const pending = this.store.encrypt(method, config);
    await this.prisma.$transaction(async (tx) => {
      await tx.otpChannel.upsert({
        where: { method },
        create: { method, pending },
        update: { pending },
      });
      await this.audit.log(tx, {
        staffId: actor.staff.id,
        action: 'otp_channel.saved',
        entity: 'otp_channel',
        entityId: method,
      });
    });
    return this.read();
  }

  async sendTest(method: OtpMethod, target: string, ip: string | undefined): Promise<SentCode> {
    const row = await this.prisma.otpChannel.findUnique({ where: { method } });
    const config = row && this.store.underTest(row);
    if (!config) throw badRequest('channel_not_configured', 'Save the connection details first');
    return this.otp.send({
      method,
      config,
      purpose: 'CHANNEL_TEST',
      target: readTarget(method, target),
      ip,
    });
  }

  /** A correct test code puts the waiting details to use. */
  async confirmTest(actor: StaffActor, method: OtpMethod, answer: Answer) {
    const row = await this.prisma.otpChannel.findUnique({ where: { method } });
    const request = await this.otp.confirm(answer, 'CHANNEL_TEST', async () =>
      row ? this.store.underTest(row) : null,
    );
    const changed = () => conflict('channel_changed', 'The details changed after this test');
    if (!row || request.method !== method || row.updatedAt > request.createdAt) throw changed();

    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.otpChannel.updateMany({
        where: { method, updatedAt: row.updatedAt },
        data: { config: row.pending ?? row.config, pending: null, verifiedAt: new Date() },
      });
      if (count === 0) throw changed();
      await this.audit.log(tx, {
        staffId: actor.staff.id,
        action: 'otp_channel.verified',
        entity: 'otp_channel',
        entityId: method,
      });
    });
    return this.read();
  }

  async choose(actor: StaffActor, primary: OtpMethod, fallback: OtpMethod | null) {
    if (primary === fallback) {
      throw badRequest('same_method', 'The fallback must differ from the primary method');
    }
    const ready = await this.store.readyMethods();
    if (!ready.includes(primary) || (fallback && !ready.includes(fallback))) {
      throw badRequest('method_not_tested', 'Test the method with a real code first');
    }
    await this.prisma.$transaction(async (tx) => {
      const before = await tx.otpSettings.findUnique({ where: { id: 1 } });
      await tx.otpSettings.upsert({
        where: { id: 1 },
        create: { primary, fallback },
        update: { primary, fallback },
      });
      await this.audit.log(tx, {
        staffId: actor.staff.id,
        action: 'otp_settings.changed',
        entity: 'otp_settings',
        details: {
          from: { primary: before?.primary ?? null, fallback: before?.fallback ?? null },
          to: { primary, fallback },
        },
      });
    });
    return this.read();
  }
}
