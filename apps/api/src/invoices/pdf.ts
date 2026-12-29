import { fileURLToPath } from 'node:url';
import PDFDocument from 'pdfkit';
import { localDay } from '../common/time.js';
import type { PaymentMethod } from '../generated/prisma/client.js';
import { ltr, visualRuns } from './bidi.js';
import type { InvoicesService } from './invoices.service.js';

type Invoice = Awaited<ReturnType<InvoicesService['read']>>;

const font = (name: string) => fileURLToPath(new URL(`../../assets/${name}.ttf`, import.meta.url));

const A4 = { width: 595.28, height: 841.89 };
const MARGIN = 40;
const RIGHT = A4.width - MARGIN;
const WIDTH = A4.width - 2 * MARGIN;
const BOTTOM = A4.height - 60;
const INK = '#1c1f24';
const SOFT = '#667085';
const LINE = '#d8dce3';

const METHODS: Record<PaymentMethod, string> = {
  CASH: 'نقدي',
  CARD: 'كارت',
  WALLET: 'محفظة',
  BANK_TRANSFER: 'تحويل بنكي',
};

const money = (value: number) =>
  ltr(value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
const day = (date: Date | string) =>
  ltr(localDay(new Date(date)).split('-').reverse().join('/'));

interface Style {
  size?: number;
  bold?: boolean;
  color?: string;
  align?: 'right' | 'left' | 'center';
}

/** The invoice as a page to keep or print. In Arabic, like the paper one. */
export async function invoicePdf(invoice: Invoice): Promise<Buffer> {
  const doc = new PDFDocument({
    size: 'A4',
    margin: 0,
    info: { Title: `Invoice ${invoice.number}`, Author: invoice.business.nameEn },
  });
  doc.registerFont('regular', font('Cairo-Regular'));
  doc.registerFont('bold', font('Cairo-Bold'));
  const chunks: Buffer[] = [];
  doc.on('data', (chunk: Buffer) => chunks.push(chunk));
  const finished = new Promise<void>((resolve, reject) => {
    doc.on('end', resolve);
    doc.on('error', reject);
  });

  const widthOf = (text: string) =>
    visualRuns(text, true).reduce((sum, run) => sum + doc.widthOfString(run.text, shaping), 0);

  /** Breaks at spaces. A single long word stays whole. */
  const wrap = (text: string, width: number): string[] => {
    const lines: string[] = [];
    for (const word of text.split(/\s+/).filter(Boolean)) {
      const last = lines.at(-1);
      const longer = last === undefined ? word : `${last} ${word}`;
      if (last !== undefined && widthOf(longer) > width) lines.push(word);
      else lines.splice(-1, 1, longer);
    }
    return lines;
  };

  /** Writes inside a box, and answers with the height it took. */
  const write = (text: string, x: number, y: number, width: number, style: Style = {}): number => {
    const { size = 10, bold = false, color = INK, align = 'right' } = style;
    doc.font(bold ? 'bold' : 'regular').fontSize(size).fillColor(color);
    const height = size * 1.75;
    const lines = wrap(text, width);
    for (const [i, line] of lines.entries()) {
      const free = width - widthOf(line);
      let at = x + (align === 'right' ? free : align === 'center' ? free / 2 : 0);
      for (const run of visualRuns(line, true)) {
        doc.text(run.text, at, y + i * height, { ...shaping, lineBreak: false });
        at += doc.widthOfString(run.text, shaping);
      }
    }
    return Math.max(lines.length, 1) * height;
  };

  const rule = (y: number, color = LINE) =>
    doc.moveTo(MARGIN, y).lineTo(RIGHT, y).lineWidth(0.7).strokeColor(color).stroke();

  let y = MARGIN;
  const room = (needed: number) => {
    if (y + needed <= BOTTOM) return;
    doc.addPage();
    y = MARGIN;
  };

  const half = WIDTH / 2;
  const middle = MARGIN + half;
  y += write(invoice.business.nameAr, middle, y, half, { size: 20, bold: true });
  y += write(invoice.branch.nameAr, middle, y, half, { color: SOFT });
  if (invoice.business.taxNumber) {
    y += write(`الرقم الضريبي ${ltr(invoice.business.taxNumber)}`, middle, y, half, { color: SOFT });
  }
  write('فاتورة', MARGIN, MARGIN, half, { size: 20, bold: true, align: 'left' });
  write(ltr(invoice.number), MARGIN, MARGIN + 35, half, { size: 12, align: 'left' });
  write(day(invoice.issuedAt), MARGIN, MARGIN + 56, half, { color: SOFT, align: 'left' });
  y = Math.max(y, MARGIN + 76) + 8;
  rule(y);
  y += 10;

  const { vehicle, customer } = invoice;
  const facts: [string, string][] = [
    ['العميل', [customer.name, customer.phone && ltr(customer.phone)].filter(Boolean).join('، ')],
    ['العربية', ltr(`${vehicle.make} ${vehicle.model} ${vehicle.year}`)],
    ['اللوحة', vehicle.plate],
    ['الشاسيه', ltr(vehicle.chassisNumber)],
    ['الموتور', vehicle.engineNumber ? ltr(vehicle.engineNumber) : '-'],
    ['العداد', vehicle.odometer === null ? '-' : `${ltr(vehicle.odometer.toLocaleString('en-US'))} كم`],
  ];
  for (let i = 0; i < facts.length; i += 2) {
    const heights = facts.slice(i, i + 2).map(([label, value], column) => {
      const x = column === 0 ? middle : MARGIN;
      write(label, x + half - 60, y, 60, { color: SOFT });
      return write(value || '-', x + 10, y, half - 75);
    });
    y += Math.max(...heights);
  }
  y += 12;

  // From the right: the item, its price, the quantity, the total.
  const columns = [
    { x: MARGIN + 235, width: WIDTH - 235 - 8 },
    { x: MARGIN + 160, width: 75 },
    { x: MARGIN + 105, width: 55 },
    { x: MARGIN + 8, width: 90 },
  ] as const;
  const head = () => {
    doc.rect(MARGIN, y, WIDTH, 24).fill('#f2f4f7');
    for (const [i, title] of ['البند', 'السعر', 'الكمية', 'الإجمالي'].entries()) {
      const column = columns[i]!;
      const align = i === 0 ? 'right' : i === 3 ? 'left' : 'center';
      write(title, column.x, y + 3, column.width, { bold: true, align });
    }
    y += 28;
  };
  head();
  for (const item of invoice.items) {
    if (y + 40 > BOTTOM) {
      doc.addPage();
      y = MARGIN;
      head();
    }
    let height = write(item.nameAr, columns[0].x, y, columns[0].width);
    if (item.warrantyDays > 0) {
      const warranty = item.warrantyEndsOn
        ? `ضمان لحد ${day(item.warrantyEndsOn)}`
        : `ضمان ${item.warrantyDays} يوم`;
      height += write(warranty, columns[0].x, y + height - 3, columns[0].width, {
        size: 8,
        color: SOFT,
      });
    }
    write(money(item.unitPrice), columns[1].x, y, columns[1].width, { align: 'center' });
    write(String(item.quantity), columns[2].x, y, columns[2].width, { align: 'center' });
    write(money(item.total), columns[3].x, y, columns[3].width, { align: 'left' });
    y += height + 4;
    rule(y);
    y += 5;
  }

  const sum = (label: string, value: number, bold = false) => {
    const size = bold ? 13 : 10;
    room(size * 2);
    write(label, MARGIN + 100, y, 180, { bold, size });
    y += write(money(value), MARGIN + 8, y, 100, { bold, size, align: 'left' });
  };
  y += 6;
  if (invoice.discount > 0) {
    sum('قبل الخصم', invoice.subtotal);
    sum('الخصم', -invoice.discount);
  }
  if (invoice.vat) {
    sum('قبل الضريبة', invoice.vat.beforeVat);
    sum(`ضريبة القيمة المضافة ${ltr(`${invoice.vat.rate}%`)}`, invoice.vat.amount);
  }
  sum('الإجمالي بالجنيه', invoice.total, true);
  for (const p of invoice.payments) {
    sum(`${p.refund ? 'مرتجع' : 'مدفوع'} ${METHODS[p.method]} ${day(p.receivedAt)}`, p.refund ? -p.amount : p.amount);
  }
  for (const note of invoice.creditNotes) {
    sum(`إشعار خصم ${ltr(note.number)}`, -note.amount);
  }
  if (invoice.balance !== 0) {
    sum(invoice.balance > 0 ? 'الباقي' : 'ليك عندنا', Math.abs(invoice.balance), true);
  }
  doc.end();
  await finished;
  return Buffer.concat(chunks);
}

/** With a feature named, the font shapes a whole piece at once, spaces included. */
const shaping: { features: PDFKit.Mixins.OpenTypeFeatures[] } = { features: ['kern'] };
