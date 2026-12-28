import { Injectable } from '@nestjs/common';
import { Secrets } from '../common/secrets.js';
import type { OtpChannel, OtpMethod } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { type ChannelConfig, channelConfigs } from './channels.js';

const context = (method: OtpMethod) => `otp-channel:${method}`;

/** Reads and writes the encrypted connection details. */
@Injectable()
export class ChannelStore {
  constructor(
    private readonly prisma: PrismaService,
    private readonly secrets: Secrets,
  ) {}

  encrypt<M extends OtpMethod>(method: M, config: ChannelConfig<M>): string {
    return this.secrets.encrypt(config, context(method));
  }

  decrypt<M extends OtpMethod>(method: M, value: string): ChannelConfig<M> {
    return channelConfigs[method].parse(
      this.secrets.decrypt(value, context(method)),
    ) as ChannelConfig<M>;
  }

  /** The details in use. null when the method was never proved to work. */
  async active<M extends OtpMethod>(method: M): Promise<ChannelConfig<M> | null> {
    const row = await this.prisma.otpChannel.findUnique({ where: { method } });
    return row?.config ? this.decrypt(method, row.config) : null;
  }

  /** What a test should try: the waiting details, or else the ones in use. */
  underTest<M extends OtpMethod>(row: OtpChannel & { method: M }): ChannelConfig<M> | null {
    const value = row.pending ?? row.config;
    return value ? this.decrypt(row.method, value) : null;
  }

  async readyMethods(): Promise<OtpMethod[]> {
    const rows = await this.prisma.otpChannel.findMany({
      where: { config: { not: null } },
      select: { method: true },
    });
    return rows.map((r) => r.method);
  }
}
