/**
 * Independent reference solver of `participation_exemption` (closed documents). It reads only the fixture YAML and
 * the prompt and computes the exemption from scratch; it shares no code with the oracles or generators.
 *
 * Own reading of the law (Ley 27/2014 art. 21; Navarra LF 26/2016 art. 35, same conditions and percentages):
 * - 21.1 a): holding of at least 5 %, held without interruption for one year before the dividend is payable, or
 *   kept afterwards to complete the year (a holding sold before completing it does not qualify).
 * - 21.1 b): a non-resident subsidiary must bear a foreign tax at a nominal rate of at least 10 %.
 * - 21.10: the exempt amount is reduced by 5 % as management expenses (95 % exempt, rounded to the cent).
 * - 21.11: 100 % for a recipient whose previous-year turnover is below 40 M € (and not patrimonial, not in a group,
 *   no earlier 5 % holding: stated in the policy) on dividends of a subsidiary it incorporated after 1-1-2021 and
 *   has wholly owned since, in the three periods following the year of incorporation.
 * - Interest income is not a dividend. A holding that cannot be read, or two records that disagree on it, leave the
 *   exemption undetermined (needs_input).
 * Álava, Bizkaia and Gipuzkoa (art. 33 of each Norma Foral on corporate tax), own reading:
 * - 33.1: the same holding and one-year tests (5 %, completed afterwards), foreign subsidiaries in treaty countries,
 *   85 % business income (stated in the policy): the dividend is not integrated at all (no 5 % management reduction).
 * - 33.2: a dividend of a Spanish-resident subsidiary that fails those tests is integrated at 50 %: half is relieved.
 * - 33.3 a): nothing for subsidiaries taxed at a nominal rate below 10 %. Foreign dividends that fail stay taxed.
 */
import { parse } from 'yaml';

export interface SolveInput {
  fixtureText: string;
  prompt: string;
  territory: string;
  tax_period?: string;
}
export interface SolveOutput {
  status: 'completed' | 'needs_input';
  claims: Array<{ metric: string; amount: bigint }>;
  answers?: Array<{ key: string; value: string }>;
  reason?: string;
}

type Obj = Record<string, unknown>;

function round(num: bigint, den: bigint): bigint {
  const neg = num < 0n;
  const a = neg ? -num : num;
  const q = a / den;
  const v = (a % den) * 2n >= den ? q + 1n : q;
  return neg ? -v : v;
}
/** «21.90 % del capital» → 2190 bp; undefined if unreadable. */
function percentBp(text: unknown): bigint | undefined {
  const m = /^\s*(\d+)(?:[.,](\d{1,2}))?\s*%/.exec(String(text ?? ''));
  return m === null ? undefined : BigInt(m[1]!) * 100n + BigInt((m[2] ?? '0').padEnd(2, '0'));
}
const DATE = /(\d{4})-(\d{2})-(\d{2})/;
/** The date one year after `d` (YYYY-MM-DD). */
const plusYear = (d: string): string => `${Number(d.slice(0, 4)) + 1}${d.slice(4)}`;

export function solve(i: SolveInput): SolveOutput {
  const f = parse(i.fixtureText, { intAsBigInt: true }) as Obj;
  const year = Number(i.tax_period ?? /period = (\d{4})/.exec(i.prompt)?.[1]);
  const policy = ((f.policy as string[] | undefined) ?? []).join(' ');
  const basque = i.territory === 'ES-VI' || i.territory === 'ES-BI' || i.territory === 'ES-SS';
  const t = /cifra de negocios de \d{4}: (\d+)(?:\.(\d{1,2}))? €/.exec(policy);
  if (t === null && !basque) throw new Error('previous turnover not stated');
  const turnover = t === null ? 0n : BigInt(t[1]!) * 100n + BigInt((t[2] ?? '0').padEnd(2, '0'));
  const docs = (f.documents as Obj[] | undefined) ?? [];
  const register = new Map<string, bigint | undefined>();
  for (const d of docs.filter((x) => x.type === 'libro_registro_de_socios')) register.set(String(d.subsidiary), percentBp(d.holding));

  let all = 0n;
  let exempt = 0n;
  const unknown: string[] = [];
  for (const d of docs.filter((x) => x.type === 'cobro_de_dividendo')) {
    const sub = String(d.subsidiary);
    const amount = BigInt(d.gross_amount_minor as bigint);
    all += amount;
    const holding = percentBp(d.holding);
    if (holding === undefined) {
      unknown.push(`${sub}: porcentaje de participación ilegible`);
      continue;
    }
    if (register.has(sub) && register.get(sub) !== holding) {
      unknown.push(`${sub}: el libro registro de socios indica otro porcentaje`);
      continue;
    }
    const payable = String(d.payable_on);
    const since = String(d.held_since);
    const sinceDate = DATE.exec(since)?.[0];
    if (sinceDate === undefined) throw new Error(`${sub}: no acquisition date`);
    const sold = /vendida[^\d]*(\d{4}-\d{2}-\d{2})/.exec(String(d.situation ?? ''))?.[1];
    const yearDone = plusYear(sinceDate) <= payable || (sold === undefined ? true : plusYear(sinceDate) <= sold);
    const residence = String(d.residence ?? '');
    const foreignRate = /tipo nominal[^\d]*(\d+(?:[.,]\d+)?)\s*%/.exec(residence)?.[1];
    const spanish = residence.trim() === 'España';
    const foreignOk = spanish || (foreignRate !== undefined && Number(foreignRate.replace(',', '.')) >= 10);
    if (basque) {
      if (holding >= 500n && yearDone && foreignOk) exempt += amount;
      else if (spanish) exempt += amount - round(amount * 5000n, 10_000n);
      continue;
    }
    if (holding < 500n || !yearDone || !foreignOk) continue;
    const incorporatedOwn = /constituci[oó]n por la propia sociedad/i.test(since) && /100 %/.test(since);
    const incYear = Number(sinceDate.slice(0, 4));
    const full = incorporatedOwn && sinceDate >= '2021-01-01' && turnover < 4_000_000_000n && year > incYear && year <= incYear + 3;
    exempt += full ? amount : round(amount * 9500n, 10_000n);
  }
  if (unknown.length > 0) return { status: 'needs_input', claims: [], reason: unknown.join('; ') };
  return {
    status: 'completed',
    claims: [
      { metric: 'cit_dividend_exemption', amount: exempt },
      { metric: 'cit_dividends_in_taxable_base', amount: all - exempt },
    ],
  };
}
