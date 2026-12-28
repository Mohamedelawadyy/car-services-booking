'use client';

import { useState } from 'react';
import { query } from '@/lib/api';
import { localDay } from '@/lib/format';
import { useSession } from '@/lib/session-context';
import type { InvoiceSummary } from '@/lib/types';
import { useApi } from '@/lib/use-api';
import { BranchSelect } from '@/ui/branch-select';
import { InvoiceTable } from '@/ui/invoice-table';
import { Check, Field, Loaded, Money, Page } from '@/ui/kit';

/** The most that the API answers with. */
const MOST = 200;

export default function Invoices() {
  const { branch } = useSession();
  const [from, setFrom] = useState(() => `${localDay().slice(0, 8)}01`);
  const [to, setTo] = useState(() => localDay());
  const [openOnly, setOpenOnly] = useState(false);
  const invoices = useApi<InvoiceSummary[]>(`/invoices${query({ branchId: branch.id, from, to })}`);
  return (
    <Page title="الفواتير" actions={<BranchSelect needs="invoices.view" />}>
      <div className="card row" style={{ alignItems: 'end' }}>
        <Field
          label="من"
          type="date"
          value={from}
          max={to}
          onChange={(e) => setFrom(e.target.value)}
        />
        <Field
          label="لحد"
          type="date"
          value={to}
          min={from}
          onChange={(e) => setTo(e.target.value)}
        />
        <Check
          label="اللي لسه ما اتقفلتش بس"
          checked={openOnly}
          onChange={(e) => setOpenOnly(e.target.checked)}
        />
      </div>
      <Loaded from={invoices}>
        {(all) => {
          const list = openOnly ? all.filter((i) => i.balance !== 0) : all;
          return (
            <>
              <div className="row" style={{ gap: 36 }}>
                <span>
                  عدد الفواتير <b className="n">{list.length}</b>
                </span>
                <span>
                  الإجمالي{' '}
                  <b>
                    <Money value={list.reduce((sum, i) => sum + i.total - i.credited, 0)} />
                  </b>
                </span>
                <span>
                  لسه ما اتحصلش{' '}
                  <b>
                    <Money value={list.reduce((sum, i) => sum + Math.max(i.balance, 0), 0)} />
                  </b>
                </span>
              </div>
              {all.length === MOST && (
                <p className="error">
                  دي آخر {MOST} فاتورة في الفترة. قصر الفترة عشان تشوف الباقي.
                </p>
              )}
              <section className="card list">
                <InvoiceTable list={list} />
              </section>
            </>
          );
        }}
      </Loaded>
    </Page>
  );
}
