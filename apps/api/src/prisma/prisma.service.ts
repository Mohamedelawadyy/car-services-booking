import { Inject, Injectable, type OnModuleDestroy } from '@nestjs/common';
import { ENV, type Env } from '../config/env.js';
import { PrismaClient } from '../generated/prisma/client.js';
import { createPrismaOptions } from './client.js';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleDestroy {
  constructor(@Inject(ENV) env: Env) {
    super(createPrismaOptions(env.DATABASE_URL));
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}
