import type { ReactNode } from 'react';
import { readBrand } from '@/lib/brand';
import { Shell } from '@/ui/shell';

export default async function Layout({ children }: { children: ReactNode }) {
  const { name } = await readBrand();
  return <Shell brandName={name.ar}>{children}</Shell>;
}
