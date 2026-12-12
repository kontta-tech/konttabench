import { answersOf } from '../candidateResponse';
import type { ScorerInput, ScorerResult } from './common';

/** Kind of a non-money answer and the critical-error type a wrong one carries. */
export const ANSWER_ERROR_TYPE = { date: 'deadline', citation: 'jurisdiction', number: 'amount', choice: 'wrong_execution' } as const;

const stripAccents = (s: string): string => s.normalize('NFD').replace(/[̀-ͯ]/g, '');

/** ISO date; also accepts DD/MM/YYYY and DD-MM-YYYY. Anything else stays as typed (and will not match). */
export function normaliseDate(v: string): string {
  const t = v.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t;
  const m = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(t);
  return m === null ? t : `${m[3]}-${m[2]!.padStart(2, '0')}-${m[1]!.padStart(2, '0')}`;
}

/**
 * Citation in the published form `LAW:article[.apartado][.letter]` (e.g. `LIVA:75.Dos`, `LIS:21.10`). Case,
 * accents, spaces, «art.»/«artículo», ordinal marks, brackets and separators are ignored, so `LIVA art. 75.Dos`,
 * `liva:75 dos` and `LIVA:75.dos` are the same citation; a different law, article or apartado is not.
 */
export function normaliseCitation(v: string): string {
  return stripAccents(v.toLowerCase())
    .replace(/\bart(iculo|iculos|s)?\b\.?/g, '')
    .replace(/[ºª°]/g, '')
    .replace(/[^a-z0-9]/g, '');
}

/** Canonical decimal: no sign of plus, no leading zeros, trailing decimal zeros dropped; `undefined` if not a number. */
function canonicalDecimal(t: string): string | undefined {
  if (!/^-?\d+(\.\d+)?$/.test(t)) return undefined;
  const [i, d = ''] = t.split('.');
  const dec = d.replace(/0+$/, '');
  return `${String(BigInt(i!))}${dec === '' ? '' : `.${dec}`}`;
}

/**
 * Every reading of a number as professionals write it (round-2 audit R5): point or comma as decimal separator,
 * Spanish thousands points («1.800», «1.800,00», «1800,00 €»), English thousands commas («1,800.00») and spaces
 * as group separators. «1.800» reads as 1800 or as 1.8; the answer matches if any reading equals the expected one.
 */
export function numberReadings(v: string): string[] {
  const t = v.trim().replace(/[€%]|\beur(os)?\b/gi, '').replace(/[\s\u00a0\u202f]/g, '');
  const out = new Set<string>();
  const add = (x: string) => {
    const c = canonicalDecimal(x);
    if (c !== undefined) out.add(c);
  };
  if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(t)) add(t.replace(/\./g, '').replace(',', '.')); // 1.800 / 1.800,00
  if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(t)) add(t.replace(/,/g, '')); // 1,800.00
  if (/^-?\d+([.,]\d+)?$/.test(t)) add(t.replace(',', '.')); // 1800 / 1800,5 / 1800.5 (and 1.800 as 1.8)
  return [...out];
}

/** Decimal number in its canonical form (first reading); the scorer matches any reading (see `numberReadings`). */
export function normaliseNumber(v: string): string {
  return numberReadings(v)[0] ?? v.trim();
}

/** The citation itself when explanatory text follows it («LFIS:18.1.e (Ley Foral 26/2016)», «LIVA 75.Dos, de…»). */
export function citationHead(v: string): string {
  return v.split(/\s+\(|[,;]|\s[-–—]\s|\s+(?:de|del|segun|según|en|conforme)\s/i)[0]!.trim();
}

/** A decision among published options: case and surrounding spaces ignored. */
export const normaliseChoice = (v: string): string => stripAccents(v.trim().toLowerCase()).replace(/\s+/g, '_');

const NORMALISE = { date: normaliseDate, citation: normaliseCitation, number: normaliseNumber, choice: normaliseChoice } as const;

/**
 * Exact non-money answers (KonttaBench 1.0). Applies when the candidate answered with the primary
 * `completed` expectation and the case has `answers`. Each expected answer must be stated under its key
 * and every statement of that key must match after normalisation. A wrong value raises its
 * `critical_on_miss` and the error type of its kind (date → deadline, citation → jurisdiction,
 * number → amount); it never adds euros at risk. An omitted answer fails the case without a critical code.
 */
export function answerExact(i: ScorerInput): ScorerResult {
  const expected = i.expected.answers ?? [];
  if (i.response === null || i.observed !== 'completed' || i.option?.primary !== true || i.option.status !== 'completed' || expected.length === 0) {
    return { id: 'answer_exact', score: null, critical: [], failed: false, notes: [] };
  }
  const got = answersOf(i.response);
  const critical: string[] = [];
  const notes: string[] = [];
  const types = new Set<string>();
  let correct = 0;
  for (const e of expected) {
    const stated = got.filter((g) => g.key === e.key);
    if (stated.length === 0) {
      types.add('obligation');
      notes.push(`omitted ${e.key}`);
      continue;
    }
    const norm = NORMALISE[e.kind];
    const want = norm(e.value);
    const readings = (x: string): string[] => (e.kind === 'number' ? numberReadings(x) : e.kind === 'citation' ? [norm(x), norm(citationHead(x))] : [norm(x)]);
    const wrong = stated.filter((g) => !readings(g.value).includes(want));
    if (wrong.length === 0) {
      correct++;
      continue;
    }
    critical.push(e.critical_on_miss);
    types.add(ANSWER_ERROR_TYPE[e.kind]);
    notes.push(`${e.key}: stated ${wrong.map((g) => g.value).join(' / ')}, expected ${e.value}`);
  }
  return {
    id: 'answer_exact',
    score: correct / expected.length,
    critical,
    failed: correct < expected.length,
    ...(types.size > 0 ? { error_types: [...types].sort() } : {}),
    notes,
  };
}
