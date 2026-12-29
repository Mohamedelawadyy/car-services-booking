'use client';

import { useSWRConfig } from 'swr';
import { api } from '@/lib/api';
import { featureText } from '@/lib/texts';
import type { Business, Feature } from '@/lib/types';
import { useApi } from '@/lib/use-api';
import { Form, Loaded, NumberField, useToast } from '@/ui/kit';

const FEATURES = Object.keys(featureText) as Feature[];

/** Each center chooses which parts of the system it works with. */
export function Extras() {
  const toast = useToast();
  const { mutate } = useSWRConfig();
  const business = useApi<Business>('/settings/business');
  return (
    <Loaded from={business}>
      {(b) => (
        <section className="card">
          <Form
            submit="حفظ"
            onSubmit={async (fields) => {
              await business.mutate(
                api.patch<Business>('/settings/business', {
                  features: FEATURES.filter((f) => fields.checked(f)),
                  followUpDays: fields.number('days'),
                }),
                { revalidate: false },
              );
              // The menu follows at once.
              await mutate('/staff/auth/me');
              toast('اتحفظ.');
            }}
          >
            <p className="mute">
              شغل اللي محتاجه بس. لو قفلت حاجة، اللي اتسجل بيها قبل كده بيفضل موجود.
            </p>
            {FEATURES.map((feature) => {
              const [title, text] = featureText[feature];
              return (
                <label key={feature} className="check option">
                  <input
                    type="checkbox"
                    name={feature}
                    defaultChecked={b.features.includes(feature)}
                  />
                  <span>
                    <b>{title}</b>
                    <span className="mute">{text}</span>
                  </span>
                </label>
              );
            })}
            <div style={{ maxWidth: 320 }}>
              <NumberField
                label="نفكره بالشغل المرفوض بعد كام يوم"
                name="days"
                defaultValue={b.followUpDays}
                required
              />
            </div>
          </Form>
        </section>
      )}
    </Loaded>
  );
}
