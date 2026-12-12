import type { Rng } from './rng';

/**
 * Synthetic Spanish tax identifiers. Company CIFs (letter A/B + 7 digits + control digit) follow the
 * published check-digit algorithm, so a typo can be detected as an invalid control character.
 * Numbers are random: they carry no real data, but a random valid CIF may coincide with a real one.
 */
const PROVINCE_PREFIX: Record<string, readonly string[]> = {
  'ES-COMUN': ['28', '08', '46', '41', '50', '15', '30', '33'],
  'ES-VI': ['01'],
  'ES-BI': ['48', '95'],
  'ES-SS': ['20', '75'],
  'ES-NA': ['31', '71'],
  'ES-CN': ['35', '76', '38'],
};

function digitSum(n: number): number {
  return Math.floor(n / 10) + (n % 10);
}

/** Control digit of a CIF body of 7 digits (numeric control, used for letters A and B). */
export function cifControl(body: string): string {
  if (!/^\d{7}$/.test(body)) throw new RangeError('CIF body must be 7 digits');
  const d = [...body].map(Number);
  const even = d[1]! + d[3]! + d[5]!;
  const odd = [d[0]!, d[2]!, d[4]!, d[6]!].reduce((s, x) => s + digitSum(2 * x), 0);
  return String((10 - ((even + odd) % 10)) % 10);
}

export function isValidCif(cif: string): boolean {
  const m = /^([AB])(\d{7})(\d)$/.exec(cif);
  return m !== null && cifControl(m[2]!) === m[3];
}

export function companyCif(rng: Rng, territory: string, legalForm: 'SL' | 'SA'): string {
  const prefix = rng.pick(PROVINCE_PREFIX[territory] ?? PROVINCE_PREFIX['ES-COMUN']!);
  const body = `${prefix}${String(rng.int(0, 99999)).padStart(5, '0')}`;
  return `${legalForm === 'SA' ? 'A' : 'B'}${body}${cifControl(body)}`;
}

/** A transcription typo: swaps two adjacent body digits (or bumps one) so the control digit no longer checks. */
export function typoCif(rng: Rng, cif: string): string {
  for (let attempt = 0; attempt < 20; attempt++) {
    const chars = [...cif];
    const i = rng.int(1, 6);
    if (chars[i] !== chars[i + 1]) {
      [chars[i], chars[i + 1]] = [chars[i + 1]!, chars[i]!];
    } else {
      chars[i] = String((Number(chars[i]) + 1) % 10);
    }
    const t = chars.join('');
    if (t !== cif && !isValidCif(t)) return t;
  }
  // Fallback: change the control digit itself.
  const last = Number(cif.slice(-1));
  return `${cif.slice(0, -1)}${(last + 5) % 10}`;
}

/** Synthetic EU VAT number (country prefix + digits). Not validated against VIES; clearly synthetic in tests. */
export function euVatId(rng: Rng, country: string): string {
  return `${country}${String(rng.int(100000000, 999999999))}`;
}
