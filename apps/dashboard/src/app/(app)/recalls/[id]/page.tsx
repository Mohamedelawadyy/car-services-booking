'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { api } from '@/lib/api';
import { formatDate, formatDay, formatPhone } from '@/lib/format';
import type { FullRecall } from '@/lib/types';
import { useApi } from '@/lib/use-api';
import { Act, Code, Empty, Loaded, Page, Tag } from '@/ui/kit';
import { recallCars, recallState } from '../recall-text';

type Car = FullRecall['vehicles'][number];

const stateOf = (car: Car) =>
  car.fixedAt
    ? ([`اتصلحت ${formatDate(car.fixedAt)}`, 'good'] as const)
    : car.bookedFor
      ? ([`حاجز ${formatDay(car.bookedFor)}`, 'info'] as const)
      : car.told
        ? (['اتبلغ ولسه ما حجزش', 'warn'] as const)
        : (['لسه ما اتبلغش', 'bad'] as const);

export default function RecallPage() {
  const { id } = useParams<{ id: string }>();
  const from = useApi<FullRecall>(`/recalls/${id}`);
  return (
    <Loaded from={from}>
      {(recall) => (
        <Page
          title={recall.titleAr}
          note={recallCars(recall)}
          actions={
            <>
              <Tag of={recallState(recall)} />
              <Act
                className="btn o"
                confirm={
                  recall.active
                    ? 'الاستدعاء هيختفي من عند العملاء.'
                    : 'الاستدعاء هيرجع يظهر للعملاء اللي لسه ما اتصلحتش عربياتهم.'
                }
                run={async () => {
                  await from.mutate(
                    api.put<FullRecall>(`/recalls/${id}/active`, { active: !recall.active }),
                    { revalidate: false },
                  );
                }}
              >
                {recall.active ? 'اقفله' : 'افتحه تاني'}
              </Act>
            </>
          }
        >
          <section className="card">
            <p>{recall.bodyAr}</p>
          </section>
          <section className="card list">
            {recall.vehicles.length ? (
              <table>
                <thead>
                  <tr>
                    <th>العربية</th>
                    <th>الشاسيه</th>
                    <th>العميل</th>
                    <th>الحالة</th>
                  </tr>
                </thead>
                <tbody>
                  {recall.vehicles.map((car) => (
                    <tr key={car.id}>
                      <td>
                        {car.model} {car.year}
                        <div className="mute small">
                          <Code>{car.plate}</Code>
                        </div>
                      </td>
                      <td>
                        <Code>{car.chassisNumber}</Code>
                      </td>
                      <td>
                        {car.customer ? (
                          <>
                            <Link href={`/customers/${car.customer.id}`}>
                              {car.customer.name ?? 'من غير اسم'}
                            </Link>
                            {car.customer.phone && (
                              <div className="small">
                                <a href={`tel:${car.customer.phone}`}>
                                  <Code>{formatPhone(car.customer.phone)}</Code>
                                </a>
                              </div>
                            )}
                          </>
                        ) : (
                          <span className="mute">مالهاش مالك مسجل</span>
                        )}
                      </td>
                      <td>
                        <Tag of={stateOf(car)} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <Empty>مفيش عربية مسجلة ينطبق عليها.</Empty>
            )}
          </section>
        </Page>
      )}
    </Loaded>
  );
}
