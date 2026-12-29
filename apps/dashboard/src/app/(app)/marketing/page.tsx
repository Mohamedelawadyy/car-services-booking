'use client';

import { useState } from 'react';
import { useSession } from '@/lib/session-context';
import type { Audience } from '@/lib/types';
import { Empty, Page, Tabs } from '@/ui/kit';
import { Campaigns } from './campaigns';
import { ChooseCustomers } from './choose-customers';

export default function Marketing() {
  const { canEverywhere, isOn } = useSession();
  const chooses = canEverywhere('customers.follow_up');
  const sends = canEverywhere('campaigns.manage');
  const [view, setView] = useState<'customers' | 'campaigns'>(chooses ? 'customers' : 'campaigns');
  const [audience, setAudience] = useState<Audience>({ lastVisitFrom: 180, skipBooked: true });
  if (!isOn('campaigns')) return <Empty>الميزة دي مقفولة من الإعدادات.</Empty>;
  return (
    <Page title="التسويق والمتابعة" note="اختار مين، وبعدين كلمهم أو ابعتلهم رسالة أو عرض">
      {chooses && sends && (
        <Tabs
          label="القسم"
          value={view}
          onChange={setView}
          options={[
            ['customers', 'اختيار العملاء'],
            ['campaigns', 'الحملات'],
          ]}
        />
      )}
      {view === 'customers' ? (
        <ChooseCustomers
          audience={audience}
          setAudience={setAudience}
          onCampaign={() => setView('campaigns')}
        />
      ) : (
        <Campaigns
          onOpen={
            chooses
              ? (chosen) => {
                  setAudience(chosen);
                  setView('customers');
                }
              : undefined
          }
        />
      )}
    </Page>
  );
}
