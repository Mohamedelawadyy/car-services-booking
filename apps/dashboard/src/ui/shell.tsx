'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { type ReactNode, useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { pagesFor } from '@/lib/pages';
import { allows, allowsEverywhere, SessionContext } from '@/lib/session-context';
import type { Branch, Me } from '@/lib/types';
import { useApi } from '@/lib/use-api';
import { Act, Icon, Loaded, ToastArea } from './kit';

const REMEMBERED = 'branch';

export function Shell({ brandName, children }: { brandName: string; children: ReactNode }) {
  const me = useApi<Me>('/staff/auth/me');
  const branches = useApi<Branch[]>('/branches/mine');
  return (
    <ToastArea>
      <Loaded from={me}>
        {(person) =>
          person.mustChangePassword ? (
            <GoTo path="/password" />
          ) : (
            <Loaded from={branches}>
              {(list) => (
                <Frame me={person} branches={list} brandName={brandName}>
                  {children}
                </Frame>
              )}
            </Loaded>
          )
        }
      </Loaded>
    </ToastArea>
  );
}

function GoTo({ path }: { path: string }) {
  useEffect(() => location.replace(path), [path]);
  return null;
}

export async function signOut(): Promise<void> {
  await api.signOut();
  // A full load, so that nothing of this person stays in memory.
  location.assign('/login');
}

function Frame({
  me,
  branches,
  brandName,
  children,
}: {
  me: Me;
  branches: Branch[];
  brandName: string;
  children: ReactNode;
}) {
  const path = usePathname();
  const [branchId, setBranchId] = useState(() => localStorage.getItem(REMEMBERED));
  const branch = branches.find((b) => b.id === branchId) ?? branches[0];
  const links = pagesFor(me);
  return (
    <div className="app">
      <nav className="side" aria-label="القائمة">
        <div className="brand">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/logo.png" alt="" />
          <span>{brandName}</span>
        </div>
        {links.map((link) => (
          <Link
            key={link.path}
            href={link.path}
            className="nav"
            aria-current={path.startsWith(link.path) ? 'page' : undefined}
          >
            <Icon path={link.icon} />
            {link.title}
          </Link>
        ))}
        <div className="me">
          <b>{me.name}</b>
          <Link href="/password">كلمة السر</Link>
          <Act className="" run={signOut}>
            خروج
          </Act>
        </div>
      </nav>
      <main>
        {branch ? (
          <SessionContext
            value={{
              me,
              brandName,
              branches,
              branch,
              setBranch: (id) => {
                localStorage.setItem(REMEMBERED, id);
                setBranchId(id);
              },
              can: (permission) => allows(me, permission, branch.id),
              canSomewhere: (permission) => allows(me, permission),
              canEverywhere: (permission) => allowsEverywhere(me, permission),
              isOn: (feature) => me.features.includes(feature),
            }}
          >
            {children}
          </SessionContext>
        ) : (
          <p className="empty">لسه ما اتحددلكش فرع. كلم المدير.</p>
        )}
      </main>
    </div>
  );
}
