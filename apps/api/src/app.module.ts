import {
  HttpStatus,
  Module,
  StandardSchemaValidationPipe,
  type DynamicModule,
} from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_PIPE } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { CustomerGuard, StaffGuard } from './access/auth.js';
import { AuditService } from './audit/audit.service.js';
import { BookingsController, MyBookingsController } from './bookings/bookings.controller.js';
import { BookingsService } from './bookings/bookings.service.js';
import { BranchesController } from './catalog/branches.controller.js';
import { BranchesService } from './catalog/branches.service.js';
import {
  CarModelsController,
  CatalogController,
  ServicesController,
} from './catalog/services.controller.js';
import { ServicesService } from './catalog/services.service.js';
import { CleanupService } from './common/cleanup.service.js';
import { ApiError, PrismaErrorFilter } from './common/errors.js';
import { Secrets } from './common/secrets.js';
import { ENV, type Env } from './config/env.js';
import { CustomerAuthController } from './customers/customer-auth.controller.js';
import { CustomerAuthService } from './customers/customer-auth.service.js';
import { CustomersController } from './customers/customers.controller.js';
import { MeController } from './customers/me.controller.js';
import { FilesService } from './files/files.service.js';
import { HealthController } from './health.controller.js';
import {
  InvoicesController,
  MyInvoicesController,
} from './invoices/invoices.controller.js';
import { InvoicesService } from './invoices/invoices.service.js';
import { JobsService } from './notifications/jobs.service.js';
import { NotificationsController } from './notifications/notifications.controller.js';
import { ChannelStore } from './otp/channel-store.js';
import { ChannelSender, FirebaseVerifier } from './otp/channels.js';
import { OtpService } from './otp/otp.service.js';
import { OtpSettingsController } from './otp/otp-settings.controller.js';
import { OtpSettingsService } from './otp/otp-settings.service.js';
import { PrismaService } from './prisma/prisma.service.js';
import { ReportsController } from './reports/reports.controller.js';
import { SessionService } from './sessions/session.service.js';
import { BusinessController, PublicConfigController } from './settings/business.controller.js';
import { StaffAuthController } from './staff/staff-auth.controller.js';
import { RolesController, StaffController } from './staff/staff.controller.js';
import { StaffService } from './staff/staff.service.js';
import { PartsController, StockController, SuppliersController } from './stock/stock.controller.js';
import { StockService } from './stock/stock.service.js';
import { MyTicketsController, TicketsController } from './tickets/tickets.controller.js';
import { TicketsService } from './tickets/tickets.service.js';
import { ProfitController } from './reports/profit.controller.js';
import {
  AudienceController,
  CampaignsController,
  MyOffersController,
} from './marketing/campaigns.controller.js';
import { CampaignsService } from './marketing/campaigns.service.js';
import { RecallsController } from './recalls/recalls.controller.js';
import { RecallsService } from './recalls/recalls.service.js';
import { DueService } from './vehicles/due.service.js';
import { HistoryService } from './vehicles/history.service.js';
import { MyVehiclesController, VehiclesController } from './vehicles/vehicles.controller.js';
import { VehiclesService } from './vehicles/vehicles.service.js';
import {
  ArrivalController,
  MyVisitController,
  WorkOrdersController,
} from './work-orders/work-orders.controller.js';
import { WorkOrdersService } from './work-orders/work-orders.service.js';

/** Says which fields are wrong, never what was in them. */
const invalidInput = (
  issues: readonly { message: string; path?: readonly (PropertyKey | { key: PropertyKey })[] }[],
) =>
  new ApiError(HttpStatus.BAD_REQUEST, 'invalid_input', 'Check the marked fields', {
    fields: issues.map((issue) => ({
      path: (issue.path ?? [])
        .map((part) => String(typeof part === 'object' ? part.key : part))
        .join('.'),
      problem: issue.message,
    })),
  });

@Module({})
export class AppModule {
  static with(env: Env): DynamicModule {
    return {
      module: AppModule,
      imports: [ThrottlerModule.forRoot([{ ttl: 60_000, limit: 300 }])],
      controllers: [
        HealthController,
        PublicConfigController,
        CustomerAuthController,
        MeController,
        StaffAuthController,
        StaffController,
        RolesController,
        CatalogController,
        BranchesController,
        ServicesController,
        CarModelsController,
        CustomersController,
        MyVehiclesController,
        VehiclesController,
        MyBookingsController,
        BookingsController,
        MyVisitController,
        MyTicketsController,
        TicketsController,
        NotificationsController,
        ReportsController,
        ProfitController,
        AudienceController,
        CampaignsController,
        MyOffersController,
        RecallsController,
        ArrivalController,
        WorkOrdersController,
        MyInvoicesController,
        InvoicesController,
        PartsController,
        SuppliersController,
        StockController,
        BusinessController,
        OtpSettingsController,
      ],
      providers: [
        { provide: ENV, useValue: env },
        { provide: APP_GUARD, useClass: ThrottlerGuard },
        { provide: APP_FILTER, useClass: PrismaErrorFilter },
        {
          provide: APP_PIPE,
          useValue: new StandardSchemaValidationPipe({ exceptionFactory: invalidInput }),
        },
        PrismaService,
        Secrets,
        AuditService,
        CleanupService,
        SessionService,
        StaffGuard,
        CustomerGuard,
        ChannelStore,
        ChannelSender,
        FirebaseVerifier,
        OtpService,
        OtpSettingsService,
        CustomerAuthService,
        StaffService,
        BranchesService,
        ServicesService,
        VehiclesService,
        BookingsService,
        HistoryService,
        StockService,
        FilesService,
        TicketsService,
        DueService,
        RecallsService,
        CampaignsService,
        JobsService,
        WorkOrdersService,
        InvoicesService,
      ],
    };
  }
}
