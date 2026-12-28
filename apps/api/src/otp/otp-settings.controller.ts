import { Body, Controller, Get, HttpCode, Ip, Param, Patch, Post, Put } from '@nestjs/common';
import { z } from 'zod';
import { CurrentStaff, type StaffActor, StaffOnly } from '../access/auth.js';
import { badRequest, notFound } from '../common/errors.js';
import { OtpMethod } from '../generated/prisma/client.js';
import { channelConfigs } from './channels.js';
import { answerSchema } from './answer.js';
import { OtpSettingsService } from './otp-settings.service.js';

const methodSchema = z.enum(OtpMethod);
const testSchema = z.strictObject({ target: z.string().max(300) });
const chooseSchema = z.strictObject({
  primary: methodSchema,
  fallback: methodSchema.nullable(),
});

/** How customers get their confirmation code. Only for `settings.manage`. */
@Controller('settings/otp')
@StaffOnly('settings.manage')
export class OtpSettingsController {
  constructor(private readonly settings: OtpSettingsService) {}

  @Get()
  read() {
    return this.settings.read();
  }

  @Patch()
  choose(
    @CurrentStaff() actor: StaffActor,
    @Body({ schema: chooseSchema }) body: z.output<typeof chooseSchema>,
  ) {
    return this.settings.choose(actor, body.primary, body.fallback);
  }

  @Put('channels/:method')
  save(
    @CurrentStaff() actor: StaffActor,
    @Param('method') method: string,
    @Body() body: unknown,
  ) {
    const known = readMethod(method);
    const config = channelConfigs[known].safeParse(body);
    if (!config.success) {
      const field = config.error.issues[0]?.path.join('.');
      throw badRequest('invalid_input', `Check the connection details: ${field}`);
    }
    return this.settings.saveChannel(actor, known, config.data);
  }

  @Post('channels/:method/test')
  @HttpCode(200)
  test(
    @Param('method') method: string,
    @Body({ schema: testSchema }) body: z.output<typeof testSchema>,
    @Ip() ip: string,
  ) {
    return this.settings.sendTest(readMethod(method), body.target, ip);
  }

  @Post('channels/:method/test/confirm')
  @HttpCode(200)
  confirm(
    @CurrentStaff() actor: StaffActor,
    @Param('method') method: string,
    @Body({ schema: answerSchema }) body: z.output<typeof answerSchema>,
  ) {
    return this.settings.confirmTest(actor, readMethod(method), body);
  }
}

function readMethod(value: string): OtpMethod {
  const method = methodSchema.safeParse(value);
  if (!method.success) throw notFound('Method');
  return method.data;
}
