/**
 * Quotes every cell and defuses spreadsheet formulas: a text cell starting with = + - @ (or a tab/CR) gets a leading '.
 * Numbers are left alone, so negative scores stay numbers.
 */
export function toCsv(rows: (string | number)[][]): string {
  const cell = (v: string | number) => {
    let s = String(v);
    if (typeof v === "string" && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return `"${s.replace(/"/g, '""')}"`;
  };
  return rows.map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}

/** Undoes toCsv's formula guard when a file we exported is imported again. */
export function unguardCell(s: string): string {
  return /^'[=+\-@\t\r]/.test(s) ? s.slice(1) : s;
}
