'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { api, query } from '@/lib/api';
import { formatPhone, formatTime } from '@/lib/format';
import { useSession } from '@/lib/session-context';
import { approval, bookingStatus, itemKind } from '@/lib/texts';
import type { Person, Photo, WorkOrder } from '@/lib/types';
import { useApi } from '@/lib/use-api';
import {
  Act,
  Area,
  Code,
  Dialog,
  Facts,
  Field,
  Form,
  Loaded,
  Money,
  Page,
  Select,
  Tag,
  useToast,
  messageOf,
} from '@/ui/kit';
import { PhotoButton } from '@/ui/photo-button';
import { AddItem } from './add-item';
import { CheckIn } from './check-in';
import { Desk } from './desk';

/** What the page's parts share. Every change answers with the whole order. */
export interface OrderProps {
  order: WorkOrder;
  update: (change: Promise<WorkOrder>) => Promise<void>;
}

export default function WorkOrderPage() {
  const { id } = useParams<{ id: string }>();
  const from = useApi<WorkOrder>(`/work-orders/${id}`, 20_000);
  const update: OrderProps['update'] = async (change) => {
    await from.mutate(await change, { revalidate: false });
  };
  return <Loaded from={from}>{(order) => <Order order={order} update={update} />}</Loaded>;
}

const STEPS = ['العربية وصلت', 'تحت الصيانة', 'موافقة العميل', 'جاهزة', 'اتسلمت'];
const stepOf: Partial<Record<WorkOrder['status'], number>> = {
  ARRIVED: 0,
  IN_SERVICE: 1,
  AWAITING_APPROVAL: 2,
  READY: 3,
  DELIVERED: 4,
};

function Order({ order, update }: OrderProps) {
  const { me, isOn } = useSession();
  const [adding, setAdding] = useState(false);
  const can = (permission: Parameters<ReturnType<typeof useSession>['can']>[0]) =>
    me.access.some(
      (a) =>
        (a.branchId === null || a.branchId === order.branch.id) &&
        a.permissions.includes(permission),
    );
  const open = order.status !== 'DELIVERED';
  const works = can('work_orders.update') && open;
  const desk = works && can('work_orders.view');
  const path = `/work-orders/${order.id}`;
  const step = stepOf[order.status] ?? 0;
  const { vehicle } = order;
  const pending = order.items.some((i) => i.approval === 'PENDING');

  return (
    <Page
      title={`أمر شغل ${order.number}`}
      note={`${vehicle.model.make} ${vehicle.model.name} ${vehicle.year}، ${order.branch.nameAr}`}
      actions={
        <>
          <Tag of={bookingStatus[order.status]} />
          {works && order.status === 'ARRIVED' && (
            <Act
              disabled={isOn('check_in') && !order.inspection}
              run={() => update(api.post(`${path}/start`))}
            >
              ابدأ الشغل
            </Act>
          )}
          {works && (order.status === 'IN_SERVICE' || order.status === 'AWAITING_APPROVAL') && (
            <Act disabled={pending} run={() => update(api.post(`${path}/ready`))}>
              الشغل خلص
            </Act>
          )}
        </>
      }
    >
      <ol className="card steps">
        {STEPS.map((text, index) => (
          <li
            key={text}
            className={index < step || order.status === 'DELIVERED' ? 'done' : undefined}
            aria-current={index === step ? 'step' : undefined}
          >
            {text}
          </li>
        ))}
      </ol>
      <div className="cols">
        <div className="stack">
          {order.recalls.map((recall) => (
            <section key={recall.id} className="card alert row sp">
              <div>
                <h2>استدعاء من الشركة: {recall.titleAr}</h2>
                <p>{recall.bodyAr}</p>
              </div>
              {works && !order.invoice && (
                <Act
                  confirm="الإصلاح ده اتعمل؟ هيتسجل في تاريخ العربية من غير تكلفة على العميل."
                  run={() => update(api.post(`${path}/recalls/${recall.id}`))}
                >
                  الإصلاح اتعمل
                </Act>
              )}
            </section>
          ))}
          <CheckIn order={order} update={update} works={works} desk={desk} />
          <section className="card list">
            <div className="row sp" style={{ padding: '10px 12px' }}>
              <h2>البنود</h2>
              {works && !order.invoice && (
                <button type="button" className="btn o" onClick={() => setAdding(true)}>
                  إضافة قطعة أو خدمة
                </button>
              )}
            </div>
            <Items order={order} update={update} desk={desk} works={works} />
          </section>
          <Photos order={order} update={update} works={works} />
          <section className="card stack">
            <h2>ملاحظات الفني</h2>
            {works ? (
              <Form
                key={order.notes}
                submit="حفظ الملاحظات"
                onSubmit={(fields) =>
                  update(api.put(`${path}/notes`, { notes: fields.text('notes') }))
                }
              >
                <Area
                  label="للموظفين بس، العميل مش بيشوفها"
                  name="notes"
                  defaultValue={order.notes}
                />
              </Form>
            ) : (
              <p>{order.notes || <span className="mute">مفيش ملاحظات.</span>}</p>
            )}
          </section>
        </div>
        <aside className="stack">
          <section className="card stack">
            <h2>العربية</h2>
            <Facts
              of={[
                [
                  'العميل',
                  order.customer && (
                    <Link href={`/customers/${order.customer.id}`}>{order.customer.name}</Link>
                  ),
                ],
                [
                  'الموبايل',
                  order.customer?.phone && <Code>{formatPhone(order.customer.phone)}</Code>,
                ],
                ['اللوحة', <Code key="plate">{vehicle.plate}</Code>],
                ['الشاسيه', <Code key="chassis">{vehicle.chassisNumber}</Code>],
                ['الموتور', <Code key="engine">{vehicle.engineNumber ?? 'مش مسجل'}</Code>],
                [
                  'العداد',
                  order.odometer !== null && `${order.odometer.toLocaleString('en-US')} كم`,
                ],
                ['وصلت', formatTime(order.arrivedAt)],
              ]}
            />
            {open && can('vehicles.change_identity') && (
              <ChangeEngine order={order} update={update} />
            )}
            {desk ? (
              <Technician order={order} update={update} />
            ) : (
              <Facts of={[['الفني', order.technician?.name ?? 'لسه مفيش']]} />
            )}
          </section>
          <Desk order={order} update={update} can={can} />
        </aside>
      </div>
      {adding && <AddItem order={order} update={update} onClose={() => setAdding(false)} />}
    </Page>
  );
}

function Items({ order, update, desk, works }: OrderProps & { desk: boolean; works: boolean }) {
  const { can, isOn } = useSession();
  const path = `/work-orders/${order.id}`;
  const decide = (itemId: string, approve: boolean) =>
    update(api.post(`${path}/decisions`, { decisions: [{ itemId, approve }] }));
  return (
    <table>
      <thead>
        <tr>
          <th>البند</th>
          <th>الكمية</th>
          <th>السعر</th>
          <th>العميل</th>
          <th aria-label="إجراءات" />
        </tr>
      </thead>
      <tbody>
        {order.items.map((item) => (
          <tr key={item.id} className={item.approval === 'REJECTED' ? 'off' : undefined}>
            <td>
              <b className="struck">{item.nameAr}</b>
              <div className="mute small">
                {itemKind[item.kind]}
                {item.warrantyDays > 0 && `، ضمان ${warrantyText(item.warrantyDays)}`}
                {item.kind === 'PART' &&
                  item.approval !== 'REJECTED' &&
                  item.approval !== 'PENDING' &&
                  `، ${item.issued >= item.quantity ? 'اتصرفت من المخزن' : item.reserved > 0 ? 'محجوزة في المخزن' : 'مستنية المخزن'}`}
              </div>
              {item.reason && <div className="small">{item.reason}</div>}
              <PhotoStrip order={order} update={update} photos={item.photos} works={works} small />
              {works && isOn('item_photos') && item.approval === 'PENDING' && (
                <PhotoButton
                  className="link small"
                  path={`${path}/photos`}
                  fields={{ itemId: item.id }}
                  onDone={update}
                >
                  {item.photos.length ? 'صورة كمان' : 'صور القطعة للعميل'}
                </PhotoButton>
              )}
            </td>
            <td className="n">{item.quantity}</td>
            <td>
              <Money value={item.total} />
            </td>
            <td>
              <Tag of={approval[item.approval]} />
            </td>
            <td>
              <div className="row">
                {desk && item.approval === 'PENDING' && (
                  <>
                    <Act
                      className="btn s"
                      confirm={`العميل وافق في التليفون على "${item.nameAr}"؟ اسمك هيتسجل مع الموافقة.`}
                      run={() => decide(item.id, true)}
                    >
                      وافق
                    </Act>
                    <Act
                      className="btn o s"
                      confirm={`العميل رفض في التليفون "${item.nameAr}"؟`}
                      run={() => decide(item.id, false)}
                    >
                      رفض
                    </Act>
                  </>
                )}
                {item.issued > 0 && !order.invoice && can('stock.move') && (
                  <ReturnPart order={order} update={update} item={item} />
                )}
                {!order.invoice &&
                  item.issued === 0 &&
                  (item.approval === 'PENDING' ? works : desk) && (
                    <Act
                      className="btn o s danger"
                      confirm={`"${item.nameAr}" هيتشال من أمر الشغل.`}
                      run={() => update(api.delete<WorkOrder>(`${path}/items/${item.id}`))}
                    >
                      شيل
                    </Act>
                  )}
              </div>
            </td>
          </tr>
        ))}
      </tbody>
      <tfoot>
        {order.offer && (
          <tr>
            <td colSpan={2}>
              خصم عرض {order.offer.titleAr} ({order.offer.percent}%)
            </td>
            <td colSpan={3}>
              <Money value={-order.offer.discount} />
            </td>
          </tr>
        )}
        <tr>
          <td colSpan={2}>
            <b>إجمالي اللي اتوافق عليه</b>
          </td>
          <td colSpan={3}>
            <b>
              <Money value={order.total} />
            </b>
          </td>
        </tr>
      </tfoot>
    </table>
  );
}

const warrantyText = (days: number) =>
  days % 365 === 0 && days / 365 === 1
    ? 'سنة'
    : days % 30 === 0
      ? `${days / 30} شهور`
      : `${days} يوم`;

function ReturnPart({ order, update, item }: OrderProps & { item: WorkOrder['items'][number] }) {
  const [asking, setAsking] = useState(false);
  return (
    <>
      <button type="button" className="btn o s" onClick={() => setAsking(true)}>
        رجعها المخزن
      </button>
      {asking && (
        <Dialog title={`ترجيع ${item.nameAr} (${item.issued})`} onClose={() => setAsking(false)}>
          <Form
            submit="رجع القطعة"
            onSubmit={async (fields) => {
              await api.post(`/stock/requests/${item.id}/return`, {
                reason: fields.text('reason'),
              });
              await update(api.get(`/work-orders/${order.id}`));
              setAsking(false);
            }}
          >
            <Field label="السبب" name="reason" minLength={3} required />
          </Form>
        </Dialog>
      )}
    </>
  );
}

/** Photos that open in full. A wrong one can be taken off. */
export function PhotoStrip({
  order,
  update,
  photos,
  works,
  small,
}: OrderProps & { photos: Photo[]; works: boolean; small?: boolean }) {
  if (photos.length === 0) return null;
  return (
    <div className={small ? 'photos few' : 'photos'}>
      {photos.map((photo) => {
        const path = `/work-orders/${order.id}/photos/${photo.id}`;
        return (
          <div key={photo.id}>
            <a href={`/api${path}`} target="_blank">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/api${path}`} alt={photo.caption || 'صورة من الصيانة'} loading="lazy" />
            </a>
            <span className="small">{photo.caption}</span>
            {works && (
              <Act
                className="link small"
                confirm="الصورة هتتشال من عند العميل كمان."
                run={() => update(api.delete<WorkOrder>(path))}
              >
                شيلها
              </Act>
            )}
          </div>
        );
      })}
    </div>
  );
}

function Photos({ order, update, works }: OrderProps & { works: boolean }) {
  const [caption, setCaption] = useState('');
  return (
    <section className="card stack">
      <h2>صور الزيارة</h2>
      {order.photos.length === 0 && (
        <p className="mute">مفيش صور. صورة القطعة التالفة بتساعد العميل يوافق.</p>
      )}
      <PhotoStrip order={order} update={update} photos={order.photos} works={works} />
      {works && (
        <div className="row" style={{ alignItems: 'end' }}>
          <Field
            label="وصف الصورة (العميل بيشوفه)"
            value={caption}
            maxLength={200}
            onChange={(event) => setCaption(event.target.value)}
          />
          <PhotoButton<WorkOrder>
            className="btn o"
            path={`/work-orders/${order.id}/photos`}
            fields={{ caption }}
            onDone={async (change) => {
              await update(change);
              setCaption('');
            }}
          >
            إضافة صورة
          </PhotoButton>
        </div>
      )}
    </section>
  );
}

function Technician({ order, update }: OrderProps) {
  const toast = useToast();
  const people = useApi<Person[]>(
    `/work-orders/technicians${query({ branchId: order.branch.id })}`,
  );
  return (
    <Select
      label="الفني"
      empty="لسه مفيش"
      value={order.technician?.id ?? ''}
      options={(people.data ?? (order.technician ? [order.technician] : [])).map((p) => [
        p.id,
        p.name,
      ])}
      onChange={(event) => {
        update(
          api.put(`/work-orders/${order.id}/technician`, {
            technicianId: event.target.value || null,
          }),
        ).catch((error: unknown) => toast(messageOf(error), true));
      }}
    />
  );
}

function ChangeEngine({ order, update }: OrderProps) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <button type="button" className="btn o s" onClick={() => setOpen(true)}>
        غيرنا الموتور
      </button>
      {open && (
        <Dialog title="موتور جديد للعربية" onClose={() => setOpen(false)}>
          <p>
            الموتور القديم <Code>{order.vehicle.engineNumber}</Code> وصياناته هتفضل في تاريخ
            العربية.
          </p>
          <Form
            submit="سجل الموتور الجديد"
            onSubmit={async (fields) => {
              await update(
                api.post(`/work-orders/${order.id}/engine`, {
                  engineNumber: fields.text('engine'),
                }),
              );
              setOpen(false);
            }}
          >
            <Field
              label="رقم الموتور الجديد"
              name="engine"
              className="ltr"
              autoComplete="off"
              required
            />
          </Form>
        </Dialog>
      )}
    </div>
  );
}
