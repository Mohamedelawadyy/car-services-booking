import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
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
import { BookingsService } from '../bookings/bookings.service.js';
import { engineSchema, nameSchema } from '../common/contacts.js';
import { FilesService, PhotoUpload } from '../files/files.service.js';
import { InvoicesService } from '../invoices/invoices.service.js';
import { WorkOrdersService } from './work-orders.service.js';

const id = { schema: z.uuid() };
const money = z.number().min(0).max(10_000_000).multipleOf(0.01);

const arriveSchema = z.strictObject({ odometer: z.number().int().min(0).max(3_000_000) });
const common = {
  quantity: z.number().int().min(1).max(1000).default(1),
  reason: z.string().trim().max(500).default(''),
  warrantyId: z.uuid().optional(),
};
const itemSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('PART'), partId: z.uuid(), ...common }),
  z.strictObject({ kind: z.literal('SERVICE'), serviceId: z.uuid(), ...common }),
  z.strictObject({
    kind: z.literal('LABOUR'),
    description: nameSchema,
    unitPrice: money,
    warrantyDays: z.number().int().min(0).max(3650).default(0),
    ...common,
  }),
]);
const decisionsSchema = z.strictObject({
  decisions: z
    .array(z.strictObject({ itemId: z.uuid(), approve: z.boolean() }))
    .min(1)
    .max(100)
    .refine((list) => new Set(list.map((d) => d.itemId)).size === list.length, 'repeated_item'),
});
type Decisions = z.output<typeof decisionsSchema>;
const technicianSchema = z.strictObject({ technicianId: z.uuid().nullable() });
const notesSchema = z.strictObject({ notes: z.string().trim().max(5000) });
const engineBody = z.strictObject({ engineNumber: engineSchema });
const issueSchema = z.strictObject({ discount: money.default(0) });

/** The customer's side of a visit: photos, and the answer to extra work. */
@Controller('me/bookings/:id')
@CustomerOnly()
export class MyVisitController {
  constructor(
    private readonly orders: WorkOrdersService,
    private readonly bookings: BookingsService,
    private readonly files: FilesService,
  ) {}

  @Get('photos/:photoId')
  async photo(
    @CurrentCustomer() { customer }: CustomerActor,
    @Param('id', id) bookingId: string,
    @Param('photoId', id) photoId: string,
  ) {
    return this.files.read(await this.orders.ownPhotoKey(customer.id, bookingId, photoId));
  }

  @Post('decisions')
  @HttpCode(200)
  async decide(
    @CurrentCustomer() { customer }: CustomerActor,
    @Param('id', id) bookingId: string,
    @Body({ schema: decisionsSchema }) body: Decisions,
  ) {
    await this.orders.decideOwn(customer.id, bookingId, body.decisions);
    return this.bookings.readOwn(customer.id, bookingId);
  }
}

@Controller('bookings/:id/arrive')
export class ArrivalController {
  constructor(private readonly orders: WorkOrdersService) {}

  @Post()
  @StaffOnly('bookings.manage')
  async arrive(
    @CurrentStaff() actor: StaffActor,
    @Param('id', id) bookingId: string,
    @Body({ schema: arriveSchema }) body: z.output<typeof arriveSchema>,
  ) {
    return { workOrderId: await this.orders.arrive(actor, bookingId, body.odometer) };
  }
}

/** Every change answers with the work order as it is now. */
@Controller('work-orders')
export class WorkOrdersController {
  constructor(
    private readonly orders: WorkOrdersService,
    private readonly invoices: InvoicesService,
    private readonly files: FilesService,
  ) {}

  /** The service decides: all of the branch, or only one's own cars. */
  @Get()
  @StaffOnly()
  list(@CurrentStaff() actor: StaffActor, @Query('branchId', id) branchId: string) {
    return this.orders.list(actor, branchId);
  }

  @Get('technicians')
  @StaffOnly('work_orders.view')
  technicians(@CurrentStaff() actor: StaffActor, @Query('branchId', id) branchId: string) {
    return this.orders.technicians(actor, branchId);
  }

  @Get(':id')
  @StaffOnly()
  read(@CurrentStaff() actor: StaffActor, @Param('id', id) orderId: string) {
    return this.orders.read(actor, orderId);
  }

  @Put(':id/technician')
  @StaffOnly('work_orders.update')
  async assign(
    @CurrentStaff() actor: StaffActor,
    @Param('id', id) orderId: string,
    @Body({ schema: technicianSchema }) body: z.output<typeof technicianSchema>,
  ) {
    await this.orders.assign(actor, orderId, body.technicianId);
    return this.orders.read(actor, orderId);
  }

  @Put(':id/notes')
  @StaffOnly('work_orders.update')
  async setNotes(
    @CurrentStaff() actor: StaffActor,
    @Param('id', id) orderId: string,
    @Body({ schema: notesSchema }) body: z.output<typeof notesSchema>,
  ) {
    await this.orders.setNotes(actor, orderId, body.notes);
    return this.orders.read(actor, orderId);
  }

  @Post(':id/start')
  @HttpCode(200)
  @StaffOnly('work_orders.update')
  async start(@CurrentStaff() actor: StaffActor, @Param('id', id) orderId: string) {
    await this.orders.start(actor, orderId);
    return this.orders.read(actor, orderId);
  }

  @Post(':id/items')
  @StaffOnly('work_orders.update')
  async addItem(
    @CurrentStaff() actor: StaffActor,
    @Param('id', id) orderId: string,
    @Body({ schema: itemSchema }) body: z.output<typeof itemSchema>,
  ) {
    await this.orders.addItem(actor, orderId, body);
    return this.orders.read(actor, orderId);
  }

  @Delete(':id/items/:itemId')
  @StaffOnly('work_orders.update')
  async removeItem(
    @CurrentStaff() actor: StaffActor,
    @Param('id', id) orderId: string,
    @Param('itemId', id) itemId: string,
  ) {
    await this.orders.removeItem(actor, orderId, itemId);
    return this.orders.read(actor, orderId);
  }

  @Post(':id/decisions')
  @HttpCode(200)
  @StaffOnly('work_orders.update')
  async decide(
    @CurrentStaff() actor: StaffActor,
    @Param('id', id) orderId: string,
    @Body({ schema: decisionsSchema }) body: Decisions,
  ) {
    await this.orders.decideFor(actor, orderId, body.decisions);
    return this.orders.read(actor, orderId);
  }

  @Post(':id/engine')
  @HttpCode(200)
  @StaffOnly('vehicles.change_identity')
  async changeEngine(
    @CurrentStaff() actor: StaffActor,
    @Param('id', id) orderId: string,
    @Body({ schema: engineBody }) body: z.output<typeof engineBody>,
  ) {
    await this.orders.changeEngine(actor, orderId, body.engineNumber);
    return this.orders.read(actor, orderId);
  }

  @Post(':id/photos')
  @StaffOnly('work_orders.update')
  @PhotoUpload()
  async addPhoto(
    @CurrentStaff() actor: StaffActor,
    @Param('id', id) orderId: string,
    @Body('caption', { schema: z.string().trim().max(200).default('') }) caption: string,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    await this.orders.read(actor, orderId);
    await this.orders.addPhoto(actor, orderId, await this.files.savePhoto(file), caption);
    return this.orders.read(actor, orderId);
  }

  @Get(':id/photos/:photoId')
  @StaffOnly()
  async photo(
    @CurrentStaff() actor: StaffActor,
    @Param('id', id) orderId: string,
    @Param('photoId', id) photoId: string,
  ) {
    return this.files.read(await this.orders.photoKey(actor, orderId, photoId));
  }

  @Post(':id/ready')
  @HttpCode(200)
  @StaffOnly('work_orders.update')
  async ready(@CurrentStaff() actor: StaffActor, @Param('id', id) orderId: string) {
    await this.orders.ready(actor, orderId);
    return this.orders.read(actor, orderId);
  }

  @Post(':id/invoice')
  @StaffOnly('invoices.issue')
  issueInvoice(
    @CurrentStaff() actor: StaffActor,
    @Param('id', id) orderId: string,
    @Body({ schema: issueSchema }) body: z.output<typeof issueSchema>,
  ) {
    return this.invoices.issue(actor, orderId, body.discount);
  }

  @Post(':id/deliver')
  @HttpCode(200)
  @StaffOnly('work_orders.update')
  async deliver(@CurrentStaff() actor: StaffActor, @Param('id', id) orderId: string) {
    await this.orders.deliver(actor, orderId);
    return this.orders.read(actor, orderId);
  }
}
