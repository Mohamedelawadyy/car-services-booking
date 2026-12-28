import type { Db } from '../prisma/client.js';

/**
 * Every change to a visit, its items or its invoice takes this lock first, and
 * locks stock only after it.
 */
export const lockWorkOrder = (tx: Db, id: string) =>
  tx.$queryRaw`SELECT id FROM work_orders WHERE id = ${id}::uuid FOR NO KEY UPDATE`;
