import { addDays, addMinutes, atLocal, localDay, toDateColumn } from '../common/time.js';
import type { PrismaClient } from '../generated/prisma/client.js';

/** One old visit, and a day in the first branch, so that no screen is empty. */
export async function seedVisits(db: PrismaClient): Promise<void> {
  const branch = await db.branch.findFirstOrThrow({ where: { nameEn: 'Nasr City' } });
  const model = await db.carModel.findFirstOrThrow({ where: { name: 'Sedan' } });
  const reception = await db.staff.findUniqueOrThrow({ where: { email: 'reception@example.com' } });
  const technician = await db.staff.findUniqueOrThrow({
    where: { email: 'technician@example.com' },
  });
  const periodic = await db.service.findFirstOrThrow({ where: { kind: 'PERIODIC' } });
  const oil = await db.service.findFirstOrThrow({ where: { kind: 'OIL' } });
  const cooling = await db.service.findFirstOrThrow({ where: { kind: 'AIR_CONDITIONING' } });
  const pads = await db.part.findUniqueOrThrow({ where: { sku: 'BP-2040' } });

  const today = localDay(new Date());
  const long = addDays(today, -170);

  const person = async (
    name: string,
    email: string,
    phone: string,
    plate: string,
    number: number,
    odometer: number,
    verified: boolean,
  ) => {
    const customer = await db.customer.create({
      data: { name, email, phone, phoneVerifiedAt: null, emailVerifiedAt: new Date() },
    });
    const vehicle = await db.vehicle.create({
      data: {
        chassisNumber: `TESTXSEDAN${number}`,
        plate,
        modelId: model.id,
        year: 2022,
        odometer,
        identityVerifiedAt: verified ? atLocal(long, 600) : null,
        owners: { create: { customerId: customer.id, from: atLocal(long, 0) } },
        engines: {
          create: {
            engine: { create: { number: `G4LA${number}` } },
            fittedAt: new Date('2022-01-01T00:00:00Z'),
            fittedOdometer: 0,
          },
        },
      },
      include: { engines: true },
    });
    return { customer, vehicle, engineId: vehicle.engines[0]?.engineId };
  };
  type Person = Awaited<ReturnType<typeof person>>;

  const ahmed = await person('أحمد سمير', 'customer@example.com', '+201000000043', 'س ط ر 4821', 2204821, 48_600, true);
  const heba = await person('هبة علي', 'heba@example.com', '+201000000044', 'ق ن م 7350', 2207350, 31_200, true);
  const tarek = await person('طارق حسن', 'tarek@example.com', '+201000000045', 'ب ل و 2216', 2202216, 12_400, false);
  const sara = await person('سارة عادل', 'sara@example.com', '+201000000046', 'ع د ص 9034', 2209034, 64_900, true);
  await db.customer.updateMany({
    where: { id: { in: [ahmed.customer.id, heba.customer.id] } },
    data: { marketingAt: atLocal(long, 600) },
  });
  await db.vehicle.update({
    where: { id: ahmed.vehicle.id },
    data: { licenceEndsOn: toDateColumn(addDays(today, 20)) },
  });

  const book = (
    { customer, vehicle }: Person,
    service: typeof periodic,
    price: number,
    day: string,
    hour: number,
    status: 'CONFIRMED' | 'IN_SERVICE' | 'AWAITING_APPROVAL' | 'READY' | 'DELIVERED',
  ) => {
    const startsAt = atLocal(day, hour * 60);
    return db.booking.create({
      data: {
        customerId: customer.id,
        vehicleId: vehicle.id,
        branchId: branch.id,
        startsAt,
        endsAt: addMinutes(startsAt, service.durationMinutes),
        status,
        expectedTotal: price,
        services: {
          create: { serviceId: service.id, price, durationMinutes: service.durationMinutes },
        },
      },
    });
  };
  const serviceItem = (service: typeof periodic, price: number) => ({
    kind: 'SERVICE' as const,
    serviceId: service.id,
    description: service.nameAr,
    unitPrice: price,
    warrantyDays: service.warrantyDays,
    approval: 'INCLUDED' as const,
  });

  // The old visit: agreed extra work, an invoice, and a warranty about to end.
  const oldVisit = await book(ahmed, periodic, 2300, long, 10, 'DELIVERED');
  const oldOrder = await db.workOrder.create({
    data: {
      bookingId: oldVisit.id,
      technicianId: technician.id,
      engineId: ahmed.engineId,
      odometer: 38_600,
      arrivedAt: oldVisit.startsAt,
      deliveredAt: oldVisit.endsAt,
      items: {
        create: [
          serviceItem(periodic, 2300),
          {
            kind: 'PART',
            partId: pads.id,
            description: pads.nameAr,
            reason: 'سمك التيل 2 مم، والحد الآمن 3 مم',
            unitPrice: 1450,
            unitCost: 980,
            warrantyDays: 180,
            approval: 'APPROVED',
            decidedAt: oldVisit.startsAt,
            issued: 1,
          },
        ],
      },
      rating: { create: { customerId: ahmed.customer.id, stars: 5, comment: 'شغل نضيف وفي الميعاد' } },
    },
    include: { items: true },
  });
  const total = 3750;
  await db.invoice.create({
    data: {
      number: `${long.slice(0, 4)}-1001`,
      workOrderId: oldOrder.id,
      customerId: ahmed.customer.id,
      issuedById: reception.id,
      subtotal: total,
      total,
      issuedAt: oldVisit.endsAt,
      items: {
        create: oldOrder.items.map((i) => ({
          workOrderItemId: i.id,
          kind: i.kind,
          description: i.description,
          quantity: i.quantity,
          unitPrice: i.unitPrice,
          total: i.unitPrice,
        })),
      },
      payments: {
        create: {
          method: 'CARD',
          amount: total,
          receivedById: reception.id,
          receivedAt: oldVisit.endsAt,
        },
      },
    },
  });
  await db.warranty.createMany({
    data: oldOrder.items.map((i) => ({
      workOrderItemId: i.id,
      vehicleId: ahmed.vehicle.id,
      startsOn: toDateColumn(long),
      endsOn: toDateColumn(addDays(long, i.warrantyDays)),
    })),
  });

  // Today: one waits for the customer, one is ready, one has not come yet.
  const waiting = await book(ahmed, periodic, 2500, today, 10, 'AWAITING_APPROVAL');
  await db.workOrder.create({
    data: {
      bookingId: waiting.id,
      technicianId: technician.id,
      engineId: ahmed.engineId,
      odometer: 48_600,
      arrivedAt: waiting.startsAt,
      notes: 'المساحات الأمامية محتاجة تغيير الزيارة الجاية.',
      items: {
        create: [
          serviceItem(periodic, 2500),
          {
            kind: 'LABOUR',
            description: 'تنظيف رشاشات البنزين',
            reason: 'في تقطيع بسيط في السرعات الواطية',
            unitPrice: 600,
            warrantyDays: 30,
          },
        ],
      },
    },
  });
  await db.notification.create({
    data: {
      customerId: ahmed.customer.id,
      kind: 'APPROVAL_NEEDED',
      data: { bookingId: waiting.id, number: waiting.number },
    },
  });
  const ready = await book(heba, oil, 1200, today, 9, 'READY');
  await db.workOrder.create({
    data: {
      bookingId: ready.id,
      technicianId: technician.id,
      engineId: heba.engineId,
      odometer: 31_200,
      arrivedAt: ready.startsAt,
      items: { create: serviceItem(oil, 1200) },
    },
  });
  await book(tarek, cooling, 900, today, 14, 'CONFIRMED');
  await book(sara, oil, 1200, addDays(today, 1), 11, 'CONFIRMED');

  await seedAudience(db, { branchId: branch.id, modelId: model.id, today });

  await db.ticket.create({
    data: {
      customerId: heba.customer.id,
      branchId: branch.id,
      subject: 'التسليم اتأخر عن الميعاد',
      dueAt: addMinutes(new Date(), 24 * 60),
      messages: { create: { body: 'الزيارة اللي فاتت استنيت ساعة زيادة عن الميعاد.' } },
    },
  });
}

/** Customers who came once and stayed away, to try the campaigns on. */
async function seedAudience(
  db: PrismaClient,
  { branchId, modelId, today }: { branchId: string; modelId: string; today: string },
): Promise<void> {
  const suv = await db.carModel.findFirstOrThrow({ where: { name: 'SUV' } });
  const oil = await db.service.findFirstOrThrow({ where: { kind: 'OIL' } });
  const brakes = await db.service.findFirstOrThrow({ where: { kind: 'BRAKES' } });
  // Name, days since the visit, odometer, has an SUV, agreed to offers, turned the brakes down.
  const people = [
    ['محمد فتحي', 410, 88_000, false, true, false],
    ['نورهان خالد', 260, 42_300, true, true, true],
    ['عمرو شريف', 215, 57_900, false, false, false],
    ['دينا مصطفى', 190, 23_100, true, true, false],
    ['خالد يوسف', 35, 71_400, false, true, true],
    ['ياسمين طارق', 12, 15_800, true, false, false],
  ] as const;
  for (const [i, [name, ago, odometer, isSuv, agreed, declined]] of people.entries()) {
    const at = atLocal(addDays(today, -ago), 11 * 60);
    const number = 3300100 + i;
    const customer = await db.customer.create({
      data: {
        name,
        phone: `+2010000001${String(i).padStart(2, '0')}`,
        email: `client${i + 1}@example.com`,
        emailVerifiedAt: at,
        marketingAt: agreed ? at : null,
        createdAt: at,
        ownerships: {
          create: {
            from: at,
            vehicle: {
              create: {
                chassisNumber: `TESTXAUD${number}`,
                plate: `ط ن ج ${4100 + i * 37}`,
                modelId: isSuv ? suv.id : modelId,
                year: 2021 + (i % 3),
                odometer,
                identityVerifiedAt: at,
                engines: {
                  create: {
                    engine: { create: { number: `G4AU${number}` } },
                    fittedAt: new Date('2021-01-01T00:00:00Z'),
                    fittedOdometer: 0,
                  },
                },
              },
            },
          },
        },
      },
      include: { ownerships: true },
    });
    const price = isSuv ? 1450 : 1200;
    await db.booking.create({
      data: {
        customerId: customer.id,
        vehicleId: customer.ownerships[0]?.vehicleId ?? '',
        branchId,
        startsAt: at,
        endsAt: addMinutes(at, oil.durationMinutes),
        status: 'DELIVERED',
        expectedTotal: price,
        createdAt: at,
        services: {
          create: { serviceId: oil.id, price, durationMinutes: oil.durationMinutes },
        },
        workOrder: {
          create: {
            odometer,
            arrivedAt: at,
            deliveredAt: at,
            items: {
              create: [
                {
                  kind: 'SERVICE',
                  serviceId: oil.id,
                  description: oil.nameAr,
                  unitPrice: price,
                  warrantyDays: 90,
                  approval: 'INCLUDED',
                  createdAt: at,
                },
                ...(declined
                  ? [
                      {
                        kind: 'SERVICE' as const,
                        serviceId: brakes.id,
                        description: brakes.nameAr,
                        reason: 'التيل قرب يخلص',
                        unitPrice: 350,
                        approval: 'REJECTED' as const,
                        decidedAt: at,
                        createdAt: at,
                      },
                    ]
                  : []),
              ],
            },
          },
        },
      },
    });
  }
}
