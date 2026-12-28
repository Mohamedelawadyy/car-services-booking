import { PrismaPg } from '@prisma/adapter-pg';
import { Prisma, PrismaClient } from '../generated/prisma/client.js';

export const createPrismaOptions = (url: string) => ({
  adapter: new PrismaPg({ connectionString: url }),
});

export const createPrisma = (url: string) => new PrismaClient(createPrismaOptions(url));

/** Either the client itself or a transaction. */
export type Db = Prisma.TransactionClient;

export const isUniqueViolation = (error: unknown): boolean =>
  error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
