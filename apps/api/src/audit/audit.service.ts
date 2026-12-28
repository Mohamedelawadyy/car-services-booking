import { Injectable } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import type { Db } from '../prisma/client.js';

export interface AuditEntry {
  staffId: string | null;
  action: string;
  entity: string;
  entityId?: string;
  branchId?: string;
  /** Never put passwords, codes or connection secrets here. */
  details?: Prisma.InputJsonObject;
}

@Injectable()
export class AuditService {
  /** Pass the transaction that makes the change, so both happen or neither. */
  async log(db: Db, entry: AuditEntry): Promise<void> {
    await db.auditLog.create({ data: entry });
  }
}
