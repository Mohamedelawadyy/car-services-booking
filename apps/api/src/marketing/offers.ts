import { Prisma } from '../generated/prisma/client.js';
import type { Db } from '../prisma/client.js';

const include = { campaign: true } satisfies Prisma.CampaignRecipientInclude;
export type Offer = Prisma.CampaignRecipientGetPayload<{ include: typeof include }>;

/** Sent, not used yet, and not over. A cancelled booking gives its offer back. */
export const findOffers = (db: Db, customerId: string): Promise<Offer[]> =>
  db.campaignRecipient.findMany({
    where: {
      customerId,
      offerEndsAt: { gt: new Date() },
      campaign: { offerPercent: { not: null } },
      bookings: { none: { status: { notIn: ['CANCELLED', 'NO_SHOW'] } } },
    },
    include,
    orderBy: { offerEndsAt: 'asc' },
  });

interface Line {
  serviceId: string | null;
  price: Prisma.Decimal;
}

const covered = (serviceId: string | null, lines: readonly Line[]): Prisma.Decimal =>
  lines
    .filter((l) => serviceId === null || l.serviceId === serviceId)
    .reduce((sum, l) => sum.add(l.price), new Prisma.Decimal(0));

/** What the offer takes off these services. The app counts it the same way. */
export const discountOf = ({ campaign }: Offer, lines: readonly Line[]): Prisma.Decimal =>
  covered(campaign.serviceId, lines)
    .mul(campaign.offerPercent ?? 0)
    .div(100)
    .toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);

export const bookedOffer = { offer: { include } } satisfies Prisma.BookingInclude;

interface BookedOffer {
  offerDiscount: Prisma.Decimal;
  offer: Offer | null;
}

/**
 * What a booking's offer still takes off once the visit is under way: never
 * more than the booked services that it covers and that are really done.
 */
export const visitDiscount = (
  { offerDiscount, offer }: BookedOffer,
  items: readonly {
    approval: string;
    serviceId: string | null;
    unitPrice: Prisma.Decimal;
    quantity: number;
  }[],
): Prisma.Decimal => {
  if (!offer) return new Prisma.Decimal(0);
  const lines = items
    .filter((i) => i.approval === 'INCLUDED')
    .map((i) => ({ serviceId: i.serviceId, price: i.unitPrice.mul(i.quantity) }));
  return Prisma.Decimal.min(offerDiscount, covered(offer.campaign.serviceId, lines));
};

export const viewBookedOffer = ({ offer }: BookedOffer, discount: Prisma.Decimal) =>
  offer && {
    titleAr: offer.campaign.titleAr,
    titleEn: offer.campaign.titleEn,
    percent: offer.campaign.offerPercent,
    discount: discount.toNumber(),
  };
