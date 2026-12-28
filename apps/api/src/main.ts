import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { configureApp } from './app.js';
import { AppModule } from './app.module.js';
import { readEnv } from './config/env.js';

const env = readEnv();
const app = await NestFactory.create<NestExpressApplication>(AppModule.with(env));
configureApp(app, env);
await app.listen(env.PORT);
