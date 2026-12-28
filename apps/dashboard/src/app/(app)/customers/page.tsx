'use client';

import { useRouter } from 'next/navigation';
import { useSession } from '@/lib/session-context';
import { CustomerPicker } from '@/ui/customer-picker';
import { Page } from '@/ui/kit';

export default function Customers() {
  const router = useRouter();
  const { canSomewhere } = useSession();
  return (
    <Page
      title="العملاء والعربيات"
      note="ابحث بالاسم أو الموبايل أو رقم اللوحة أو الشاسيه أو الموتور"
    >
      <section className="card">
        <CustomerPicker
          canCreate={canSomewhere('bookings.manage')}
          onPick={(customer) => router.push(`/customers/${customer.id}`)}
        />
      </section>
    </Page>
  );
}
