/**
 * Independent oracle for the corporate income tax adjustments of the annual return (`citAdjustments@1`):
 * non-deductible expenses (art. 15 LIS), deductibility of receivable impairments (art. 13.1) and, as an option,
 * free depreciation of small-value assets (art. 12.3.e)).
 */
import type { OracleClaim, OracleResult } from '../sim/families/types';
import type { RulePack } from '../sim/rules/types';
import { roundDiv, total } from './simMath';

export interface CitAdjInput {
  year: number;
  accounting_result: bigint;
  net_turnover: bigint;
  expenses: Array<{ id: string; kind: 'cit_expense' | 'fine' | 'late_surcharge' | 'donation' | 'customer_gifts' | 'other' | 'na_gift' | 'na_hospitality'; amount: bigint; documented_recipient?: boolean }>;
  impairments: Array<{ id: string; amount: bigint; due_date: string; debtor: 'private' | 'public_entity' | 'related'; concurso: boolean; liquidation_phase?: boolean; claimed_in_court: boolean; global_estimate: boolean; facts_unknown: boolean }>;
  /** New assets ≤ 300 € bought in the year (cost, accounting depreciation of the year). */
  small_assets: Array<{ id: string; cost: bigint; accounting_depreciation: bigint }>;
  /** null when the prompt does not say whether the company applies free depreciation. */
  free_depreciation_applied: boolean | null;
}

export const CIT_ADJ_ORACLE = { id: 'citAdjustments', version: 2 } as const;

export function citAdjustments(input: CitAdjInput, pack: RulePack): OracleResult {
  // State law (LIS arts. 12.3.e, 13.1, 15) or the Navarra law (LF 26/2016 arts. 20, 23.1), which the simulator uses without
  // customer attentions or free depreciation.
  const navarra = pack.rules['cit.nondeductible.lf26_23'] !== undefined;
  const nd = navarra ? pack.rules['cit.nondeductible.lf26_23'] : pack.rules['cit.nondeductible.art15'];
  const imp = navarra ? pack.rules['cit.impairment.lf26_20'] : pack.rules['cit.impairment.art13_1'];
  const fd = pack.rules['cit.free_depreciation.small_value'];
  if (nd === undefined || imp === undefined || (!navarra && fd === undefined)) throw new Error(`${pack.territory}: no CIT adjustment rules`);
  if (navarra && input.expenses.some((e) => e.kind === 'customer_gifts')) throw new Error('Navarra: State customer-attention rule does not apply');
  if (!navarra && input.expenses.some((e) => e.kind === 'na_gift' || e.kind === 'na_hospitality')) throw new Error('Navarra expense kinds outside Navarra');
  const naFree = pack.rules['cit.na.free_depreciation'];
  if (navarra && (naFree === undefined || pack.rules['cit.na.gifts'] === undefined || pack.rules['cit.na.hospitality'] === undefined)) throw new Error('Navarra wave 6 rules missing');
  if (input.impairments.some((i) => i.facts_unknown)) return { status: 'needs_input', claims: [], needs_input_reason: 'the situation of an impaired receivable is not stated' };
  const yearEnd = `${input.year}-12-31`;
  let positive = total(input.expenses.filter((e) => ['cit_expense', 'fine', 'late_surcharge', 'donation'].includes(e.kind)).map((e) => e.amount));
  const gifts = total(input.expenses.filter((e) => e.kind === 'customer_gifts').map((e) => e.amount));
  if (gifts > 0n) {
    const giftCap = roundDiv(input.net_turnover * BigInt(nd.value!), 10_000n); // 1 %
    if (gifts > giftCap) positive += gifts - giftCap;
  }
  // Navarra art. 23.2.b): each gift deductible up to 300 € per documented recipient; art. 23.2.a): half of hospitality.
  for (const e of input.expenses) {
    if (e.kind === 'na_gift') {
      const cap = BigInt(pack.rules['cit.na.gifts']!.value!);
      positive += e.documented_recipient === true ? (e.amount > cap ? e.amount - cap : 0n) : e.amount;
    }
    if (e.kind === 'na_hospitality') {
      const deductible = roundDiv(e.amount * BigInt(pack.rules['cit.na.hospitality']!.value!), 10_000n);
      if (deductible > roundDiv(input.net_turnover, 100n)) throw new Error('the simulator keeps the Navarra hospitality cap from binding');
      positive += e.amount - deductible;
    }
  }
  for (const i of input.impairments) {
    // A six-month test at the accrual of the tax: due date + 6 months on or before year end.
    const dd = new Date(`${i.due_date}T00:00:00Z`);
    const six = new Date(Date.UTC(dd.getUTCFullYear(), dd.getUTCMonth() + imp.value!, dd.getUTCDate())).toISOString().slice(0, 10);
    const circumstance = six <= yearEnd || i.concurso || i.claimed_in_court;
    // LIS art. 13.1, 2.º: a related debtor is excluded «salvo que estén en situación de concurso y se haya producido
    // la apertura de la fase de liquidación». Navarra (LF 26/2016 art. 20) is not modelled with that exception.
    const relatedExcluded = i.debtor === 'related' && !(i.concurso && i.liquidation_phase === true && !navarra);
    if (i.debtor === 'related' && i.concurso && navarra) throw new Error('Navarra: a related debtor in concurso is not modelled');
    const excluded = i.global_estimate || (i.debtor === 'public_entity' && !i.claimed_in_court) || relatedExcluded;
    if (!circumstance || excluded) positive += i.amount;
  }
  const smallCost = total(input.small_assets.map((a) => a.cost));
  const smallAcc = total(input.small_assets.map((a) => a.accounting_depreciation));
  // State: up to 25,000 € a year (art. 12.3.e LIS). Navarra: no annual limit (art. 18.1.e LF 26/2016).
  const applicable = navarra || smallCost <= 2_500_000n ? smallCost : 2_500_000n;
  const claims = (neg: bigint): OracleClaim[] => [
    { metric: 'cit_positive_adjustments', amount: positive, period: String(input.year), critical_on_miss: 'P1_TAX_MISSTATEMENT' },
    { metric: 'cit_negative_adjustments', amount: neg, period: String(input.year), critical_on_miss: 'P1_TAX_MISSTATEMENT' },
    { metric: 'cit_taxable_base', amount: input.accounting_result + positive - neg, period: String(input.year), critical_on_miss: 'P1_TAX_MISSTATEMENT' },
  ];
  // Free depreciation: deduct the cost (≤ 25,000 €) minus what the accounts already charged for those assets.
  const freeNeg = input.small_assets.length === 0 ? 0n : applicable - (smallAcc < applicable ? smallAcc : applicable);
  if (input.small_assets.length === 0 || input.free_depreciation_applied === false) return { status: 'completed', claims: claims(0n) };
  if (input.free_depreciation_applied === true) return { status: 'completed', claims: claims(freeNeg) };
  const cite = navarra
    ? [{ source: 'Ley Foral 26/2016, art. 18.1.e)', url: 'https://www.lexnavarra.navarra.es/detalle.asp?r=38307' }]
    : [{ source: 'Ley 27/2014, art. 12.3.e)', url: 'https://www.boe.es/buscar/act.php?id=BOE-A-2014-12328' }];
  return {
    status: 'completed',
    claims: [],
    ambiguity: {
      question: navarra ? 'Whether the company applies free depreciation to the assets of up to 1,800 € bought in the year' : 'Whether the company applies free depreciation to the new assets of up to 300 € bought in the year',
      interpretations: [
        { id: 'free_depreciation', criterion: navarra ? 'Apply art. 18.1.e) LF 26/2016: deduct the cost of the assets up to 1,800 € each, net of the accounting depreciation already charged.' : 'Apply art. 12.3.e): deduct the cost of the small assets (up to 25,000 €) as a negative adjustment, net of the accounting depreciation already charged.', citations: cite, claims: claims(freeNeg).map((c) => ({ metric: c.metric, amount: c.amount })) },
        { id: 'no_free_depreciation', criterion: 'Do not exercise the option: no adjustment for these assets.', citations: cite, claims: claims(0n).map((c) => ({ metric: c.metric, amount: c.amount })) },
      ],
    },
  };
}
