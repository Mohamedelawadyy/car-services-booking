import type { NestExpressApplication } from '@nestjs/platform-express';
import type { Env } from './config/env.js';

/** Shared by the server and the tests, so both behave the same. */
export function configureApp(app: NestExpressApplication, env: Env): void {
  app.setGlobalPrefix('v1');
  app.set('trust proxy', env.TRUSTED_PROXIES);
  app.disable('x-powered-by');
  app.enableShutdownHooks();
  if (env.CORS_ORIGINS.length > 0) app.enableCors({ origin: env.CORS_ORIGINS });
}
