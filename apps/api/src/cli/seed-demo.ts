import { parseArgs } from 'node:util';
import { Secrets } from '../common/secrets.js';
import { readEnv } from '../config/env.js';
import type { PrismaClient } from '../generated/prisma/client.js';
import { ChannelStore } from '../otp/channel-store.js';
import { createPrisma } from '../prisma/client.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { FEATURES } from '../settings/features.js';
import { hashPassword } from '../staff/passwords.js';
import { seedVisits } from './demo-visits.js';
import { provision, readBrand } from './setup.js';

/** Made-up data for trying the system on a developer's machine. */
const PASSWORD = 'demo-password';

const env = readEnv();
if (env.NODE_ENV === 'production') {
  console.error('Demo data has a known password. It cannot go into a production database.');
  process.exit(1);
}
const { values } = parseArgs({
  options: {
    brand: { type: 'string', default: '../customer/brands/nova/brand.json' },
    'mail-host': { type: 'string', default: 'localhost' },
    /** For a start that is repeated: a database with data is left as it is. */
    'if-empty': { type: 'boolean', default: false },
  },
});

const prisma = createPrisma(env.DATABASE_URL);
try {
  if ((await prisma.branch.count()) > 0) {
    if (values['if-empty']) process.exit(0);
    console.error('This database already has branches. Demo data goes into an empty one.');
    process.exitCode = 1;
  } else {
    await provision(prisma, await readBrand(values.brand), {
      name: 'منى فؤاد',
      email: 'manager@example.com',
    });
    await seed(prisma);
    await seedVisits(prisma);
    console.log(
      [
        `Demo data is ready. Every password is "${PASSWORD}".`,
        ...(await prisma.staff.findMany({ orderBy: { createdAt: 'asc' } })).map((s) => s.email),
        'A customer with visits signs in with customer@example.com.',
        'Customer codes arrive in Mailpit: http://localhost:8025',
      ].join('\n'),
    );
  }
} finally {
  await prisma.$disconnect();
}

async function seed(db: PrismaClient): Promise<void> {
  const passwordHash = await hashPassword(PASSWORD);
  // A real center starts with all of these off. The demo shows them.
  await db.businessSettings.update({ where: { id: 1 }, data: { features: [...FEATURES] } });
  await db.staff.updateMany({ data: { passwordHash, mustChangePassword: false } });

  // Saturday to Thursday. Friday is off.
  const hours = (opens: number, closes: number) =>
    [6, 0, 1, 2, 3, 4].map((weekday) => ({
      weekday,
      opensMinute: opens * 60,
      closesMinute: closes * 60,
    }));
  const branch = (
    nameAr: string,
    nameEn: string,
    addressAr: string,
    addressEn: string,
    capacity: number,
    opens: number,
    closes: number,
  ) =>
    db.branch.create({
      data: {
        nameAr,
        nameEn,
        addressAr,
        addressEn,
        capacity,
        hours: { create: hours(opens, closes) },
      },
    });
  const nasrCity = await branch(
    'فرع مدينة نصر',
    'Nasr City',
    'المنطقة الصناعية، مدينة نصر، القاهرة',
    'Industrial Zone, Nasr City, Cairo',
    3,
    9,
    17,
  );
  const october = await branch(
    'فرع 6 أكتوبر',
    '6th of October',
    'المحور المركزي، 6 أكتوبر، الجيزة',
    'Central Axis, 6th of October, Giza',
    2,
    9,
    18,
  );
  const alexandria = await branch(
    'فرع الإسكندرية',
    'Alexandria',
    'سموحة، الإسكندرية',
    'Smouha, Alexandria',
    1,
    10,
    17,
  );

  const people = [
    ['كريم عادل', 'nasr@example.com', 'branch_manager', nasrCity.id],
    ['سارة محمود', 'reception@example.com', 'reception', nasrCity.id],
    ['محمود سمير', 'technician@example.com', 'technician', nasrCity.id],
    ['حسن علي', 'store@example.com', 'storekeeper', october.id],
    ['نهى أحمد', 'accounts@example.com', 'accountant', null],
    ['يوسف كمال', 'support@example.com', 'customer_service', null],
    ['ليلى حسام', 'marketing@example.com', 'marketing', null],
  ] as const;
  for (const [name, email, key, branchId] of people) {
    const { id: roleId } = await db.role.findUniqueOrThrow({ where: { key } });
    await db.staff.create({
      data: {
        name,
        email,
        passwordHash,
        mustChangePassword: false,
        roles: { create: { roleId, branchId } },
      },
    });
  }

  const sedan = await db.carModel.create({ data: { make: 'Demo', name: 'Sedan', yearFrom: 2018 } });
  const suv = await db.carModel.create({ data: { make: 'Demo', name: 'SUV', yearFrom: 2020 } });

  // The same services and prices as the customer app's own demo.
  const services = [
    ['PERIODIC', 'صيانة دورية', 'Periodic service', 120, 2500, 2900, 10_000, 6],
    ['OIL', 'تغيير زيت', 'Oil change', 45, 1200, 1450, 5_000, 6],
    ['BRAKES', 'فحص الفرامل', 'Brake check', 60, 350, 350, 20_000, 12],
    ['AIR_CONDITIONING', 'صيانة التكييف', 'A/C service', 90, 900, 1100, null, 12],
    ['BATTERY', 'فحص البطارية', 'Battery check', 30, 150, 150, null, 12],
    ['TIRES', 'ترصيص وزوايا', 'Balancing and alignment', 60, 450, 550, 15_000, 12],
  ] as const;
  for (const [kind, nameAr, nameEn, durationMinutes, price, suvPrice, everyKm, everyMonths] of services) {
    await db.service.create({
      data: {
        kind,
        nameAr,
        nameEn,
        durationMinutes,
        warrantyDays: 90,
        prices: { create: [{ price }, { price: suvPrice, modelId: suv.id }] },
        rules: { create: { everyKm, everyMonths } },
      },
    });
  }

  const main = await db.warehouse.findFirstOrThrow({ where: { kind: 'MAIN' } });
  const branchStores = [];
  for (const { id, nameAr, nameEn } of [nasrCity, october, alexandria]) {
    branchStores.push(
      await db.warehouse.create({
        data: {
          nameAr: `مخزن ${nameAr}`,
          nameEn: `${nameEn} warehouse`,
          kind: 'BRANCH',
          branchId: id,
        },
      }),
    );
  }

  const parts = [
    ['OF-1010', '6220000010101', 'فلتر زيت', 'Oil filter', 180, 95, 0, 60, 12],
    ['BP-2040', '6220000020407', 'تيل فرامل أمامي', 'Front brake pads', 1450, 980, 180, 24, 3],
    ['BT-7012', '6220000070129', 'بطارية 70 أمبير', '70 Ah battery', 3900, 3100, 365, 8, 1],
  ] as const;
  for (const [sku, barcode, nameAr, nameEn, salePrice, cost, warrantyDays, stock, branchStock] of parts) {
    const part = await db.part.create({
      data: {
        sku,
        barcode,
        nameAr,
        nameEn,
        salePrice,
        warrantyDays,
        fitments: { create: [{ modelId: sedan.id }, { modelId: suv.id }] },
      },
    });
    for (const [warehouse, onHand] of [
      [main, stock] as const,
      ...branchStores.map((w) => [w, branchStock] as const),
    ]) {
      await db.partStock.create({
        data: {
          partId: part.id,
          warehouseId: warehouse.id,
          onHand,
          alertAt: 4,
          averageCost: cost,
        },
      });
      await db.stockMovement.create({
        data: {
          partId: part.id,
          warehouseId: warehouse.id,
          kind: 'ADJUSTMENT',
          onHandDelta: onHand,
          onHandAfter: onHand,
          unitCost: cost,
          reason: 'Demo opening stock',
        },
      });
    }
  }

  // Codes go to Mailpit from docker-compose.yml, so no real account is needed.
  const store = new ChannelStore(db as PrismaService, new Secrets(env));
  const config = store.encrypt('EMAIL', {
    host: values['mail-host'],
    port: 1025,
    secure: false,
    username: '',
    password: '',
    from: 'codes@example.com',
  });
  await db.otpChannel.create({ data: { method: 'EMAIL', config, verifiedAt: new Date() } });
  await db.otpSettings.update({ where: { id: 1 }, data: { primary: 'EMAIL' } });
}
