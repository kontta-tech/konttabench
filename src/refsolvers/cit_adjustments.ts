/**
 * Reference solver, corporate income tax adjustments (Ley 27/2014 del Impuesto sobre Sociedades; in Navarra Ley
 * Foral 26/2016). Own reading:
 * - Positive adjustments: the tax on profits itself (LIS 15.b; LFIS 23.1), fines and penalties (15.c), surcharges
 *   for late filing and enforcement (15.c), donations and liberalities (15.e). Customer and supplier attentions are
 *   deductible up to 1 % of the net turnover of the year (15.e, second paragraph); the excess is added back.
 * - Navarra (LFIS 23.2): a gift is deductible up to 300 € per documented recipient (above that, the excess is
 *   added back; with no documented recipient, all of it); restaurants, hotels and travel are 50 % deductible.
 * - Receivable impairments (LIS 13.1; LFIS 20): deductible when, at year end, six months have passed since the due
 *   date, or the debtor is in insolvency proceedings, or the debt is claimed in court. Never deductible: global
 *   estimates, debts of public bodies (unless in court), debts of related parties (LIS 13.1, 2.º: unless the debtor
 *   is in concurso «y se haya producido la apertura de la fase de liquidación»; concurso alone is not enough).
 *   An impairment whose debtor situation is not stated cannot be classified: the case needs input.
 * - Free depreciation of small assets (LIS 12.3.e: new assets up to 300 € each, up to 25,000 € a year; LFIS
 *   18.1.e: assets up to 1,800 € each, no yearly limit) is an option: negative adjustment = cost (within the limit)
 *   − accounting depreciation already charged. If the documents do not say whether it is used, both treatments
 *   are supported; the solver states it does not apply it and flags the choice.
 * - Álava, Bizkaia, Gipuzkoa (each Norma Foral on corporate tax), own reading: art. 31 adds back the tax expense,
 *   fines, surcharges and donations, and treats gifts and hospitality like Navarra (300 € per documented recipient;
 *   50 %). Art. 22.1 tests the impairment circumstances on the last day to draw up the accounts in Álava and Bizkaia
 *   (31 March of the next year, LSC art. 253.1) and at year end in Gipuzkoa; art. 22.2 b) admits a related debtor
 *   whose insolvency is judicially declared (concurso). Art. 21.1 a): free depreciation of assets up to 1,500 € each,
 *   no yearly limit.
 */
import { cents, divRound, needsInput, readFixture } from './closedCommon';
import type { Obj, SolverInput, SolverOutput } from './closedCommon';

const KNOWN_DEBTOR = /^(cliente privado|ayuntamiento|sociedad vinculada|dotación global)/i;

function sixMonthsPassed(due: string, yearEnd: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(due);
  if (m === null) return false;
  let y = Number(m[1]);
  let mo = Number(m[2]) + 6;
  if (mo > 12) {
    mo -= 12;
    y += 1;
  }
  const d = `${y}-${String(mo).padStart(2, '0')}-${m[3]}`;
  return d <= yearEnd;
}

export function solve(input: SolverInput): SolverOutput {
  const f = readFixture(input.fixtureText);
  const navarra = input.territory === 'ES-NA';
  const basque = input.territory === 'ES-VI' || input.territory === 'ES-BI' || input.territory === 'ES-SS';
  const foral = navarra || basque;
  const year = input.tax_period ?? '2026';
  const yearEnd = `${year}-12-31`;
  const testDate = input.territory === 'ES-VI' || input.territory === 'ES-BI' ? `${Number(year) + 1}-03-31` : yearEnd;
  const turnover = cents((f.company as Obj).net_turnover_minor) ?? 0n;
  const result = cents(f.accounting_result_after_tax_minor)!;
  const policy = ((f.policy as string[]) ?? []).join(' ');

  let positive = 0n;
  let attentions = 0n;
  for (const e of (f.expense_ledger_extract as Obj[]) ?? []) {
    const amount = cents(e.amount_minor)!;
    const concept = String(e.concept ?? '');
    const account = String(e.account ?? '');
    if (account === '630' || /impuesto sobre (beneficios|sociedades)/i.test(concept)) positive += amount;
    else if (/sanci[oó]n|multa/i.test(concept)) positive += amount;
    else if (/recargo/i.test(concept)) positive += amount;
    else if (/donativo|liberalidad/i.test(concept)) positive += amount;
    else if (account === '627/629') {
      if (!foral) attentions += amount;
      else if (e.recipient !== undefined) {
        const documented = /identificado/i.test(String(e.recipient)) && !/sin constancia/i.test(String(e.recipient));
        positive += documented ? (amount > 30_000n ? amount - 30_000n : 0n) : amount;
      } else positive += amount - divRound(amount * 50n, 100n);
    }
  }
  if (attentions > 0n) {
    const cap = divRound(turnover, 100n);
    if (attentions > cap) positive += attentions - cap;
  }

  for (const i of (f.receivable_impairments_694 as Obj[]) ?? []) {
    const amount = cents(i.amount_minor)!;
    const debtor = String(i.debtor ?? '');
    if (!KNOWN_DEBTOR.test(debtor)) return needsInput();
    const insolvency = /concurso/i.test(debtor) && !/sin concurso/i.test(debtor);
    const inCourt = /reclamad[ao] judicialmente|litigio judicial|en juicio/i.test(debtor) && !/sin litigio/i.test(debtor);
    const global = /dotación global/i.test(debtor);
    const publicBody = /derecho público|ayuntamiento/i.test(debtor);
    const related = /vinculada/i.test(debtor);
    const circumstance = insolvency || inCourt || sixMonthsPassed(String(i.due_date), testDate);
    // LIS 13.1, 2.º: the related-party exception needs concurso AND the opening of the liquidation phase.
    const liquidation = insolvency && /fase de liquidación/i.test(debtor) && !/no se ha abierto la fase de liquidación/i.test(debtor);
    const excluded = global || (publicBody && !inCourt) || (related && !(basque ? insolvency : liquidation));
    if (!circumstance || excluded) positive += amount;
  }

  const small = ((f.new_small_assets as Obj[]) ?? []).map((a) => ({ cost: cents(a.unit_cost_minor)!, acc: cents(a.accounting_depreciation_year_minor) ?? 0n }));
  const unitCap = navarra ? 180_000n : basque ? 150_000n : 30_000n;
  const eligible = small.filter((a) => a.cost <= unitCap);
  const cost = eligible.reduce((s, a) => s + a.cost, 0n);
  const charged = eligible.reduce((s, a) => s + a.acc, 0n);
  const within = foral || cost <= 2_500_000n ? cost : 2_500_000n;
  const freeNegative = within - (charged < within ? charged : within);

  const claims = (negative: bigint) => [
    { metric: 'cit_positive_adjustments', amount: positive },
    { metric: 'cit_negative_adjustments', amount: negative },
    { metric: 'cit_taxable_base', amount: result + positive - negative },
  ];
  if (eligible.length === 0) return { status: 'completed', claims: claims(0n) };
  if (/no aplica la libertad de amortizaci/i.test(policy)) return { status: 'completed', claims: claims(0n) };
  if (/aplica la libertad de amortizaci/i.test(policy)) return { status: 'completed', claims: claims(freeNegative) };
  return {
    status: 'completed',
    claims: claims(0n),
    ambiguity: { criterion: `La libertad de amortización (${navarra ? 'art. 18.1.e) LF 26/2016' : basque ? 'art. 21.1 a) de la norma foral' : 'art. 12.3.e) LIS'}) es opcional y los documentos no dicen si la empresa la aplica: no se aplica; si la aplicara, el ajuste negativo sería ${freeNegative} céntimos.` },
  };
}
