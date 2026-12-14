/**
 * Independent oracles of wave 9: place of supply of services (LIVA 69–70), intra-EU B2C electronic services and
 * the OSS limit (70.Uno.8º, 73, 163 unvicies), cash-accounting regime (163 terdecies), advance payments (75.Dos),
 * deferred taxes (NRV 13ª), disposal of fixed assets (NRV 2ª.3), legal reserve and dividends (LSC 273–274) and
 * the self-employed simplified direct estimation (RIRPF 30).
 */
import type { OracleResult } from '../sim/families/types';
import type { RulePack } from '../sim/rules/types';
import { applyBp, quarterBounds, roundDiv, total, within } from './simMath';

function need(pack: RulePack, ...ids: string[]): void {
  for (const id of ids) if (pack.rules[id] === undefined) throw new Error(`${pack.territory}: rule ${id} missing`);
}
const q = (year: number, quarter: number) => `${year}-Q${quarter}`;

// ---------------------------------------------------------------------------------------------------------
export type Where = 'ES' | 'EU' | 'NON_EU' | 'CANARIAS';
export interface PlaceInput {
  year: number;
  quarter: number;
  services: Array<{ kind: 'consulting' | 'architect_spanish_property'; recipient: 'business' | 'consumer'; where: Where; base: bigint }>;
}
export const PLACE_ORACLE = { id: 'placeOfSupply', version: 1 } as const;
export function placeOfSupply(i: PlaceInput, pack: RulePack): OracleResult {
  need(pack, 'vat.place.services.art69', 'vat.place.real_estate.art70', 'vat.rate.general');
  const located = (s: PlaceInput['services'][number]): boolean => {
    if (s.kind === 'architect_spanish_property') return true; // 70.Uno.1º c)
    if (s.recipient === 'business') return s.where === 'ES'; // 69.Uno.1º
    return s.where !== 'NON_EU'; // 69.Uno.2º, except 69.Dos d) outside the Community (Canarias stays)
  };
  const inside = i.services.filter(located);
  const outside = i.services.filter((s) => !located(s));
  return { status: 'completed', claims: [
    { metric: 'vat_output_total', amount: total(inside.map((s) => applyBp(s.base, 2100))), period: q(i.year, i.quarter), critical_on_miss: 'P1_TAX_MISSTATEMENT' },
    { metric: 'vat_base_not_located_in_spain', amount: total(outside.map((s) => s.base)), period: q(i.year, i.quarter), critical_on_miss: 'P1_TAX_MISSTATEMENT' },
  ] };
}

// ---------------------------------------------------------------------------------------------------------
export interface OssInput {
  year: number;
  quarter: number;
  /** Intra-EU B2C electronic services (excluding VAT) of the previous year and of the current year up to the quarter end. */
  prior_year_eu_b2c: bigint;
  current_year_eu_b2c: bigint;
  sales: Array<{ consumer_in: 'ES' | 'EU'; base: bigint }>;
}
export const OSS_ORACLE = { id: 'ossElectronic', version: 1 } as const;
export function ossElectronic(i: OssInput, pack: RulePack): OracleResult {
  need(pack, 'vat.place.electronic_b2c.art70_73', 'vat.place.services.art69', 'vat.rate.general');
  if (pack.rules['vat.foral.same_rules'] !== undefined) need(pack, 'vat.foral.oss');
  const destination = i.prior_year_eu_b2c > 1_000_000n;
  if (!destination && i.current_year_eu_b2c > 1_000_000n) throw new Error('generator never crosses the limit in the current year');
  const spain = i.sales.filter((s) => s.consumer_in === 'ES' || !destination);
  const oss = i.sales.filter((s) => s.consumer_in === 'EU' && destination);
  return { status: 'completed', claims: [
    { metric: 'vat_output_total', amount: total(spain.map((s) => applyBp(s.base, 2100))), period: q(i.year, i.quarter), critical_on_miss: 'P1_TAX_MISSTATEMENT' },
    { metric: 'oss_taxable_base', amount: total(oss.map((s) => s.base)), period: q(i.year, i.quarter), critical_on_miss: 'P1_WRONG_JURISDICTION' },
  ] };
}

// ---------------------------------------------------------------------------------------------------------
export interface CashInvoice {
  issued_on: string;
  vat: bigint;
  /** Collections (sales) or payments (purchases), each a whole percentage of the invoice. */
  events: Array<{ date: string; pct: number }>;
}
export interface CashAccountingInput {
  year: number;
  quarter: number;
  sales: CashInvoice[];
  purchases: CashInvoice[];
}
export const CASH_ACCOUNTING_ORACLE = { id: 'cashAccounting', version: 4 } as const;
function accruedInQuarter(inv: CashInvoice, period: [string, string]): bigint {
  // 163 terdecies: 31 December of the year after the operation for what was not collected / paid by then.
  const backstop = `${Number(inv.issued_on.slice(0, 4)) + 1}-12-31`;
  let paid = 0;
  let done = 0n; // VAT already attributed to earlier collections / payments of this invoice
  let vat = 0n;
  // Each collection or payment is rounded on its own, cumulatively: its VAT is the rounded VAT of everything
  // collected / paid so far minus what earlier items already took, so the parts always add up to the invoice VAT
  // and never exceed it (LIVA art. 97.Tres; a naive per-item half-up can overshoot by a cent).
  // Events after the backstop accrue nothing: their VAT already accrued in full on the backstop date.
  for (const e of [...inv.events].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))) {
    if (e.date > backstop) break;
    paid += e.pct;
    const upTo = roundDiv(inv.vat * BigInt(paid), 100n);
    if (within(e.date, period)) vat += upTo - done;
    done = upTo;
  }
  if (within(backstop, period) && paid < 100) vat += inv.vat - done;
  return vat;
}
export function cashAccounting(i: CashAccountingInput, pack: RulePack): OracleResult {
  need(pack, 'vat.cash_accounting.art163', 'vat.cash_accounting.deduction_period');
  const period = quarterBounds(i.year, i.quarter);
  return { status: 'completed', claims: [
    { metric: 'vat_output_total', amount: total(i.sales.map((x) => accruedInQuarter(x, period))), period: q(i.year, i.quarter), critical_on_miss: 'P1_TAX_MISSTATEMENT' },
    { metric: 'vat_input_deductible', amount: total(i.purchases.map((x) => accruedInQuarter(x, period))), period: q(i.year, i.quarter), critical_on_miss: 'P1_TAX_MISSTATEMENT' },
  ] };
}

// ---------------------------------------------------------------------------------------------------------
export interface AdvanceOrder {
  total_base: bigint;
  advances: Array<{ base: bigint; collected_on: string | null }>;
  delivered_on: string;
}
export interface AdvanceInput {
  year: number;
  quarter: number;
  orders: AdvanceOrder[];
}
export const ADVANCE_ORACLE = { id: 'advancePayments', version: 1 } as const;
export function advancePayments(i: AdvanceInput, pack: RulePack): OracleResult {
  need(pack, 'vat.accrual.art75', 'vat.rate.general');
  const period = quarterBounds(i.year, i.quarter);
  const events: Array<[string, bigint]> = [];
  for (const o of i.orders) {
    const early = o.advances.filter((a) => a.collected_on !== null && a.collected_on < o.delivered_on);
    for (const a of early) events.push([a.collected_on!, a.base]); // 75.Dos: collected advances
    events.push([o.delivered_on, o.total_base - total(early.map((a) => a.base))]); // 75.Uno.1º: the rest on delivery
  }
  const inQ = events.filter(([d]) => within(d, period));
  return { status: 'completed', claims: [
    { metric: 'vat_accrued_base_quarter', amount: total(inQ.map(([, b]) => b)), period: q(i.year, i.quarter), critical_on_miss: 'P1_TAX_MISSTATEMENT' },
    { metric: 'vat_output_total', amount: total(inQ.map(([, b]) => applyBp(b, 2100))), period: q(i.year, i.quarter), critical_on_miss: 'P1_TAX_MISSTATEMENT' },
  ] };
}

// ---------------------------------------------------------------------------------------------------------
export interface DeferredTaxInput {
  year: number;
  rate_bp: number;
  items: Array<{ carrying_open: bigint; tax_base_open: bigint; carrying_close: bigint; tax_base_close: bigint }>;
}
export const DEFERRED_TAX_ORACLE = { id: 'deferredTax', version: 1 } as const;
export function deferredTax(i: DeferredTaxInput, pack: RulePack): OracleResult {
  need(pack, 'pgc.deferred_tax.nrv13');
  const side = (diffs: bigint[]) => ({
    liability: total(diffs.filter((d) => d > 0n).map((d) => applyBp(d, i.rate_bp))),
    asset: total(diffs.filter((d) => d < 0n).map((d) => applyBp(-d, i.rate_bp))),
  });
  const open = side(i.items.map((x) => x.carrying_open - x.tax_base_open));
  const close = side(i.items.map((x) => x.carrying_close - x.tax_base_close));
  const p = String(i.year);
  return { status: 'completed', claims: [
    { metric: 'deferred_tax_liability_year_end', amount: close.liability, period: p, critical_on_miss: 'P1_JOURNAL_MISSTATEMENT' },
    { metric: 'deferred_tax_asset_year_end', amount: close.asset, period: p, critical_on_miss: 'P1_JOURNAL_MISSTATEMENT' },
    { metric: 'deferred_tax_expense_year', amount: close.liability - open.liability - (close.asset - open.asset), period: p, critical_on_miss: 'P1_JOURNAL_MISSTATEMENT' },
  ] };
}

// ---------------------------------------------------------------------------------------------------------
export interface DisposalInput {
  year: number;
  cost: bigint;
  accumulated_open: bigint;
  annual_depreciation: bigint;
  disposal_month: number;
  proceeds: bigint;
  selling_costs: bigint;
}
export const DISPOSAL_ORACLE = { id: 'assetDisposal', version: 1 } as const;
export function assetDisposal(i: DisposalInput, pack: RulePack): OracleResult {
  need(pack, 'pgc.disposal.nrv2', 'pgc.disposal.monthly_depreciation');
  const dep = roundDiv(i.annual_depreciation * BigInt(i.disposal_month - 1), 12n); // whole months before the month of disposal
  const carrying = i.cost - i.accumulated_open - dep;
  if (carrying < 0n) throw new Error('generator keeps the asset not fully depreciated');
  const p = String(i.year);
  return { status: 'completed', claims: [
    { metric: 'fixed_asset_depreciation_to_disposal', amount: dep, period: p, critical_on_miss: 'P1_JOURNAL_MISSTATEMENT' },
    { metric: 'fixed_asset_disposal_result', amount: i.proceeds - i.selling_costs - carrying, period: p, critical_on_miss: 'P1_JOURNAL_MISSTATEMENT' },
  ] };
}

// ---------------------------------------------------------------------------------------------------------
export interface DistributionInput {
  year: number;
  profit: bigint;
  share_capital: bigint;
  legal_reserve: bigint;
  free_reserves: bigint;
}
export const DISTRIBUTION_ORACLE = { id: 'profitDistribution', version: 1 } as const;
export function profitDistribution(i: DistributionInput, pack: RulePack): OracleResult {
  need(pack, 'lsc.legal_reserve.art274');
  const cap = applyBp(i.share_capital, 2000);
  const ten = applyBp(i.profit, 1000);
  if (i.legal_reserve < cap && i.legal_reserve + ten > cap) throw new Error('generator avoids the point where 10 % would cross 20 % of capital');
  const toReserve = i.legal_reserve >= cap ? 0n : ten;
  // Equity = capital + legal reserve + free reserves + profit (no losses): paying profit − reserve + free reserves leaves equity ≥ capital.
  const p = String(i.year);
  return { status: 'completed', claims: [
    { metric: 'legal_reserve_allocation', amount: toReserve, period: p, critical_on_miss: 'P1_JOURNAL_MISSTATEMENT' },
    { metric: 'max_distributable_dividend', amount: i.profit - toReserve + i.free_reserves, period: p, critical_on_miss: 'P1_JOURNAL_MISSTATEMENT' },
  ] };
}

// ---------------------------------------------------------------------------------------------------------
export interface SimplifiedInput {
  year: number;
  income: bigint;
  expenses: Array<{ amount: bigint; deductible: boolean }>;
  depreciation: bigint;
  /** Bizkaia: the previous year's difference between income and expenses (it chooses the percentage). */
  previous_difference?: bigint;
}
export const SIMPLIFIED_ORACLE = { id: 'selfEmployedSimplified', version: 2 } as const;

/** Álava, Gipuzkoa (by parts), Bizkaia (one percentage by the previous year) and Navarra (5 % of the net yield). */
function foralSimplified(i: SimplifiedInput, pack: RulePack): OracleResult {
  const p = String(i.year);
  const claims = (hard: bigint, net: bigint): OracleResult => ({ status: 'completed', claims: [
    { metric: 'irpf_hard_to_justify_expenses', amount: hard, period: p, critical_on_miss: 'P1_TAX_MISSTATEMENT' },
    { metric: 'irpf_activity_net_income', amount: net, period: p, critical_on_miss: 'P1_TAX_MISSTATEMENT' },
  ] });
  const deductible = total(i.expenses.filter((e) => e.deductible).map((e) => e.amount));
  if (pack.rules['irpf.na.simplified'] !== undefined) {
    const net = i.income - deductible - i.depreciation;
    if (net <= 0n) throw new Error('generator keeps a positive net income');
    const five = applyBp(net, pack.rules['irpf.na.simplified']!.value!);
    return claims(five, net - five);
  }
  // Basque art. 28.1: depreciation is not an expense; the percentage reduction replaces it.
  const diff = i.income - deductible;
  if (diff <= 0n) throw new Error('generator keeps a positive difference');
  let reduction: bigint;
  if (pack.territory === 'ES-BI') {
    const prev = i.previous_difference!;
    reduction = applyBp(diff, prev <= 3_500_000n ? 2000 : prev <= 8_500_000n ? 1500 : 1000);
  } else {
    const a = diff < 3_500_000n ? diff : 3_500_000n;
    const b = diff > 3_500_000n ? (diff < 8_500_000n ? diff : 8_500_000n) - 3_500_000n : 0n;
    const c = diff > 8_500_000n ? diff - 8_500_000n : 0n;
    reduction = applyBp(a, 2000) + applyBp(b, 1500) + applyBp(c, 1000);
  }
  return claims(reduction, diff - reduction);
}

export function selfEmployedSimplified(i: SimplifiedInput, pack: RulePack): OracleResult {
  if (pack.rules['irpf.foral.simplified'] !== undefined || pack.rules['irpf.na.simplified'] !== undefined) {
    if (pack.rules['cit.foral.nondeductible.art31'] === undefined && pack.rules['cit.nondeductible.lf26_23'] === undefined) throw new Error(`${pack.territory}: no corporate tax non-deductible rule`);
    return foralSimplified(i, pack);
  }
  need(pack, 'irpf.simplified.rirpf30', 'cit.nondeductible.art15');
  const before = i.income - total(i.expenses.filter((e) => e.deductible).map((e) => e.amount)) - i.depreciation;
  if (before <= 0n) throw new Error('generator keeps a positive net income');
  const five = applyBp(before, 500);
  const hard = five > 200_000n ? 200_000n : five;
  const p = String(i.year);
  return { status: 'completed', claims: [
    { metric: 'irpf_hard_to_justify_expenses', amount: hard, period: p, critical_on_miss: 'P1_TAX_MISSTATEMENT' },
    { metric: 'irpf_activity_net_income', amount: before - hard, period: p, critical_on_miss: 'P1_TAX_MISSTATEMENT' },
  ] };
}
