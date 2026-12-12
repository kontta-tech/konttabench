/**
 * Arithmetic for the simulator oracles, written apart from the generator's helpers on purpose
 * (spec §19: an oracle must not share the code it checks). Integer cents only.
 */

/** x · bp / 10000, half away from zero. */
export function applyBp(x: bigint, bp: number): bigint {
  return roundDiv(x * BigInt(bp), 10_000n);
}

/** num / den rounded half away from zero; den > 0. */
export function roundDiv(num: bigint, den: bigint): bigint {
  if (den <= 0n) throw new RangeError('roundDiv: den must be > 0');
  const sign = num < 0n ? -1n : 1n;
  const a = num * sign;
  const q = a / den;
  return sign * (2n * (a - q * den) >= den ? q + 1n : q);
}

const MS_DAY = 86_400_000;

/** Days since 1970-01-01 of an ISO date (UTC). */
export function dayIndex(iso: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (m === null) throw new RangeError(`not an ISO date: ${iso}`);
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) / MS_DAY;
}

/** Calendar days from `from` to `to` (to − from). */
export function diffDays(from: string, to: string): number {
  return dayIndex(to) - dayIndex(from);
}

export function quarterBounds(year: number, q: number): [string, string] {
  const first = (q - 1) * 3 + 1;
  const last = first + 2;
  const lastDay = new Date(Date.UTC(year, last, 0)).getUTCDate();
  return [`${year}-${String(first).padStart(2, '0')}-01`, `${year}-${String(last).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`];
}

export function monthBounds(year: number, m: number): [string, string] {
  const lastDay = new Date(Date.UTC(year, m, 0)).getUTCDate();
  return [`${year}-${String(m).padStart(2, '0')}-01`, `${year}-${String(m).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`];
}

export function within(iso: string, [from, to]: [string, string]): boolean {
  return iso >= from && iso <= to;
}

export function total(xs: Iterable<bigint>): bigint {
  let s = 0n;
  for (const x of xs) s += x;
  return s;
}
