import 'server-only';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

/** The same file that gives the customer app its look. */
interface BrandFile {
  name: { ar: string; en: string };
  colors: { primary: string; accent: string; background: string; surface: string };
  font: string;
  radius: number;
}

const brandDir = process.env['BRAND_DIR'] ?? '../customer/brands/nova';
const fontsDir = process.env['FONTS_DIR'] ?? '../customer/fonts';

let loaded: Promise<BrandFile> | undefined;

export const readBrand = (): Promise<BrandFile> =>
  (loaded ??= readFile(path.join(brandDir, 'brand.json'), 'utf8').then(
    (text) => JSON.parse(text) as BrandFile,
  ));

/** Only these files, so a request can never name another one. */
export async function readBrandFile(name: string): Promise<{ type: string; path: string } | null> {
  if (name === 'logo.png') return { type: 'image/png', path: path.join(brandDir, 'logo.png') };
  const weight = /^font-(Regular|Medium|Bold)\.ttf$/.exec(name)?.[1];
  if (!weight) return null;
  const { font } = await readBrand();
  return { type: 'font/ttf', path: path.join(fontsDir, `${font}-${weight}.ttf`) };
}

/** White or dark text, whichever is easier to read on the color. */
export function inkOn(hex: string): string {
  const channel = (from: number) => {
    const value = parseInt(hex.slice(from, from + 2), 16) / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  const luminance = 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
  return 1.05 / (luminance + 0.05) >= 4.5 ? '#ffffff' : '#15181e';
}
