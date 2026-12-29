import type { Prisma } from '../generated/prisma/client.js';
import type { Db } from '../prisma/client.js';

/** What the app can tell the customer. It has a text for each, in both languages. */
interface Kinds {
  APPROVAL_NEEDED: { bookingId: string; number: number };
  CAR_READY: { bookingId: string; number: number };
  CAR_DELIVERED: { bookingId: string; number: number };
  BOOKING_MOVED: { bookingId: string; number: number; startsAt: string };
  BOOKING_CANCELLED: { bookingId: string; number: number };
  BOOKING_TOMORROW: { bookingId: string; number: number; startsAt: string };
  INVOICE_ISSUED: { invoiceId: string; number: string };
  TICKET_REPLY: { ticketId: string; number: number };
  CHECK_IN: { bookingId: string; number: number };
  DECLINED_WORK: { bookingId: string; plate: string; itemsAr: string; itemsEn: string };
  /** The center wrote the text itself. */
  CAMPAIGN: {
    titleAr: string;
    titleEn: string;
    bodyAr: string;
    bodyEn: string;
    serviceId: string | null;
    offerPercent: number | null;
    offerEndsAt: string | null;
  };
  RECALL: { vehicleId: string; plate: string; titleAr: string; titleEn: string };
  DOCUMENT_ENDS: {
    vehicleId: string;
    plate: string;
    document: 'LICENCE' | 'INSURANCE';
    endsOn: string;
  };
  SERVICE_DUE: { vehicleId: string; plate: string; serviceAr: string; serviceEn: string };
}

export type NotificationKind = keyof Kinds;

/**
 * Pass the transaction that makes the change. `once` is a key that keeps a
 * reminder from being made again.
 */
export async function notify<K extends NotificationKind>(
  tx: Db,
  customerId: string,
  kind: K,
  data: Kinds[K],
  once?: string,
): Promise<void> {
  await tx.notification.createMany({
    data: { customerId, kind, data: data as Prisma.InputJsonObject, onceKey: once },
    skipDuplicates: true,
  });
}
