'use client';

import { useState } from 'react';
import { query } from '@/lib/api';
import { latinDigits } from '@/lib/format';
import type { Part } from '@/lib/types';
import { useApi } from '@/lib/use-api';
import { Code, Empty, Field, Money, useSettled } from './kit';

/** By name, number or barcode. A barcode reader types the code and Enter. */
export function PartPicker({
  onPick,
  modelId,
  label = 'ابحث عن القطعة',
}: {
  onPick: (part: Part) => void;
  /** Leaves out parts that do not fit this car. */
  modelId?: string;
  label?: string;
}) {
  const [text, setText] = useState('');
  const search = useSettled(latinDigits(text.trim()));
  const found = useApi<Part[]>(search.length >= 2 ? `/parts${query({ search })}` : null);
  const parts = found.data?.filter(
    (p) => !modelId || p.modelIds.length === 0 || p.modelIds.includes(modelId),
  );
  const pick = (part: Part) => {
    setText('');
    onPick(part);
  };
  return (
    <div className="stack">
      <Field
        label={label}
        type="search"
        placeholder="الاسم أو الرقم، أو اقرا الباركود"
        value={text}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          if (event.key !== 'Enter') return;
          event.preventDefault();
          const exact = parts?.find((p) => p.barcode === latinDigits(text.trim()));
          const only = parts?.length === 1 ? parts[0] : undefined;
          if (exact ?? only) pick((exact ?? only)!);
        }}
      />
      {found.error && <p className="error">{found.error.message}</p>}
      {parts?.length === 0 && (
        <Empty>
          {found.data?.length ? 'القطعة دي مش مناسبة للموديل ده.' : 'مفيش قطعة بالاسم أو الرقم ده.'}
        </Empty>
      )}
      {!!parts?.length && (
        <table>
          <tbody>
            {parts.slice(0, 8).map((part) => (
              <tr key={part.id}>
                <td>
                  <button type="button" className="link" onClick={() => pick(part)}>
                    {part.nameAr}
                  </button>
                </td>
                <td className="mute">
                  <Code>{part.sku}</Code>
                </td>
                <td>
                  <Money value={part.salePrice} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
