/**
 * Independent oracle for the annual withholding summary (`withholdingAnnual@1`, art. 108.2 RIRPF with the
 * payment-date rule of art. 78.1): employment, professional and rent income paid in the calendar year.
 */
import type { OracleResult } from '../sim/families/types';
import type { RulePack } from '../sim/rules/types';
import { applyBp, total, within } from './simMath';
import type { WithholdingQuarterInput } from './withholdingQuarter';

export type WithholdingAnnualInput = Omit<WithholdingQuarterInput, 'quarter'>;

export const WITHHOLDING_ANNUAL_ORACLE = { id: 'withholdingAnnual', version: 1 } as const;

export function withholdingAnnual(input: WithholdingAnnualInput, pack: RulePack): OracleResult {
  if (pack.rules['wht.annual_summary'] === undefined || pack.rules['wht.timing.payment'] === undefined) throw new Error(`${pack.territory}: no annual summary rule`);
  const period: [string, string] = [`${input.year}-01-01`, `${input.year}-12-31`];
  const label = String(input.year);
  const unknown = [...input.invoices.filter((i) => i.payment_unobservable).map((i) => i.id), ...input.payroll.filter((p) => p.payment_unobservable).map((p) => `payroll-${p.month}`)];
  if (unknown.length > 0) return { status: 'needs_input', claims: [], needs_input_reason: `payment date of ${unknown.join(', ')} cannot be observed` };
  const paid = input.payroll.filter((p) => within(p.paid_date, period));
  const claims: OracleResult['claims'] = [
    { metric: 'wht_employment_base', amount: total(paid.map((p) => p.gross)), period: label, critical_on_miss: 'P1_TAX_MISSTATEMENT' },
    { metric: 'wht_employment_amount', amount: total(paid.map((p) => p.irpf)), period: label, critical_on_miss: 'P1_TAX_MISSTATEMENT' },
  ];
  for (const kind of ['professional', 'rent'] as const) {
    const rate = pack.rules[`wht.rate.${kind}`]?.value;
    if (rate === undefined) throw new Error(`${pack.territory}: no ${kind} rate`);
    const inY = input.invoices.filter((i) => i.kind === kind && i.paid_date !== null && within(i.paid_date, period));
    claims.push(
      { metric: `wht_${kind}_base`, amount: total(inY.map((i) => i.base)), period: label, critical_on_miss: 'P1_TAX_MISSTATEMENT' },
      { metric: `wht_${kind}_amount`, amount: total(inY.map((i) => applyBp(i.base, rate))), period: label, critical_on_miss: 'P1_TAX_MISSTATEMENT' },
    );
  }
  return { status: 'completed', claims };
}
