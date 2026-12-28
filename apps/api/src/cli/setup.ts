import { readFile } from 'node:fs/promises';
import { z } from 'zod';
import { DEFAULT_ROLES, GENERAL_MANAGER } from '../access/permissions.js';
import { emailSchema, nameSchema } from '../common/contacts.js';
import type { PrismaClient } from '../generated/prisma/client.js';
import { hashPassword, temporaryPassword } from '../staff/passwords.js';

const brandSchema = z.object({
  id: z.string().min(1),
  name: z.object({ ar: nameSchema, en: nameSchema }),
});

export type Brand = z.output<typeof brandSchema>;

/** The same file that gives the customer app its look. */
export const readBrand = async (path: string): Promise<Brand> =>
  brandSchema.parse(JSON.parse(await readFile(path, 'utf8')));

export interface Manager {
  name: string;
  email: string;
}

/**
 * Prepares an empty database for one buyer. Running it again changes nothing
 * that exists. Answers with the manager's temporary password, or null when
 * there is a general manager already.
 */
export async function provision(
  prisma: PrismaClient,
  brand: Brand,
  manager: Manager,
): Promise<{ email: string; temporaryPassword: string } | null> {
  const name = nameSchema.parse(manager.name);
  const email = emailSchema.parse(manager.email);
  const password = temporaryPassword();
  const passwordHash = await hashPassword(password);

  return prisma.$transaction(async (tx) => {
    const settings = await tx.businessSettings.upsert({
      where: { id: 1 },
      create: { brandId: brand.id, nameAr: brand.name.ar, nameEn: brand.name.en },
      update: {},
    });
    if (settings.brandId !== brand.id) {
      throw new Error(`This database belongs to "${settings.brandId}", not "${brand.id}"`);
    }
    await tx.otpSettings.upsert({ where: { id: 1 }, create: {}, update: {} });

    for (const { key, nameAr, nameEn, permissions } of DEFAULT_ROLES) {
      await tx.role.upsert({
        where: { key },
        create: {
          key,
          nameAr,
          nameEn,
          locked: key === GENERAL_MANAGER,
          permissions: { create: permissions.map((permission) => ({ permission })) },
        },
        update: {},
      });
    }

    if ((await tx.warehouse.count({ where: { kind: 'MAIN' } })) === 0) {
      await tx.warehouse.create({
        data: { kind: 'MAIN', nameAr: 'المخزن الرئيسي', nameEn: 'Main warehouse' },
      });
    }

    const managers = await tx.staffRole.count({ where: { role: { key: GENERAL_MANAGER } } });
    if (managers > 0) return null;
    await tx.staff.create({
      data: {
        name,
        email,
        passwordHash,
        roles: { create: { role: { connect: { key: GENERAL_MANAGER } } } },
      },
    });
    return { email, temporaryPassword: password };
  });
}
