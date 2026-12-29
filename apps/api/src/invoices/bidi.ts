import bidiFactory from 'bidi-js';

const bidi = bidiFactory();

export interface Run {
  text: string;
  rtl: boolean;
}

/** Marks a number or a code that must stay in one piece inside Arabic text. */
export const ltr = (code: string | number): string => `\u2066${code}\u2069`;

const MARKS = /[\u2066\u2069]/g;
const BRACKETS: Record<string, string> = { '(': ')', ')': '(', '[': ']', ']': '[', '«': '»', '»': '«' };

/**
 * Cuts a line into pieces of one direction, from left to right as they are
 * printed. Letters inside a piece stay in reading order: the font shapes them.
 */
export function visualRuns(line: string, rtl: boolean): Run[] {
  if (line === '') return [];
  const { levels } = bidi.getEmbeddingLevels(line, rtl ? 'rtl' : 'ltr');
  const runs: { text: string; level: number }[] = [];
  for (let i = 0; i < line.length; i++) {
    const level = levels[i] ?? 0;
    const last = runs.at(-1);
    if (last?.level === level) last.text += line[i];
    else runs.push({ text: line[i] ?? '', level });
  }
  // Unicode's rule L2: from the highest level down, turn each stretch around.
  const highest = Math.max(...runs.map((r) => r.level));
  for (let level = highest; level > 0; level--) {
    for (let from = 0; from < runs.length; from++) {
      let to = from;
      while ((runs[to]?.level ?? -1) >= level) to++;
      if (to > from) {
        runs.splice(from, to - from, ...runs.slice(from, to).reverse());
        from = to;
      }
    }
  }
  return runs
    .map(({ text, level }) => ({ text: text.replace(MARKS, ''), rtl: level % 2 === 1 }))
    .filter((run) => run.text !== '')
    .map((run) =>
      run.rtl ? { ...run, text: run.text.replace(/[()[\]«»]/g, (c) => BRACKETS[c] ?? c) } : run,
    );
}
