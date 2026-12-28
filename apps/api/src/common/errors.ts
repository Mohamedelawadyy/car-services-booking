import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import type { Response } from 'express';
import { Prisma } from '../generated/prisma/client.js';

/**
 * An error that the apps can act on. They show their own text for each `code`,
 * in the user's language. `message` is for developers.
 */
export class ApiError extends HttpException {
  constructor(
    status: HttpStatus,
    readonly code: string,
    message: string,
    details: Record<string, unknown> = {},
  ) {
    super({ code, message, ...details }, status);
  }
}

export const badRequest = (code: string, message: string) =>
  new ApiError(HttpStatus.BAD_REQUEST, code, message);
export const unauthorized = (code = 'unauthorized', message = 'Sign in first') =>
  new ApiError(HttpStatus.UNAUTHORIZED, code, message);
export const forbidden = (code = 'forbidden', message = 'Not allowed') =>
  new ApiError(HttpStatus.FORBIDDEN, code, message);
export const notFound = (what: string) =>
  new ApiError(HttpStatus.NOT_FOUND, 'not_found', `${what} not found`);
export const conflict = (code: string, message: string) =>
  new ApiError(HttpStatus.CONFLICT, code, message);
export const tooMany = (code: string, message: string, retryAfterSeconds?: number) =>
  new ApiError(HttpStatus.TOO_MANY_REQUESTS, code, message, { retryAfterSeconds });

/** Safety net for constraint errors that a service did not expect. */
@Catch(Prisma.PrismaClientKnownRequestError)
export class PrismaErrorFilter implements ExceptionFilter {
  catch(error: Prisma.PrismaClientKnownRequestError, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse<Response>();
    const known: Record<string, [number, string]> = {
      P2002: [HttpStatus.CONFLICT, 'conflict'],
      P2003: [HttpStatus.CONFLICT, 'in_use'],
      P2025: [HttpStatus.NOT_FOUND, 'not_found'],
    };
    const [status, code] = known[error.code] ?? [500, 'internal_error'];
    if (status === 500) console.error(error);
    response.status(status).json({ code, message: code });
  }
}
