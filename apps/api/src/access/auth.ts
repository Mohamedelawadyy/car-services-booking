import {
  applyDecorators,
  type CanActivate,
  createParamDecorator,
  type ExecutionContext,
  Injectable,
  SetMetadata,
  UseGuards,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { forbidden, unauthorized } from '../common/errors.js';
import type { Customer, Staff } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { isLive, SessionService } from '../sessions/session.service.js';
import type { Permission } from './permissions.js';
import { permissionsOf, StaffAccess } from './staff-access.js';

export interface StaffActor {
  staff: Staff;
  sessionId: string;
  access: StaffAccess;
}

export interface CustomerActor {
  customer: Customer;
  sessionId: string;
}

type AuthedRequest = Request & { staffActor?: StaffActor; customerActor?: CustomerActor };

const PERMISSION = 'permission';
const ALLOW_TEMPORARY_PASSWORD = 'allowTemporaryPassword';

function bearer(request: Request): string {
  const match = /^Bearer (\S+)$/i.exec(request.headers.authorization ?? '');
  if (!match?.[1]) throw unauthorized();
  return match[1];
}

/**
 * Roles are read on every request, so taking a permission away or stopping an
 * account works at once.
 */
@Injectable()
export class StaffGuard implements CanActivate {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sessions: SessionService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthedRequest>();
    const { personId, sessionId } = await this.sessions.readAccessToken('staff', bearer(request));
    const session = await this.prisma.session.findUnique({
      where: { id: sessionId },
      include: {
        staff: { include: { roles: { include: { role: { include: { permissions: true } } } } } },
      },
    });
    if (!session?.staff || session.staffId !== personId || !isLive(session)) {
      throw unauthorized('session_ended');
    }
    const { roles, ...staff } = session.staff;
    if (!staff.active) throw unauthorized('session_ended');

    const targets = [context.getHandler(), context.getClass()];
    if (
      staff.mustChangePassword &&
      !this.reflector.getAllAndOverride<boolean>(ALLOW_TEMPORARY_PASSWORD, targets)
    ) {
      throw forbidden('password_change_required', 'Change the temporary password first');
    }

    const access = new StaffAccess(
      roles.map((r) => ({ permissions: permissionsOf(r.role), branchId: r.branchId })),
    );
    const permission = this.reflector.getAllAndOverride<Permission>(PERMISSION, targets);
    if (permission && !access.hasAnywhere(permission)) throw forbidden();

    request.staffActor = { staff, sessionId, access };
    return true;
  }
}

@Injectable()
export class CustomerGuard implements CanActivate {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sessions: SessionService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthedRequest>();
    const { personId, sessionId } = await this.sessions.readAccessToken(
      'customer',
      bearer(request),
    );
    const session = await this.prisma.session.findUnique({
      where: { id: sessionId },
      include: { customer: true },
    });
    if (
      !session?.customer ||
      session.customerId !== personId ||
      session.customer.deletedAt ||
      !isLive(session)
    ) {
      throw unauthorized('session_ended');
    }
    request.customerActor = { customer: session.customer, sessionId };
    return true;
  }
}

/**
 * Staff only. With a permission, the person needs it in at least one branch.
 * The service must still check the branch of what is being touched.
 */
export const StaffOnly = (permission?: Permission) =>
  applyDecorators(SetMetadata(PERMISSION, permission), UseGuards(StaffGuard));

/** For the few routes that work before a temporary password is changed. */
export const AllowTemporaryPassword = () => SetMetadata(ALLOW_TEMPORARY_PASSWORD, true);

export const CustomerOnly = () => UseGuards(CustomerGuard);

export const CurrentStaff = createParamDecorator((_: unknown, context: ExecutionContext) => {
  const actor = context.switchToHttp().getRequest<AuthedRequest>().staffActor;
  if (!actor) throw new Error('@CurrentStaff needs @StaffOnly');
  return actor;
});

export const CurrentCustomer = createParamDecorator((_: unknown, context: ExecutionContext) => {
  const actor = context.switchToHttp().getRequest<AuthedRequest>().customerActor;
  if (!actor) throw new Error('@CurrentCustomer needs @CustomerOnly');
  return actor;
});
