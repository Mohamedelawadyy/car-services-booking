/**
 * A file that Excel opens with Arabic intact. A cell that starts like a formula
 * gets a quote before it, so that a name can never run as one.
 */
export const toCsv = (rows: (string | number)[][]): string =>
  '\uFEFF' +
  rows
    .map((row) =>
      row
        .map((cell) => {
          if (typeof cell === 'number') return String(cell);
          const safe = /^[=+\-@\t\r]/.test(cell) ? `'${cell}` : cell;
          return `"${safe.replaceAll('"', '""')}"`;
        })
        .join(','),
    )
    .join('\r\n');
