'use client';

import { allows, useSession } from '@/lib/session-context';
import type { Permission } from '@/lib/types';

/** Shown only to people who work in more than one branch. */
export function BranchSelect({ needs }: { needs: Permission }) {
  const { me, branch, branches, setBranch } = useSession();
  const allowed = branches.filter((b) => b.id === branch.id || allows(me, needs, b.id));
  if (allowed.length < 2) return <span className="mute">{branch.nameAr}</span>;
  return (
    <select
      className="in"
      aria-label="الفرع"
      value={branch.id}
      onChange={(event) => setBranch(event.target.value)}
    >
      {allowed.map((b) => (
        <option key={b.id} value={b.id}>
          {b.nameAr}
        </option>
      ))}
    </select>
  );
}
