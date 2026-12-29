import { conflict } from '../common/errors.js';
import type { Db } from '../prisma/client.js';

/**
 * Parts of the system that each center switches on for itself. All are off
 * until then, and switching one off never hides what it already recorded.
 */
export const FEATURES = [
  /** The car's condition on arrival, which the customer agrees to. */
  'check_in',
  /** A photo next to the price of extra work. */
  'item_photos',
  /** A reminder of the work that a customer turned down. */
  'declined_follow_up',
  /** Choosing customers, calling them, and sending them offers. */
  'campaigns',
  /** Cars that their maker calls in. */
  'recalls',
  /** A reminder before the licence or the insurance ends. */
  'documents',
] as const;

export type Feature = (typeof FEATURES)[number];

const isFeature = (value: string): value is Feature =>
  (FEATURES as readonly string[]).includes(value);

export async function activeFeatures(db: Db): Promise<Feature[]> {
  const { features } = await db.businessSettings.findUniqueOrThrow({ where: { id: 1 } });
  return features.filter(isFeature);
}

export const isActive = async (db: Db, feature: Feature): Promise<boolean> =>
  (await activeFeatures(db)).includes(feature);

export async function requireFeature(db: Db, feature: Feature): Promise<void> {
  if (!(await isActive(db, feature))) {
    throw conflict('feature_off', 'This is switched off in the settings');
  }
}
