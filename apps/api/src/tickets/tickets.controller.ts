import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Post,
  Put,
  Query,
  UploadedFile,
} from '@nestjs/common';
import { z } from 'zod';
import {
  CurrentCustomer,
  CurrentStaff,
  type CustomerActor,
  CustomerOnly,
  type StaffActor,
  StaffOnly,
} from '../access/auth.js';
import { FilesService, PhotoUpload } from '../files/files.service.js';
import { TicketStatus } from '../generated/prisma/client.js';
import { TicketsService } from './tickets.service.js';

const id = { schema: z.uuid() };
const subject = z.string().trim().min(3).max(150);
const body = z.string().trim().min(1).max(4000);

const ownSchema = z.strictObject({ subject, body, bookingId: z.uuid().optional() });
const staffSchema = ownSchema.extend({ customerId: z.uuid(), branchId: z.uuid().optional() });
const messageSchema = z.strictObject({ body });
const replySchema = z.strictObject({ body, internal: z.boolean().default(false) });
const assignSchema = z.strictObject({ staffId: z.uuid() });
const moveSchema = z.strictObject({ branchId: z.uuid() });
const ratingSchema = z.strictObject({
  stars: z.number().int().min(1).max(5),
  comment: z.string().trim().max(1000).default(''),
});
const listQuery = {
  schema: z.object({
    status: z.enum(TicketStatus).optional(),
    mine: z
      .enum(['true', 'false'])
      .default('false')
      .transform((v) => v === 'true'),
  }),
};

@Controller('me')
@CustomerOnly()
export class MyTicketsController {
  constructor(
    private readonly tickets: TicketsService,
    private readonly files: FilesService,
  ) {}

  @Get('tickets')
  list(@CurrentCustomer() { customer }: CustomerActor) {
    return this.tickets.listOwn(customer.id);
  }

  @Get('tickets/:id')
  read(@CurrentCustomer() { customer }: CustomerActor, @Param('id', id) ticketId: string) {
    return this.tickets.readOwn(customer.id, ticketId);
  }

  @Post('tickets')
  async open(
    @CurrentCustomer() { customer }: CustomerActor,
    @Body({ schema: ownSchema }) input: z.output<typeof ownSchema>,
  ) {
    const ticketId = await this.tickets.open({ ...input, customerId: customer.id });
    return this.tickets.readOwn(customer.id, ticketId);
  }

  @Post('tickets/:id/messages')
  async write(
    @CurrentCustomer() { customer }: CustomerActor,
    @Param('id', id) ticketId: string,
    @Body({ schema: messageSchema }) input: z.output<typeof messageSchema>,
  ) {
    await this.tickets.writeOwn(customer.id, ticketId, input.body);
    return this.tickets.readOwn(customer.id, ticketId);
  }

  @Post('tickets/:id/photos')
  @PhotoUpload()
  async addPhoto(
    @CurrentCustomer() { customer }: CustomerActor,
    @Param('id', id) ticketId: string,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    await this.tickets.readOwn(customer.id, ticketId);
    await this.tickets.writeOwn(customer.id, ticketId, '', [await this.files.savePhoto(file)]);
    return this.tickets.readOwn(customer.id, ticketId);
  }

  @Get('tickets/:id/messages/:messageId/photos/:index')
  async photo(
    @CurrentCustomer() { customer }: CustomerActor,
    @Param('id', id) ticketId: string,
    @Param('messageId', id) messageId: string,
    @Param('index', ParseIntPipe) index: number,
  ) {
    const ticket = await this.tickets.rowFor({ id: ticketId, customerId: customer.id });
    const messages = ticket.messages.filter((m) => !m.internal);
    return this.files.read(this.tickets.photoKey({ messages }, messageId, index));
  }

  @Post('bookings/:id/rating')
  @HttpCode(204)
  rate(
    @CurrentCustomer() { customer }: CustomerActor,
    @Param('id', id) bookingId: string,
    @Body({ schema: ratingSchema }) input: z.output<typeof ratingSchema>,
  ) {
    return this.tickets.rate(customer.id, bookingId, input.stars, input.comment);
  }
}

@Controller('tickets')
export class TicketsController {
  constructor(
    private readonly tickets: TicketsService,
    private readonly files: FilesService,
  ) {}

  @Get()
  @StaffOnly('tickets.reply')
  list(@CurrentStaff() actor: StaffActor, @Query(listQuery) query: z.output<typeof listQuery.schema>) {
    return this.tickets.list(actor, query);
  }

  /** The reception may open one without being able to read the others. */
  @Post()
  @StaffOnly('tickets.open')
  async open(
    @CurrentStaff() actor: StaffActor,
    @Body({ schema: staffSchema }) input: z.output<typeof staffSchema>,
  ) {
    return { id: await this.tickets.open(input, actor) };
  }

  @Get(':id')
  @StaffOnly('tickets.reply')
  read(@CurrentStaff() actor: StaffActor, @Param('id', id) ticketId: string) {
    return this.tickets.read(actor, ticketId);
  }

  @Post(':id/messages')
  @StaffOnly('tickets.reply')
  async reply(
    @CurrentStaff() actor: StaffActor,
    @Param('id', id) ticketId: string,
    @Body({ schema: replySchema }) input: z.output<typeof replySchema>,
  ) {
    await this.tickets.reply(actor, ticketId, input.body, input.internal);
    return this.tickets.read(actor, ticketId);
  }

  @Get(':id/messages/:messageId/photos/:index')
  @StaffOnly('tickets.reply')
  async photo(
    @CurrentStaff() actor: StaffActor,
    @Param('id', id) ticketId: string,
    @Param('messageId', id) messageId: string,
    @Param('index', ParseIntPipe) index: number,
  ) {
    await this.tickets.read(actor, ticketId);
    const ticket = await this.tickets.rowFor({ id: ticketId });
    return this.files.read(this.tickets.photoKey(ticket, messageId, index));
  }

  @Get(':id/assignees')
  @StaffOnly('tickets.reply')
  assignees(@CurrentStaff() actor: StaffActor, @Param('id', id) ticketId: string) {
    return this.tickets.assignees(actor, ticketId);
  }

  @Put(':id/assignee')
  @StaffOnly('tickets.reply')
  async assign(
    @CurrentStaff() actor: StaffActor,
    @Param('id', id) ticketId: string,
    @Body({ schema: assignSchema }) input: z.output<typeof assignSchema>,
  ) {
    await this.tickets.assign(actor, ticketId, input.staffId);
    return this.tickets.read(actor, ticketId);
  }

  /** The person who moves it may not be able to read it afterwards. */
  @Put(':id/branch')
  @HttpCode(204)
  @StaffOnly('tickets.reply')
  move(
    @CurrentStaff() actor: StaffActor,
    @Param('id', id) ticketId: string,
    @Body({ schema: moveSchema }) input: z.output<typeof moveSchema>,
  ) {
    return this.tickets.move(actor, ticketId, input.branchId);
  }

  @Post(':id/resolve')
  @HttpCode(200)
  @StaffOnly('tickets.reply')
  async resolve(@CurrentStaff() actor: StaffActor, @Param('id', id) ticketId: string) {
    await this.tickets.resolve(actor, ticketId);
    return this.tickets.read(actor, ticketId);
  }
}
