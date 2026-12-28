'use client';

import { useState } from 'react';
import { allows, useSession } from '@/lib/session-context';
import type { Warehouse } from '@/lib/types';
import { useApi } from '@/lib/use-api';
import { Loaded, Page, Tabs } from '@/ui/kit';
import { PartForm } from './part-form';
import { Purchases } from './purchases';
import { ReceiveDialog, TransferDialog } from './moves';
import { Requests } from './requests';
import { StockList } from './stock-list';

type View = 'stock' | 'requests' | 'purchases';

/** The main warehouse belongs to no branch: only people of every branch run it. */
export const allowsIn = (
  session: ReturnType<typeof useSession>,
  warehouse: Warehouse,
  permission: Parameters<typeof allows>[1],
): boolean =>
  warehouse.branchId
    ? allows(session.me, permission, warehouse.branchId)
    : session.me.access.some((a) => a.branchId === null && a.permissions.includes(permission));

export default function Stock() {
  const warehouses = useApi<Warehouse[]>('/stock/warehouses');
  return <Loaded from={warehouses}>{(list) => <Warehouses list={list} />}</Loaded>;
}

function Warehouses({ list }: { list: Warehouse[] }) {
  const session = useSession();
  const { branch } = session;
  const [chosenId, setChosenId] = useState(
    () => (list.find((w) => w.branchId === branch.id) ?? list[0])?.id ?? '',
  );
  const [view, setView] = useState<View>('stock');
  const [dialog, setDialog] = useState<'receive' | 'transfer' | 'part' | null>(null);
  // Bumped after a change, so that the open list reads again.
  const [version, setVersion] = useState(0);
  const warehouse = list.find((w) => w.id === chosenId);
  if (!warehouse) return <p className="empty">مفيش مخزن متاح ليك.</p>;
  const can = (permission: Parameters<typeof allows>[1]) =>
    allowsIn(session, warehouse, permission);
  const done = () => {
    setDialog(null);
    setVersion(version + 1);
  };
  return (
    <Page
      title="المخزن"
      note={can('stock.view_cost') ? undefined : 'أسعار الجملة مش ظاهرة لدورك'}
      actions={
        <>
          <select
            className="in"
            aria-label="المخزن"
            value={warehouse.id}
            onChange={(event) => setChosenId(event.target.value)}
          >
            {list.map((w) => (
              <option key={w.id} value={w.id}>
                {w.nameAr}
              </option>
            ))}
          </select>
          {session.canSomewhere('catalog.manage') && (
            <button type="button" className="btn o" onClick={() => setDialog('part')}>
              قطعة جديدة
            </button>
          )}
          {session.canSomewhere('stock.move') && list.length > 1 && (
            <button type="button" className="btn o" onClick={() => setDialog('transfer')}>
              تحويل بين المخازن
            </button>
          )}
          {can('stock.move') && (
            <button type="button" className="btn" onClick={() => setDialog('receive')}>
              استلام بضاعة
            </button>
          )}
        </>
      }
    >
      <Tabs
        label="المخزن"
        value={view}
        onChange={setView}
        options={[
          ['stock', 'القطع'],
          ['requests', 'طلبات الفنيين'],
          ['purchases', 'البضاعة المستلمة'],
        ]}
      />
      {view === 'stock' && <StockList key={version} warehouse={warehouse} can={can} />}
      {view === 'requests' && (
        <Requests key={version} warehouse={warehouse} canMove={can('stock.move')} />
      )}
      {view === 'purchases' && (
        <Purchases key={version} warehouse={warehouse} seesCost={can('stock.view_cost')} />
      )}
      {dialog === 'receive' && (
        <ReceiveDialog
          warehouse={warehouse}
          seesCost={can('stock.view_cost')}
          onClose={() => setDialog(null)}
          onDone={done}
        />
      )}
      {dialog === 'transfer' && (
        <TransferDialog
          list={list}
          from={warehouse}
          onClose={() => setDialog(null)}
          onDone={done}
        />
      )}
      {dialog === 'part' && <PartForm onClose={() => setDialog(null)} onDone={done} />}
    </Page>
  );
}
