/** Calendar helpers on ISO dates (YYYY-MM-DD), UTC arithmetic, no time zones involved. */

export function toDayNumber(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
  return Math.floor(Date.UTC(y, m - 1, d) / 86_400_000);
}

export function fromDayNumber(n: number): string {
  return new Date(n * 86_400_000).toISOString().slice(0, 10);
}

export function addDays(iso: string, days: number): string {
  return fromDayNumber(toDayNumber(iso) + days);
}

/** Days from a to b (b − a). */
export function daysBetween(a: string, b: string): number {
  return toDayNumber(b) - toDayNumber(a);
}

export function ymd(y: number, m: number, d: number): string {
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export function daysInMonth(y: number, m: number): number {
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

export function quarterOf(iso: string): number {
  return Math.floor((Number(iso.slice(5, 7)) - 1) / 3) + 1;
}

export function quarterRange(year: number, q: number): { from: string; to: string } {
  const m0 = (q - 1) * 3 + 1;
  return { from: ymd(year, m0, 1), to: ymd(year, m0 + 2, daysInMonth(year, m0 + 2)) };
}

export function inRange(iso: string, from: string, to: string): boolean {
  return iso >= from && iso <= to;
}
