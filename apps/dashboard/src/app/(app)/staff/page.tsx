'use client';

import { useState } from 'react';
import type { Permission, Role, StaffMember } from '@/lib/types';
import { useApi } from '@/lib/use-api';
import { Loaded, Page, Tabs } from '@/ui/kit';
import { People } from './people';
import { Roles } from './roles';

export interface RoleList {
  permissions: Permission[];
  roles: Role[];
}

export default function Staff() {
  const [view, setView] = useState<'people' | 'roles'>('people');
  const staff = useApi<StaffMember[]>('/staff');
  const roles = useApi<RoleList>('/roles');
  return (
    <Page title="الموظفين والأدوار" note="كل واحد بيشوف اللي دوره يسمح بيه، في فروعه بس">
      <Tabs
        label="القسم"
        value={view}
        onChange={setView}
        options={[
          ['people', 'الموظفين'],
          ['roles', 'الأدوار والصلاحيات'],
        ]}
      />
      <Loaded from={roles}>
        {(list) =>
          view === 'people' ? (
            <Loaded from={staff}>
              {(people) => (
                <People people={people} roles={list.roles} onChanged={() => void staff.mutate()} />
              )}
            </Loaded>
          ) : (
            <Roles list={list} onChanged={() => void roles.mutate()} />
          )
        }
      </Loaded>
    </Page>
  );
}
