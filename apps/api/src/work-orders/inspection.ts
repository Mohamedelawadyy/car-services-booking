import { z } from 'zod';
import type { Inspection, WorkOrderAttachment } from '../generated/prisma/client.js';

export const DAMAGE_PLACES = [
  'FRONT',
  'BACK',
  'RIGHT',
  'LEFT',
  'ROOF',
  'GLASS',
  'WHEELS',
  'INTERIOR',
] as const;

const damageSchema = z.strictObject({
  place: z.enum(DAMAGE_PLACES),
  note: z.string().trim().min(2).max(200),
});

export const inspectionSchema = z.strictObject({
  /** In eighths of a tank. */
  fuel: z.number().int().min(0).max(8),
  damages: z.array(damageSchema).max(50),
  belongings: z.string().trim().max(1000).default(''),
});
export type InspectionInput = z.output<typeof inspectionSchema>;

const viewPhoto = ({ id, caption }: WorkOrderAttachment) => ({ id, caption });

/** A photo shows the visit, one item of extra work, or the car on arrival. */
export const photosOf = (attachments: readonly WorkOrderAttachment[]) => ({
  visit: attachments.filter((a) => !a.arrival && !a.itemId).map(viewPhoto),
  of: (itemId: string) => attachments.filter((a) => a.itemId === itemId).map(viewPhoto),
  arrival: attachments.filter((a) => a.arrival).map(viewPhoto),
});

/** The same for customers and staff. */
export const viewInspection = (
  inspection: Inspection | null,
  attachments: readonly WorkOrderAttachment[],
) =>
  inspection && {
    fuel: inspection.fuel,
    damages: z.array(damageSchema).parse(inspection.damages),
    belongings: inspection.belongings,
    /** Sent back when agreeing, so nobody agrees to what they did not see. */
    recordedAt: inspection.recordedAt,
    confirmedAt: inspection.confirmedAt,
    confirmedHere: inspection.confirmedHere,
    photos: photosOf(attachments).arrival,
  };
