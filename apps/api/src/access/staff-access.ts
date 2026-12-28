import { forbidden } from '../common/errors.js';
import { GENERAL_MANAGER, isPermission, type Permission, PERMISSIONS } from './permissions.js';

export interface Grant {
  permissions: readonly Permission[];
  /** null = every branch */
  branchId: string | null;
}

export interface RoleRow {
  key: string | null;
  permissions: { permission: string }[];
}

/** The general manager gets new permissions without anyone granting them. */
export const permissionsOf = (role: RoleRow): readonly Permission[] =>
  role.key === GENERAL_MANAGER
    ? PERMISSIONS
    : role.permissions.map((p) => p.permission).filter(isPermission);

export class StaffAccess {
  constructor(private readonly grants: readonly Grant[]) {}

  /** In at least one branch. */
  hasAnywhere(permission: Permission): boolean {
    return this.grants.some((g) => g.permissions.includes(permission));
  }

  /** `branchId` null asks about every branch at once. */
  has(permission: Permission, branchId: string | null): boolean {
    return this.grants.some(
      (g) =>
        g.permissions.includes(permission) && (g.branchId === null || g.branchId === branchId),
    );
  }

  require(permission: Permission, branchId: string | null): void {
    if (!this.has(permission, branchId)) throw forbidden();
  }

  /** Whether someone with this access may hand out, or take away, a grant. */
  covers(grant: Grant): boolean {
    return grant.permissions.every((p) => this.has(p, grant.branchId));
  }

  /** The branches to filter lists by: 'all', or their ids. */
  branches(permission?: Permission): 'all' | string[] {
    const grants = permission
      ? this.grants.filter((g) => g.permissions.includes(permission))
      : this.grants;
    if (grants.some((g) => g.branchId === null)) return 'all';
    return [...new Set(grants.map((g) => g.branchId as string))];
  }

  /** For the dashboard, to hide what a person cannot use. */
  toJSON() {
    return this.grants.map((g) => ({ branchId: g.branchId, permissions: g.permissions }));
  }
}
