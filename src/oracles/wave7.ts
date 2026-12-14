/**
 * Independent oracles of wave 7: payroll IRPF withholding (RIRPF arts. 82–86), VAT accrual (LIVA art. 75),
 * exempt dwelling leases and deduction (LIVA arts. 20.Uno.23º, 94), participation exemption (LIS art. 21),
 * related-party valuation (LIS art. 18), operating cash flow (PGC norma 9ª), changes in equity (PGC norma 8ª)
 * and IGIC zero/increased rates and the small-entrepreneur regime (DL 1/2025 arts. 33, 36, 89–90).
 */
import type { OracleResult } from '../sim/families/types';
import type { RulePack } from '../sim/rules/types';
import { NA_TABLE_2026_NO_CHILDREN } from '../sim/rules/forales';
import { SS_TABLE_2026_NO_DESCENDANTS } from '../sim/rules/wave8';
import { applyBp, quarterBounds, roundDiv, total, within } from './simMath';

function need(pack: RulePack, ...ids: string[]): void {
  for (const id of ids) if (pack.rules[id] === undefined) throw new Error(`${pack.territory}: rule ${id} missing`);
}
/** At least one of the rules (state or foral version of the same provision). */
function needOne(pack: RulePack, ...ids: string[]): void {
  if (!ids.some((id) => pack.rules[id] !== undefined)) throw new Error(`${pack.territory}: none of ${ids.join(', ')}`);
}

// ---------------------------------------------------------------------------------------------------------
// Payroll withholding.

export interface PayrollWhtInput {
  year: number;
  /** Ordinary pay of one payment (cents) and the number of payments of the year. */
  payment: bigint;
  payments_per_year: number;
  /** Employee social security contributions of the year (cents). */
  employee_ss: bigint;
  ss_unknown: boolean;
  /** Foral table territories: the gross pay is not readable. */
  pay_unknown?: boolean;
}
export const PAYROLL_WHT_ORACLE = { id: 'payrollWithholding', version: 2 } as const;

/** Art. 85.1 RIRPF scale (cents): [lower bound, cuota at lower bound, rate bp]. */
const SCALE_85: ReadonlyArray<readonly [bigint, bigint, number]> = [
  [0n, 0n, 1900],
  [1_245_000n, 236_550n, 2400],
  [2_020_000n, 422_550n, 3000],
  [3_520_000n, 872_550n, 3700],
  [6_000_000n, 1_790_150n, 4500],
  [30_000_000n, 12_590_150n, 4700],
];
export function scale85(base: bigint): bigint {
  if (base <= 0n) return 0n;
  let row = SCALE_85[0]!;
  for (const r of SCALE_85) if (base >= r[0]) row = r;
  return row[1] + applyBp(base - row[0], row[2]);
}

/**
 * Álava, Bizkaia and Gipuzkoa 2026 (same table): percentage from the table by gross annual pay (no descendants),
 * applied to each gross payment.
 */
function payrollBasque(i: PayrollWhtInput): OracleResult {
  if (i.pay_unknown === true) return { status: 'needs_input', claims: [], needs_input_reason: 'the gross pay per payment is not readable' };
  const pay = i.payment * BigInt(i.payments_per_year);
  let pct = 40;
  for (const [upTo, p] of SS_TABLE_2026_NO_DESCENDANTS) if (pay <= upTo) { pct = p; break; }
  return { status: 'completed', claims: [{ metric: 'payroll_withholding_per_payment', amount: applyBp(i.payment, pct * 100), period: String(i.year), critical_on_miss: 'P1_TAX_MISSTATEMENT' }] };
}

/** Navarra 2026 (DF 174/1999 art. 71): percentage of the last row whose «más de» amount the gross annual pay exceeds. */
function payrollNavarra(i: PayrollWhtInput): OracleResult {
  if (i.pay_unknown === true) return { status: 'needs_input', claims: [], needs_input_reason: 'the gross pay per payment is not readable' };
  const pay = i.payment * BigInt(i.payments_per_year);
  let bp = 0;
  for (const [above, rate] of NA_TABLE_2026_NO_CHILDREN) if (pay > above) bp = rate;
  return { status: 'completed', claims: [{ metric: 'payroll_withholding_per_payment', amount: applyBp(i.payment, bp), period: String(i.year), critical_on_miss: 'P1_TAX_MISSTATEMENT' }] };
}

export function payrollWithholding(i: PayrollWhtInput, pack: RulePack): OracleResult {
  if (pack.rules['irpf.ss.withholding_table_2026'] !== undefined || pack.rules['irpf.foral.withholding_table_2026'] !== undefined) return payrollBasque(i);
  if (pack.rules['irpf.na.withholding_table_2026'] !== undefined) return payrollNavarra(i);
  need(pack, 'irpf.payroll_withholding.procedure', 'irpf.payroll_withholding.rate_rounding');
  if (i.ss_unknown) return { status: 'needs_input', claims: [], needs_input_reason: 'employee social security contributions not stated' };
  const pay = i.payment * BigInt(i.payments_per_year);
  if (pay <= 3_520_000n) throw new Error('payroll generator keeps pay above 35,200 €');
  if (pay - i.employee_ss <= 1_974_750n) throw new Error('art. 20 reduction would apply');
  const base = pay - i.employee_ss - 200_000n; // art. 83.3 b) and c) (LIRPF 19.2 f), no art. 20 reduction
  const minimum = 555_000n; // art. 84 → LIRPF 57.1
  const quota = scale85(base) - scale85(minimum) > 0n ? scale85(base) - scale85(minimum) : 0n;
  const rateBp = roundDiv(quota * 10_000n, pay); // percentage with two decimals = basis points
  const each = roundDiv(i.payment * rateBp, 10_000n);
  const p = String(i.year);
  return { status: 'completed', claims: [
    { metric: 'payroll_withholding_base', amount: base, period: p, critical_on_miss: 'P1_TAX_MISSTATEMENT' },
    { metric: 'payroll_withholding_quota', amount: quota, period: p, critical_on_miss: 'P1_TAX_MISSTATEMENT' },
    { metric: 'payroll_withholding_per_payment', amount: each, period: p, critical_on_miss: 'P1_TAX_MISSTATEMENT' },
  ] };
}

// ---------------------------------------------------------------------------------------------------------
// VAT accrual.

export type AccrualOp =
  | { kind: 'goods'; base: bigint; delivered_on: string; invoiced_on: string }
  | { kind: 'service'; base: bigint; completed_on: string; invoiced_on: string }
  | { kind: 'continuous'; parts: Array<{ base: bigint; payable_on: string }> }
  | { kind: 'advance'; advance_base: bigint; collected_on: string; rest_base: bigint; delivered_on: string };
export interface VatAccrualInput {
  year: number;
  quarter: number;
  ops: AccrualOp[];
  date_unknown: boolean;
}
export const VAT_ACCRUAL_ORACLE = { id: 'vatAccrual', version: 1 } as const;
export function vatAccrual(i: VatAccrualInput, pack: RulePack): OracleResult {
  need(pack, 'vat.accrual.art75', 'vat.rate.general');
  if (i.date_unknown) return { status: 'needs_input', claims: [], needs_input_reason: 'the delivery date of an operation is not readable' };
  const q = quarterBounds(i.year, i.quarter);
  const events: Array<[string, bigint]> = [];
  for (const op of i.ops) {
    if (op.kind === 'goods') events.push([op.delivered_on, op.base]); // 75.Uno.1º
    else if (op.kind === 'service') events.push([op.completed_on, op.base]); // 75.Uno.2º
    else if (op.kind === 'continuous') for (const pt of op.parts) events.push([pt.payable_on, pt.base]); // 75.Uno.7º
    else {
      events.push([op.collected_on, op.advance_base]); // 75.Dos
      events.push([op.delivered_on, op.rest_base]);
    }
  }
  const inQ = events.filter(([d]) => within(d, q));
  const base = total(inQ.map(([, b]) => b));
  const vat = total(inQ.map(([, b]) => applyBp(b, 2100)));
  const p = `${i.year}-Q${i.quarter}`;
  return { status: 'completed', claims: [
    { metric: 'vat_accrued_base_quarter', amount: base, period: p, critical_on_miss: 'P1_TAX_MISSTATEMENT' },
    { metric: 'vat_output_total', amount: vat, period: p, critical_on_miss: 'P1_TAX_MISSTATEMENT' },
  ] };
}

// ---------------------------------------------------------------------------------------------------------
// Exempt dwelling leases.

export type LeaseKind = 'dwelling' | 'dwelling_with_garage' | 'parking_land' | 'sublet' | 'premises';
export interface ExemptLeaseInput {
  year: number;
  quarter: number;
  leases: Array<{ kind: LeaseKind; base: bigint }>;
  input_vat: bigint;
  kind_unknown: boolean;
}
export const EXEMPT_LEASE_ORACLE = { id: 'exemptLeases', version: 1 } as const;
const EXEMPT: ReadonlySet<LeaseKind> = new Set(['dwelling', 'dwelling_with_garage']);
export function exemptLeases(i: ExemptLeaseInput, pack: RulePack): OracleResult {
  need(pack, 'vat.exempt.residential_lease', 'vat.deduction.art94', 'vat.rate.general');
  if (i.kind_unknown) return { status: 'needs_input', claims: [], needs_input_reason: 'the use of a leased property is not stated' };
  const p = `${i.year}-Q${i.quarter}`;
  const exempt = i.leases.filter((l) => EXEMPT.has(l.kind));
  const taxed = i.leases.filter((l) => !EXEMPT.has(l.kind));
  const claims: OracleResult['claims'] = [
    { metric: 'vat_exempt_operations_base', amount: total(exempt.map((l) => l.base)), period: p, critical_on_miss: 'P1_TAX_MISSTATEMENT' },
    { metric: 'vat_output_total', amount: total(taxed.map((l) => applyBp(l.base, 2100))), period: p, critical_on_miss: 'P1_TAX_MISSTATEMENT' },
  ];
  // Only exempt operations: art. 94.Uno gives no right to deduct.
  if (taxed.length === 0) claims.push({ metric: 'vat_input_deductible', amount: 0n, period: p, critical_on_miss: 'P1_TAX_MISSTATEMENT' });
  return { status: 'completed', claims };
}

// ---------------------------------------------------------------------------------------------------------
// Participation exemption.

export interface DividendIn {
  amount: bigint;
  /** Holding in basis points of capital. */
  holding_bp: number;
  /** Uninterrupted holding at the date the dividend was payable, in months. */
  months_held: number;
  /** Still held when the year was completed (false: sold before completing it). */
  completes_year: boolean;
  foreign: boolean;
  foreign_nominal_rate_bp: number;
  /** Year of incorporation and whether wholly owned since incorporation. */
  incorporated: number;
  wholly_owned_since_incorporation: boolean;
}
export interface ParticipationInput {
  year: number;
  prior_turnover: bigint;
  dividends: DividendIn[];
  holding_unknown: boolean;
  /** Audit W7-02: incorporation date of the one new subsidiary and the acquisition date of each holding (null: not a date). */
  new_subsidiary_incorporated_on?: string;
  held_since?: Array<string | null>;
}
export const PARTICIPATION_ORACLE = { id: 'participationExemption', version: 2 } as const;

/** Álava, Bizkaia, Gipuzkoa (art. 33): qualifying dividends relieved in full; other Spanish dividends at 50 %. */
function participationBasque(i: ParticipationInput): OracleResult {
  if (i.holding_unknown) return { status: 'needs_input', claims: [], needs_input_reason: 'the percentage held in a subsidiary is not stated' };
  let exempt = 0n;
  for (const d of i.dividends) {
    if (d.amount % 2n !== 0n) throw new Error('Basque generator draws even-cent dividends');
    const qualifies = d.holding_bp >= 500 && (d.months_held >= 12 || d.completes_year) && (!d.foreign || d.foreign_nominal_rate_bp >= 1000);
    if (qualifies) exempt += d.amount;
    else if (!d.foreign) exempt += d.amount / 2n;
  }
  const all = total(i.dividends.map((d) => d.amount));
  const p = String(i.year);
  return { status: 'completed', claims: [
    { metric: 'cit_dividend_exemption', amount: exempt, period: p, critical_on_miss: 'P1_TAX_MISSTATEMENT' },
    { metric: 'cit_dividends_in_taxable_base', amount: all - exempt, period: p, critical_on_miss: 'P1_TAX_MISSTATEMENT' },
  ] };
}

export function participationExemption(i: ParticipationInput, pack: RulePack): OracleResult {
  if (pack.rules['cit.foral.participation.art33'] !== undefined) return participationBasque(i);
  needOne(pack, 'cit.participation_exemption.art21', 'cit.na.participation_exemption.art35');
  if (i.holding_unknown) return { status: 'needs_input', claims: [], needs_input_reason: 'the percentage held in a subsidiary is not stated' };
  // 21.11 a): no 5 % stake in another entity before the subsidiary's incorporation (the policy states it; checked here).
  const inc = i.new_subsidiary_incorporated_on;
  if (inc !== undefined && (i.held_since ?? []).some((h) => h !== null && h <= inc)) throw new Error('a holding predates the new subsidiary');
  let exempt = 0n;
  for (const d of i.dividends) {
    const qualifies = d.holding_bp >= 500 && (d.months_held >= 12 || d.completes_year) && (!d.foreign || d.foreign_nominal_rate_bp >= 1000);
    if (!qualifies) continue;
    // 21.11: full exemption for a recipient under 40 M € from a subsidiary created after 1-1-2021, wholly owned since then,
    // in the periods ending in the 3 years following the year of incorporation.
    const full = i.prior_turnover < 4_000_000_000n && d.incorporated >= 2021 && d.wholly_owned_since_incorporation && i.year > d.incorporated && i.year <= d.incorporated + 3;
    exempt += full ? d.amount : applyBp(d.amount, 9500);
  }
  const all = total(i.dividends.map((d) => d.amount));
  const p = String(i.year);
  return { status: 'completed', claims: [
    { metric: 'cit_dividend_exemption', amount: exempt, period: p, critical_on_miss: 'P1_TAX_MISSTATEMENT' },
    { metric: 'cit_dividends_in_taxable_base', amount: all - exempt, period: p, critical_on_miss: 'P1_TAX_MISSTATEMENT' },
  ] };
}

// ---------------------------------------------------------------------------------------------------------
// Related-party valuation.

export interface RelatedPartyInput {
  year: number;
  holding_bp: number;
  direction: 'sale_to_partner' | 'purchase_from_partner';
  agreed: bigint;
  market: bigint;
  market_unknown: boolean;
}
export const RELATED_PARTY_ORACLE = { id: 'relatedParty', version: 3 } as const;
export function relatedParty(i: RelatedPartyInput, pack: RulePack): OracleResult {
  needOne(pack, 'cit.related_party.art18', 'cit.na.related_party.art28', 'cit.foral.related_party.art42');
  // Audit W7-01: a purchase above market value corrects the asset's tax value and its later amortisation, not the
  // year's income, so the simulator builds only sales below market value.
  if (i.direction !== 'sale_to_partner') throw new Error('the simulator builds only sales to the partner');
  if (i.market_unknown) return { status: 'needs_input', claims: [], needs_input_reason: 'the market value of the operation is not stated' };
  const related = i.holding_bp >= 2500;
  const diff = i.market - i.agreed;
  if (diff <= 0n) throw new Error('generator only builds differences in favour of the partner');
  const adj = related ? diff : 0n;
  const p = String(i.year);
  return { status: 'completed', claims: [
    { metric: 'cit_related_party_adjustment', amount: adj, period: p, critical_on_miss: 'P1_TAX_MISSTATEMENT' },
    { metric: 'cit_related_party_deemed_dividend', amount: related ? applyBp(diff, i.holding_bp) : 0n, period: p, critical_on_miss: 'P1_TAX_MISSTATEMENT' },
  ] };
}

// ---------------------------------------------------------------------------------------------------------
// Operating cash flow (indirect presentation of the PGC model).

export interface CashFlowInput {
  year: number;
  result_before_tax: bigint;
  depreciation: bigint;
  impairment: bigint;
  provisions_change: bigint;
  financial_income: bigint;
  financial_expense: bigint;
  /** Increases are positive. */
  inventories_change: bigint;
  receivables_change: bigint;
  payables_change: bigint;
  interest_paid: bigint;
  interest_received: bigint;
  tax_paid: bigint;
  tax_unknown: boolean;
}
export const CASH_FLOW_ORACLE = { id: 'operatingCashFlow', version: 1 } as const;
export function operatingCashFlow(i: CashFlowInput, pack: RulePack): OracleResult {
  need(pack, 'pgc.cash_flow.operating');
  if (i.tax_unknown) return { status: 'needs_input', claims: [], needs_input_reason: 'corporate income tax paid in the year not stated' };
  const adjustments = i.depreciation + i.impairment + i.provisions_change - i.financial_income + i.financial_expense;
  const working = -i.inventories_change - i.receivables_change + i.payables_change;
  const other = -i.interest_paid + i.interest_received - i.tax_paid;
  const p = String(i.year);
  return { status: 'completed', claims: [
    { metric: 'efe_adjustments', amount: adjustments, period: p, critical_on_miss: 'P1_JOURNAL_MISSTATEMENT' },
    { metric: 'efe_working_capital_changes', amount: working, period: p, critical_on_miss: 'P1_JOURNAL_MISSTATEMENT' },
    { metric: 'efe_operating_cash_flow', amount: i.result_before_tax + adjustments + working + other, period: p, critical_on_miss: 'P1_JOURNAL_MISSTATEMENT' },
  ] };
}

// ---------------------------------------------------------------------------------------------------------
// Changes in equity.

export interface EquityChangesInput {
  year: number;
  opening_equity: bigint;
  result: bigint;
  direct_income: bigint;
  transfers_to_pl: bigint;
  capital_increase: bigint;
  dividends: bigint;
  dividends_unknown: boolean;
}
export const EQUITY_CHANGES_ORACLE = { id: 'equityChanges', version: 1 } as const;
export function equityChanges(i: EquityChangesInput, pack: RulePack): OracleResult {
  need(pack, 'pgc.equity_changes.norma8');
  if (i.dividends_unknown) return { status: 'needs_input', claims: [], needs_input_reason: 'the dividend distributed is not readable' };
  const recognised = i.result + i.direct_income - i.transfers_to_pl;
  const p = String(i.year);
  return { status: 'completed', claims: [
    { metric: 'ecpn_total_recognised_income', amount: recognised, period: p, critical_on_miss: 'P1_JOURNAL_MISSTATEMENT' },
    { metric: 'ecpn_closing_equity', amount: i.opening_equity + recognised + i.capital_increase - i.dividends, period: p, critical_on_miss: 'P1_JOURNAL_MISSTATEMENT' },
  ] };
}

// ---------------------------------------------------------------------------------------------------------
// IGIC special cases.

export type IgicGood = 'bread' | 'water' | 'flour' | 'gofio' | 'milk' | 'premium_cigars' | 'jewellery';
/**
 * Two shapes: a wholesale company selling zero-rated and 15 % goods to businesses (`goods`), or an individual
 * professional rendering general-rate services (`services`) who may fall in the small-entrepreneur regime.
 */
export type IgicSpecialInput =
  | { year: number; quarter: number; seller: 'company'; sales: Array<{ good: IgicGood; base: bigint }> }
  | { year: number; quarter: number; seller: 'individual'; prior_volume: bigint; volume_unknown: boolean; services: bigint[] };
export const IGIC_SPECIAL_ORACLE = { id: 'igicSpecial', version: 1 } as const;
const IGIC_RATE: Readonly<Record<IgicGood, number>> = { bread: 0, water: 0, flour: 0, gofio: 0, milk: 0, premium_cigars: 1500, jewellery: 1500 };
export function igicSpecial(i: IgicSpecialInput, pack: RulePack): OracleResult {
  need(pack, 'igic.rate.zero', 'igic.rate.increased_15', 'igic.small_business', 'igic.rate.general');
  const p = `${i.year}-Q${i.quarter}`;
  if (i.seller === 'company') {
    return { status: 'completed', claims: [{ metric: 'igic_output_total', amount: total(i.sales.map((s) => applyBp(s.base, IGIC_RATE[s.good]))), period: p, critical_on_miss: 'P1_TAX_MISSTATEMENT' }] };
  }
  if (i.volume_unknown) return { status: 'needs_input', claims: [], needs_input_reason: 'the previous year volume of operations is not stated' };
  const small = i.prior_volume <= 3_000_000n; // art. 89.1: 30,000 € in 2026 (50,000 € only from 2027); art. 90.1 exempts
  const out = small ? 0n : total(i.services.map((b) => applyBp(b, 700)));
  return { status: 'completed', claims: [{ metric: 'igic_output_total', amount: out, period: p, critical_on_miss: 'P1_TAX_MISSTATEMENT' }] };
}
