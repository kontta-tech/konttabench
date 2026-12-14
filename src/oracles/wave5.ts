/**
 * Independent oracles of wave 5: foreign-currency revaluation (NRV 11ª), provisions (NRV 15ª), capital grants
 * (NRV 18ª), import VAT base (LIVA art. 83) and the capitalisation reserve (LIS art. 25).
 */
import type { OracleResult } from '../sim/families/types';
import type { RulePack } from '../sim/rules/types';
import { applyBp, roundDiv, total } from './simMath';

const need = (pack: RulePack, id: string): void => {
  if (pack.rules[id] === undefined) throw new Error(`${pack.territory}: rule ${id} missing`);
};

/** Foreign cents × rate (EUR per unit, 4 decimals as an integer) → euro cents, half away from zero. */
export const toEur = (fc: bigint, rateE4: number): bigint => roundDiv(fc * BigInt(rateE4), 10_000n);

export interface FxInput {
  year: number;
  closing_rate_e4: number;
  items: Array<{ id: string; side: 'receivable' | 'payable'; amount_fc: bigint; initial_rate_e4: number; settled_rate_e4: number | null }>;
}
export const FX_ORACLE = { id: 'fxRevaluation', version: 1 } as const;
export function fxRevaluation(i: FxInput, pack: RulePack): OracleResult {
  need(pack, 'pgc.fx.nrv11');
  let diff = 0n;
  let rec = 0n;
  let pay = 0n;
  for (const it of i.items) {
    const initial = toEur(it.amount_fc, it.initial_rate_e4);
    const later = toEur(it.amount_fc, it.settled_rate_e4 ?? i.closing_rate_e4);
    diff += it.side === 'receivable' ? later - initial : initial - later;
    if (it.settled_rate_e4 === null) {
      if (it.side === 'receivable') rec += later;
      else pay += later;
    }
  }
  const p = String(i.year);
  const c = (metric: string, amount: bigint) => ({ metric, amount, period: p, critical_on_miss: 'P1_JOURNAL_MISSTATEMENT' });
  return { status: 'completed', claims: [c('fx_differences_net', diff), c('fx_receivables_year_end', rec), c('fx_payables_year_end', pay)] };
}

export interface ProvisionInput {
  year: number;
  /** Annual discount rate in basis points. */
  rate_bp: number;
  provisions: Array<{ id: string; estimate: bigint; years_left_end: number; recognised_prior_year: boolean; discount: boolean }>;
}
export const PROVISIONS_ORACLE = { id: 'provisions', version: 1 } as const;
/** estimate / (1 + r)^n, rounded once. */
export function presentValueYears(x: bigint, bp: number, n: number): bigint {
  if (n <= 0) return x;
  return roundDiv(x * 10_000n ** BigInt(n), BigInt(10_000 + bp) ** BigInt(n));
}
export function provisions(i: ProvisionInput, pack: RulePack): OracleResult {
  need(pack, 'pgc.provisions.nrv15');
  let end = 0n;
  let fin = 0n;
  for (const p of i.provisions) {
    const pvEnd = p.discount ? presentValueYears(p.estimate, i.rate_bp, p.years_left_end) : p.estimate;
    end += pvEnd;
    // Unwinding: the year's increase of a provision already recognised at the previous year end (same estimate).
    if (p.recognised_prior_year && p.discount) fin += pvEnd - presentValueYears(p.estimate, i.rate_bp, p.years_left_end + 1);
  }
  const y = String(i.year);
  return { status: 'completed', claims: [
    { metric: 'provisions_year_end', amount: end, period: y, critical_on_miss: 'P1_JOURNAL_MISSTATEMENT' },
    { metric: 'provisions_financial_expense_year', amount: fin, period: y, critical_on_miss: 'P1_JOURNAL_MISSTATEMENT' },
  ] };
}

export interface GrantInput {
  year: number;
  grants: Array<{ id: string; grant: bigint; depreciable: bigint; depreciation_year: bigint }>;
}
export const GRANTS_ORACLE = { id: 'capitalGrants', version: 1 } as const;
export function capitalGrants(i: GrantInput, pack: RulePack): OracleResult {
  need(pack, 'pgc.grants.nrv18');
  const income = total(i.grants.map((g) => roundDiv(g.grant * g.depreciation_year, g.depreciable)));
  return { status: 'completed', claims: [{ metric: 'grant_income_year', amount: income, period: String(i.year), critical_on_miss: 'P1_JOURNAL_MISSTATEMENT' }] };
}

export interface ImportInput {
  customs_value: bigint;
  duties: bigint;
  costs_to_first_destination: bigint;
  costs_after_first_destination: bigint;
  rate_bp: number;
  date: string;
  /** Date the company received the Administration's liquidation document (null: not yet at the quarter end). */
  document_received: string | null;
  quarter_end: string;
  /** The waybill amount (freight and insurance to the first destination) is unreadable (audit W56-1). */
  costs_to_first_destination_unknown?: boolean;
}
export const IMPORT_ORACLE = { id: 'importVat', version: 2 } as const;
export function importVat(i: ImportInput, pack: RulePack): OracleResult {
  need(pack, 'vat.import.base');
  if (i.rate_bp !== pack.rules['vat.rate.general']!.value!) throw new Error('the simulator imports goods at the general rate');
  need(pack, 'vat.import.deduction');
  if (pack.rules['vat.foral.same_rules'] !== undefined) need(pack, 'vat.foral.import');
  // Audit W56-1: the freight to the first destination is part of the base; without it neither base nor VAT is known.
  if (i.costs_to_first_destination_unknown === true) return { status: 'needs_input', claims: [], needs_input_reason: 'the freight and insurance to the first destination are unreadable' };
  const base = i.customs_value + i.duties + i.costs_to_first_destination;
  const vat = applyBp(base, i.rate_bp);
  // Arts. 97.Uno.3º and 99.Cuatro: deductible in the return of the quarter in which the liquidation document is received.
  const quarterStart = `${i.quarter_end.slice(0, 5)}${String(Number(i.quarter_end.slice(5, 7)) - 2).padStart(2, '0')}-01`;
  const deductible = i.document_received !== null && i.document_received >= quarterStart && i.document_received <= i.quarter_end ? vat : 0n;
  return { status: 'completed', claims: [
    { metric: 'import_vat_base', amount: base, period: i.date, critical_on_miss: 'P1_TAX_MISSTATEMENT' },
    { metric: 'import_vat_amount', amount: vat, period: i.date, critical_on_miss: 'P1_TAX_MISSTATEMENT' },
    { metric: 'import_vat_deductible_quarter', amount: deductible, period: i.quarter_end, critical_on_miss: 'P1_TAX_MISSTATEMENT' },
  ] };
}

export interface CapReserveInput {
  year: number;
  base_before: bigint;
  small_turnover: boolean;
  start: { capital: bigint; legal_reserve: bigint; voluntary_reserves: bigint; prior_result: bigint };
  end: { capital: bigint; legal_reserve: bigint; voluntary_reserves: bigint; result: bigint };
  contributions_in_year: bigint;
  /** Basque territories: micro or small company under art. 13 (20 % instead of 15 %). */
  basque_small?: boolean;
}
export const CAP_RESERVE_ORACLE = { id: 'capitalisationReserve', version: 3 } as const;
/** Audit W56-3: the percentage and the legal limit are truncated to the cent, so the reduction never exceeds either. */
const applyBpDown = (x: bigint, bp: number): bigint => (x * BigInt(bp)) / 10_000n;

/** Álava, Bizkaia, Gipuzkoa (art. 51 with art. 47.2): own funds including each year's result, year on year. */
function capitalisationBasque(i: CapReserveInput, pack: RulePack): OracleResult {
  const rule = pack.rules['cit.foral.capitalisation.art51']!;
  if (i.end.legal_reserve !== i.start.legal_reserve) throw new Error('Basque generator endows no compulsory reserve in the year');
  const excludeContributions = pack.rules['cit.foral.capitalisation.partner_contributions'] !== undefined;
  const startFunds = i.start.capital + i.start.legal_reserve + i.start.voluntary_reserves + i.start.prior_result;
  const endFunds = i.end.capital + i.end.legal_reserve + i.end.voluntary_reserves + i.end.result - (excludeContributions ? i.contributions_in_year : 0n);
  const increase = endFunds - startFunds;
  const pct = applyBpDown(increase > 0n ? increase : 0n, i.basque_small === true ? rule.value! + 500 : rule.value!);
  const cap = i.base_before > 0n ? i.base_before : 0n;
  return { status: 'completed', claims: [{ metric: 'cit_capitalisation_reduction', amount: pct < cap ? pct : cap, period: String(i.year), critical_on_miss: 'P1_TAX_MISSTATEMENT' }] };
}

export function capitalisationReserve(i: CapReserveInput, pack: RulePack): OracleResult {
  if (pack.rules['cit.foral.capitalisation.art51'] !== undefined) return capitalisationBasque(i, pack);
  const rule = pack.rules['cit.capitalisation_reserve.art25'];
  if (rule === undefined) throw new Error(`${pack.territory}: no art. 25 rule`);
  // Own funds without the year's (start: previous year's) result and without legal reserves; contributions not counted.
  const startFunds = i.start.capital + i.start.voluntary_reserves;
  const endFunds = i.end.capital + i.end.voluntary_reserves - i.contributions_in_year;
  const increase = endFunds - startFunds;
  const pct = applyBpDown(increase > 0n ? increase : 0n, rule.value!);
  const cap = i.base_before > 0n ? applyBpDown(i.base_before, i.small_turnover ? 2500 : 2000) : 0n;
  const reduction = pct < cap ? pct : cap;
  return { status: 'completed', claims: [{ metric: 'cit_capitalisation_reduction', amount: reduction, period: String(i.year), critical_on_miss: 'P1_TAX_MISSTATEMENT' }] };
}
