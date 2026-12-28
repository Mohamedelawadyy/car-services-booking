'use client';

import JsBarcode from 'jsbarcode';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { formatMoney } from '@/lib/format';
import type { StockRow } from '@/lib/types';
import { Field } from '@/ui/kit';

const PRINTING = 'printing-labels';

/** Stickers for the shelf. A part without a barcode gets one of its number. */
export function Labels({ row }: { row: StockRow }) {
  const [count, setCount] = useState(1);
  const code = row.barcode ?? row.sku;
  // CODE128 holds Latin letters and digits only.
  if (!/^[\x20-\x7e]+$/.test(code)) {
    return <p className="error">رقم القطعة فيه حروف عربي. اكتب لها باركود من "تعديل القطعة".</p>;
  }
  const print = () => {
    document.body.classList.add(PRINTING);
    window.print();
    document.body.classList.remove(PRINTING);
  };
  const label = <Label row={row} code={code} />;
  return (
    <div className="row" style={{ alignItems: 'end' }}>
      {label}
      <Field
        label="عدد الملصقات"
        type="number"
        min={1}
        max={200}
        value={count}
        onChange={(event) => setCount(Math.min(200, Math.max(1, Number(event.target.value) || 1)))}
      />
      <button type="button" className="btn" onClick={print}>
        طباعة
      </button>
      {createPortal(
        <div className="labels">
          {Array.from({ length: count }, (_, index) => (
            <Label key={index} row={row} code={code} />
          ))}
        </div>,
        document.body,
      )}
    </div>
  );
}

function Label({ row, code }: { row: StockRow; code: string }) {
  const svg = useRef<SVGSVGElement>(null);
  useEffect(() => {
    JsBarcode(svg.current, code, {
      format: 'CODE128',
      height: 44,
      width: 1.6,
      fontSize: 14,
      margin: 4,
    });
  }, [code]);
  return (
    <div className="label">
      <b>{row.nameAr}</b>
      <svg ref={svg} role="img" aria-label={`باركود ${code}`} />
      <span>{formatMoney(row.salePrice)}</span>
    </div>
  );
}
