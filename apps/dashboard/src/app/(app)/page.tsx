'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { pagesFor } from '@/lib/pages';
import { useSession } from '@/lib/session-context';

/** Everyone starts at the first page of their own menu. */
export default function Start() {
  const router = useRouter();
  const first = pagesFor(useSession().me)[0]?.path;
  useEffect(() => {
    if (first) router.replace(first);
  }, [first, router]);
  return first ? null : <p className="empty">لسه ما اتحددلكش دور. كلم المدير.</p>;
}
