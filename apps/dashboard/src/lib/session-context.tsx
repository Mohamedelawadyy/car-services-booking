'use client';

import { createContext, useContext } from 'react';
import type { Branch, Feature, Me, Permission } from './types';

export interface Session {
  me: Me;
  brandName: string;
  branches: Branch[];
  branch: Branch;
  setBranch: (id: string) => void;
  /** In the chosen branch. */
  can: (permission: Permission) => boolean;
  /** In at least one branch. */
  canSomewhere: (permission: Permission) => boolean;
  /** In every branch, for what belongs to the whole center. */
  canEverywhere: (permission: Permission) => boolean;
  /** Whether this center switched a part of the system on. */
  isOn: (feature: Feature) => boolean;
}

export const SessionContext = createContext<Session | null>(null);

export function useSession(): Session {
  const session = useContext(SessionContext);
  if (!session) throw new Error('Only inside the signed-in pages');
  return session;
}

export const allows = (me: Me, permission: Permission, branchId?: string): boolean =>
  me.access.some(
    (a) =>
      (!branchId || a.branchId === null || a.branchId === branchId) &&
      a.permissions.includes(permission),
  );

export const allowsEverywhere = (me: Me, permission: Permission): boolean =>
  me.access.some((a) => a.branchId === null && a.permissions.includes(permission));
