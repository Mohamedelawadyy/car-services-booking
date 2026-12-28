import type { Metadata, Viewport } from 'next';
import type { CSSProperties, ReactNode } from 'react';
import { inkOn, readBrand } from '@/lib/brand';
import './globals.css';

// The buyer's files are read when the server runs, not when it is built, so
// one build serves every buyer.
export const dynamic = 'force-dynamic';

/** Every page renders its own title. */
export const metadata: Metadata = { icons: '/brand/logo.png', robots: 'noindex' };

export const viewport: Viewport = { width: 'device-width', initialScale: 1 };

export default async function RootLayout({ children }: { children: ReactNode }) {
  const { colors, radius } = await readBrand();
  const style = {
    '--p': colors.primary,
    '--on-p': inkOn(colors.primary),
    '--bg': colors.background,
    '--r': `${Math.min(radius, 16)}px`,
    '--rb': `${Math.min(radius, 16) * 0.7}px`,
  } as CSSProperties;
  return (
    <html lang="ar" dir="rtl" style={style}>
      <body>{children}</body>
    </html>
  );
}
