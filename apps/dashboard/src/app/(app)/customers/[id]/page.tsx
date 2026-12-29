'use client';

import { useParams } from 'next/navigation';
import { useState } from 'react';
import { api, query } from '@/lib/api';
import { formatPhone } from '@/lib/format';
import { useSession } from '@/lib/session-context';
import type { Customer, InvoiceSummary } from '@/lib/types';
import { useApi } from '@/lib/use-api';
import { AddVehicleDialog } from '@/ui/customer-picker';
import { InvoiceTable } from '@/ui/invoice-table';
import { Act, Code, Empty, Facts, Loaded, Page, Tabs, Tag } from '@/ui/kit';
import { NewTicket } from '@/ui/new-ticket';
import { Car } from './car';

export default function CustomerPage() {
  const { id } = useParams<{ id: string }>();
  const { canSomewhere, isOn } = useSession();
  const customer = useApi<Customer>(`/customers/${id}`);
  const invoices = useApi<InvoiceSummary[]>(
    canSomewhere('invoices.view') ? `/invoices${query({ customerId: id })}` : null,
  );
  const [vehicleId, setVehicleId] = useState('');
  const [dialog, setDialog] = useState<'car' | 'ticket' | null>(null);
  return (
    <Loaded from={customer}>
      {(c) => {
        const vehicle = c.vehicles.find((v) => v.id === vehicleId) ?? c.vehicles[0];
        return (
          <Page
            title={c.name ?? 'عميل'}
            note="ملف العميل"
            actions={
              <>
                {canSomewhere('tickets.open') && (
                  <button type="button" className="btn o" onClick={() => setDialog('ticket')}>
                    سجل شكوى
                  </button>
                )}
                {canSomewhere('bookings.manage') && (
                  <button type="button" className="btn o" onClick={() => setDialog('car')}>
                    عربية جديدة
                  </button>
                )}
              </>
            }
          >
            <section className="card">
              <Facts
                of={[
                  [
                    'الموبايل',
                    c.phone && (
                      <span className="row">
                        <Code>{formatPhone(c.phone)}</Code>
                        <Tag
                          of={c.phoneVerified ? ['متأكد', 'good'] : ['لسه ما اتأكدش', 'quiet']}
                        />
                      </span>
                    ),
                  ],
                  [
                    'الإيميل',
                    c.email && (
                      <span className="row">
                        <bdi>{c.email}</bdi>
                        <Tag
                          of={c.emailVerified ? ['متأكد', 'good'] : ['لسه ما اتأكدش', 'quiet']}
                        />
                      </span>
                    ),
                  ],
                  [
                    'العروض',
                    isOn('campaigns') && (
                      <span className="row">
                        <Tag
                          of={c.marketing ? ['موافق يستقبلها', 'good'] : ['ما وافقش', 'quiet']}
                        />
                        {canSomewhere('bookings.manage') && (
                          <Act
                            className="link"
                            confirm={
                              c.marketing
                                ? 'العميل طلب يوقف العروض؟'
                                : 'العميل قالك إنه موافق يستقبل عروض؟ اسمك هيتسجل مع الموافقة.'
                            }
                            run={async () => {
                              await customer.mutate(
                                api.put<Customer>(`/customers/${c.id}/marketing`, {
                                  agreed: !c.marketing,
                                }),
                                { revalidate: false },
                              );
                            }}
                          >
                            {c.marketing ? 'وقفها' : 'سجل موافقته'}
                          </Act>
                        )}
                      </span>
                    ),
                  ],
                ]}
              />
            </section>
            {c.vehicles.length > 1 && vehicle && (
              <Tabs
                label="العربيات"
                value={vehicle.id}
                onChange={setVehicleId}
                options={c.vehicles.map((v) => [v.id, `${v.model.name} ${v.year}، ${v.plate}`])}
              />
            )}
            {vehicle ? (
              <Car key={vehicle.id} vehicle={vehicle} onChanged={() => void customer.mutate()} />
            ) : (
              <Empty>العميل ده لسه ما سجلش عربية.</Empty>
            )}
            {canSomewhere('invoices.view') && (
              <section className="card list">
                <h2 style={{ padding: 12 }}>فواتير العميل</h2>
                <Loaded from={invoices}>{(list) => <InvoiceTable list={list} />}</Loaded>
              </section>
            )}
            {dialog === 'car' && (
              <AddVehicleDialog
                customerId={c.id}
                onClose={() => setDialog(null)}
                onAdded={() => void customer.mutate()}
              />
            )}
            {dialog === 'ticket' && <NewTicket customer={c} onClose={() => setDialog(null)} />}
          </Page>
        );
      }}
    </Loaded>
  );
}
