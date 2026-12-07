// Accepts any value (numbers included) and ignores Arabic diacritics and tatweel so search never crashes or misses.
// Arabic-Indic and Persian digits count as the Latin digits the app shows, so "٢٠٢٦" finds "2026".
export function foldText(value: unknown): string {
  return String(value ?? '')
    .normalize('NFKC')
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .toLowerCase()
    .trim();
}

export function matchesQuery(query: string, values: unknown[]): boolean {
  const q = foldText(query);
  return !q || values.some((v) => foldText(v).includes(q));
}
