import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';

const HOUR_MS = 3_600_000;
const KEEP_CODES_MS = 48 * HOUR_MS;
const KEEP_SESSIONS_MS = 30 * 24 * HOUR_MS;

/** Removes old codes and ended sessions. Safe to run on several servers. */
@Injectable()
export class CleanupService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(CleanupService.name);
  private timer?: NodeJS.Timeout;

  constructor(private readonly prisma: PrismaService) {}

  onApplicationBootstrap() {
    this.timer = setInterval(() => {
      this.run().catch((error: unknown) => this.logger.error(error));
    }, HOUR_MS);
    this.timer.unref();
  }

  onModuleDestroy() {
    clearInterval(this.timer);
  }

  async run(now = Date.now()): Promise<void> {
    await this.prisma.otpRequest.deleteMany({
      where: { createdAt: { lt: new Date(now - KEEP_CODES_MS) } },
    });
    const old = { lt: new Date(now - KEEP_SESSIONS_MS) };
    await this.prisma.session.deleteMany({
      where: { OR: [{ expiresAt: old }, { revokedAt: old }] },
    });
  }
}
