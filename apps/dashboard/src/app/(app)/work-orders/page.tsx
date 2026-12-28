'use client';

import Link from 'next/link';
import { query } from '@/lib/api';
import { formatTime } from '@/lib/format';
import { useSession } from '@/lib/session-context';
import { bookingStatus } from '@/lib/texts';
import type { WorkOrder } from '@/lib/types';
import { useApi } from '@/lib/use-api';
import { BranchSelect } from '@/ui/branch-select';
import { Code, Empty, Loaded, Page, Tag } from '@/ui/kit';

export default function WorkOrders() {
  const { branch, can } = useSession();
  const seesAll = can('work_orders.view');
  const orders = useApi<WorkOrder[]>(`/work-orders${query({ branchId: branch.id })}`, 30_000);
  return (
    <Page
      title={seesAll ? 'أوامر الشغل' : 'العربيات اللي عليا'}
      note="العربيات اللي جوه المركز دلوقتي"
      actions={<BranchSelect needs={seesAll ? 'work_orders.view' : 'work_orders.update'} />}
    >
      <Loaded from={orders}>
        {(list) =>
          list.length ? (
            <div className="cards">
              {list.map((order) => (
                <Link key={order.id} href={`/work-orders/${order.id}`} className="card">
                  <div className="row sp">
                    <h2>
                      {order.vehicle.model.name} {order.vehicle.year}
                    </h2>
                    <Tag of={bookingStatus[order.status]} />
                  </div>
                  <div>
                    <Code>{order.vehicle.plate}</Code>
                  </div>
                  <div>{order.items.map((i) => i.nameAr).join('، ')}</div>
                  <div className="mute">
                    رقم {order.number}، وصلت {formatTime(order.arrivedAt)}
                    {order.customer && `، ${order.customer.name}`}
                  </div>
                  <div className="mute">
                    {order.technician ? `الفني: ${order.technician.name}` : 'لسه مفيش فني'}
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <Empty>{seesAll ? 'مفيش عربيات جوه المركز.' : 'مفيش عربيات متسلمة ليك دلوقتي.'}</Empty>
          )
        }
      </Loaded>
    </Page>
  );
}
