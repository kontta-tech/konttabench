/**
 * Independent oracles of wave 6: corporate tax quota with the 2026 rates (LIS art. 29.1, DT 44ª, art. 101),
 * loans at amortised cost (PGC NRV 9ª.3.1) and receivable impairment (NRV 9ª.2.2.3).
 */
import type { OracleResult } from '../sim/families/types';
import type { RulePack } from '../sim/rules/types';
import { applyBp, total } from './simMath';

export interface CitQuotaInput {
  year: number;
  taxable_base: bigint;
  /** Net turnover of the previous tax period. */
  prior_turnover: bigint;
  /** Net turnover of the period (Navarra: the small/micro rates need it to be at least 50 % of the base). */
  current_turnover?: bigint;
  /** Basque territories: total assets and average headcount of the previous period (`prior_turnover` is then its volume of operations). */
  prior_assets?: bigint;
  prior_headcount?: number;
}
export const CIT_QUOTA_ORACLE = { id: 'citQuota', version: 2 } as const;

/** Álava, Bizkaia, Gipuzkoa (art. 56.1 and art. 13 of each Norma Foral): 20 % micro and small, 24 % otherwise. */
function citQuotaBasque(i: CitQuotaInput, pack: RulePack): OracleResult {
  if (i.prior_assets === undefined || i.prior_headcount === undefined) throw new Error('Basque generator states assets and headcount');
  const ten = 1_000_000_000n;
  if ((i.prior_turnover <= ten) !== (i.prior_assets <= ten)) throw new Error('Basque generator keeps assets and volume on the same side of 10 M €');
  const small = i.prior_turnover <= ten && i.prior_headcount < 50;
  if (!small && (i.prior_headcount >= 250 || i.prior_assets > 4_300_000_000n || i.prior_turnover > 5_000_000_000n)) throw new Error('Basque generator draws small and medium companies only');
  const base = i.taxable_base > 0n ? i.taxable_base : 0n;
  const quota = applyBp(base, small ? 2000 : pack.rules['cit.foral.rates']!.value!);
  return { status: 'completed', claims: [{ metric: 'cit_cuota_integra', amount: quota, period: String(i.year), critical_on_miss: 'P1_TAX_MISSTATEMENT' }] };
}
/** Navarra (LF 26/2016 arts. 12 and 51.1.b): 19 % microenterprise, 23 % small company. */
function citQuotaNavarra(i: CitQuotaInput): OracleResult {
  const base = i.taxable_base > 0n ? i.taxable_base : 0n;
  if (i.prior_turnover >= 2_000_000_000n) throw new Error('Navarra generator keeps companies small (below 20 M €)');
  if (i.current_turnover === undefined || i.current_turnover * 2n < base) throw new Error('Navarra generator keeps turnover at least 50 % of the base');
  const quota = applyBp(base, i.prior_turnover <= 100_000_000n ? 1900 : 2300);
  return { status: 'completed', claims: [{ metric: 'cit_cuota_integra', amount: quota, period: String(i.year), critical_on_miss: 'P1_TAX_MISSTATEMENT' }] };
}

export function citQuota(i: CitQuotaInput, pack: RulePack): OracleResult {
  if (pack.rules['cit.na.rates'] !== undefined) return citQuotaNavarra(i);
  if (pack.rules['cit.foral.rates'] !== undefined) return citQuotaBasque(i, pack);
  if (pack.rules['cit.rates.2026'] === undefined) throw new Error(`${pack.territory}: no 2026 rates`);
  const base = i.taxable_base > 0n ? i.taxable_base : 0n;
  let quota: bigint;
  if (i.prior_turnover < 100_000_000n) {
    const first = base < 5_000_000n ? base : 5_000_000n; // 50,000 € at 19 %, the rest at 21 %
    quota = applyBp(first, 1900) + applyBp(base - first, 2100);
  } else if (i.prior_turnover < 1_000_000_000n) quota = applyBp(base, 2300);
  else quota = applyBp(base, 2500);
  return { status: 'completed', claims: [{ metric: 'cit_cuota_integra', amount: quota, period: String(i.year), critical_on_miss: 'P1_TAX_MISSTATEMENT' }] };
}

export interface LoanAcInput {
  year: number;
  principal: bigint;
  fees: bigint;
  /** Monthly payments (interest + principal) from the bank schedule, first one at the end of `start_month`. */
  payments: bigint[];
  start_month: number;
  fees_unknown: boolean;
}
export const LOAN_AC_ORACLE = { id: 'loanAmortisedCost', version: 2 } as const;

/** Monthly effective rate: the one at which the payments discount to the net amount received (bisection). */
export function effectiveMonthlyRate(net: number, payments: number[]): number {
  let lo = 0;
  let hi = 1;
  const pv = (r: number) => payments.reduce((s, p, k) => s + p / (1 + r) ** (k + 1), 0);
  for (let it = 0; it < 200; it++) {
    const mid = (lo + hi) / 2;
    if (pv(mid) > net) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/**
 * The method the case prompt states: effective monthly rate found by bisection and rounded to 8 decimals,
 * returned as an integer in units of 1e-8 (10_000_000n = 10 %).
 */
export function effectiveMonthlyRate8(net: bigint, payments: bigint[]): bigint {
  return BigInt(Math.round(effectiveMonthlyRate(Number(net), payments.map(Number)) * 1e8));
}

const RATE_UNIT = 100_000_000n;
const roundUnits = (num: bigint): bigint => (num >= 0n ? (num + RATE_UNIT / 2n) / RATE_UNIT : -((-num + RATE_UNIT / 2n) / RATE_UNIT));

export function loanAmortisedCost(i: LoanAcInput, pack: RulePack): OracleResult {
  if (pack.rules['pgc.amortised_cost.nrv9'] === undefined) throw new Error('PGC rule missing');
  if (i.fees_unknown) return { status: 'needs_input', claims: [], needs_input_reason: 'the arrangement fee is not readable' };
  const initial = i.principal - i.fees;
  const rate = effectiveMonthlyRate8(initial, i.payments);
  let carrying = initial;
  let interest = 0n;
  for (let k = 0; k < i.payments.length && i.start_month + k <= 12; k++) {
    // Interest of each month = opening balance × rate (8 decimals), rounded to the cent.
    const it = roundUnits(carrying * rate);
    interest += it;
    carrying += it - i.payments[k]!;
  }
  const p = String(i.year);
  // Tolerance 0.10 €: the method is fully specified, so only a last-decimal difference in the rate
  // (1e-8 × at most 300,000 € × 12 months ≈ 0.04 €) can separate a correct answer from this one.
  return { status: 'completed', claims: [
    { metric: 'loan_initial_carrying_amount', amount: initial, period: p, critical_on_miss: 'P1_JOURNAL_MISSTATEMENT' },
    { metric: 'loan_interest_expense_year', amount: interest, period: p, tolerance: 10n, critical_on_miss: 'P1_JOURNAL_MISSTATEMENT' },
    { metric: 'loan_carrying_amount_year_end', amount: carrying, period: p, tolerance: 10n, critical_on_miss: 'P1_JOURNAL_MISSTATEMENT' },
  ] };
}

export interface ImpairmentInput {
  year: number;
  receivables: Array<{ id: string; nominal: bigint; evidence: boolean; expected_recovery: bigint; recovery_unknown: boolean }>;
}
export const IMPAIRMENT_ORACLE = { id: 'receivableImpairment', version: 1 } as const;
export function receivableImpairment(i: ImpairmentInput, pack: RulePack): OracleResult {
  if (pack.rules['pgc.receivable_impairment.nrv9'] === undefined) throw new Error('PGC rule missing');
  if (i.receivables.some((x) => x.evidence && x.recovery_unknown)) return { status: 'needs_input', claims: [], needs_input_reason: 'expected recovery of an impaired receivable not stated' };
  const loss = total(i.receivables.filter((x) => x.evidence).map((x) => (x.nominal > x.expected_recovery ? x.nominal - x.expected_recovery : 0n)));
  const p = String(i.year);
  return { status: 'completed', claims: [
    { metric: 'receivable_impairment_loss', amount: loss, period: p, critical_on_miss: 'P1_JOURNAL_MISSTATEMENT' },
    { metric: 'receivables_net_year_end', amount: total(i.receivables.map((x) => x.nominal)) - loss, period: p, critical_on_miss: 'P1_JOURNAL_MISSTATEMENT' },
  ] };
}
