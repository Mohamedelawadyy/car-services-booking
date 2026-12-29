'use client';

import { api } from '@/lib/api';
import { describeAudience } from '@/lib/audience';
import { formatDate, formatNumber } from '@/lib/format';
import { campaignStatus } from '@/lib/texts';
import type { Audience, Campaign } from '@/lib/types';
import { useApi } from '@/lib/use-api';
import { Act, Empty, Facts, Loaded, Money, Tag, useToast } from '@/ui/kit';
import { useNames } from './names';

/** What was sent, to whom, and what came of it. */
export function Campaigns({ onOpen }: { onOpen?: (audience: Audience) => void }) {
  const toast = useToast();
  const campaigns = useApi<Campaign[]>('/campaigns', 60_000);
  const names = useNames();
  const reload = () => campaigns.mutate();
  return (
    <Loaded from={campaigns}>
      {(list) =>
        list.length ? (
          <div className="stack">
            {list.map((c) => {
              const who = describeAudience(c.audience, names);
              const path = `/campaigns/${c.id}`;
              return (
                <section key={c.id} className="card stack">
                  <div className="row sp">
                    <h2>{c.name}</h2>
                    <Tag of={campaignStatus[c.status]} />
                  </div>
                  <div>
                    <b>{c.titleAr}</b>
                    <p>{c.bodyAr}</p>
                  </div>
                  <Facts
                    of={[
                      ['لمين', who.length ? who.join('، ') : 'كل العملاء'],
                      ['الخدمة', c.service?.nameAr],
                      [
                        'الخصم',
                        c.offerPercent && `${c.offerPercent}% على الحجز خلال ${c.offerDays} يوم`,
                      ],
                      [
                        'بتتكرر',
                        c.repeats ? `لوحدها، ونفس العميل توصله تاني بعد ${c.repeatDays} يوم` : null,
                      ],
                      ['اتبعتت', c.startedAt && formatDate(c.startedAt)],
                      ['عملها', c.createdBy],
                    ]}
                  />
                  {c.status !== 'DRAFT' && (
                    <div className="figures">
                      <Figure name="وصلت لـ" value={formatNumber(c.results.sent)} />
                      <Figure name="شافوها" value={formatNumber(c.results.read)} />
                      <Figure name="حجزوا خلال شهر" value={formatNumber(c.results.booked)} />
                      <Figure name="فواتيرهم" value={<Money value={c.results.revenue} />} />
                      {c.offerPercent && (
                        <Figure name="استخدموا الخصم" value={formatNumber(c.results.offersUsed)} />
                      )}
                    </div>
                  )}
                  <div className="row">
                    {c.status === 'DRAFT' && (
                      <Act
                        confirm={
                          c.repeats
                            ? 'هتتبعت دلوقتي للي تنطبق عليهم الشروط، وبعد كده لأي حد جديد لحد ما توقفها. تبدأ؟'
                            : 'الرسالة هتوصل العملاء على طول، وما ينفعش ترجع فيها. تتبعت؟'
                        }
                        run={async () => {
                          const { sent } = await api.post<{ sent: number }>(`${path}/start`);
                          toast(`وصلت لـ ${sent} عميل.`);
                          await reload();
                        }}
                      >
                        ابعت
                      </Act>
                    )}
                    {c.status === 'RUNNING' && (
                      <Act
                        className="btn o"
                        confirm="مش هتتبعت لحد تاني. الخصومات اللي راحت للعملاء هتفضل صالحة."
                        run={async () => {
                          await api.post(`${path}/stop`);
                          await reload();
                        }}
                      >
                        وقفها
                      </Act>
                    )}
                    {onOpen && (
                      <button type="button" className="btn o" onClick={() => onOpen(c.audience)}>
                        شوف القايمة دلوقتي
                      </button>
                    )}
                    {c.status === 'DRAFT' && (
                      <Act
                        className="btn o danger"
                        confirm="المسودة هتتمسح."
                        run={async () => {
                          await api.delete(path);
                          await reload();
                        }}
                      >
                        امسح
                      </Act>
                    )}
                  </div>
                </section>
              );
            })}
          </div>
        ) : (
          <Empty>لسه مفيش حملات. اختار عملاء الأول، وبعدين اعمل حملة للقايمة.</Empty>
        )
      }
    </Loaded>
  );
}

const Figure = ({ name, value }: { name: string; value: React.ReactNode }) => (
  <div>
    <div className="mute">{name}</div>
    <div className="figure n">{value}</div>
  </div>
);
