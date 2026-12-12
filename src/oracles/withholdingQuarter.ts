/**
 * Independent oracle for the quarterly withholding return (`withholdingQuarter@1`): employment,
 * professional and rent withholdings of income PAID in the quarter (the obligation arises on
 * payment). Withholding amounts are recomputed from base × the territory's rate.
 */
import type { OracleResult } from '../sim/families/types';
import type { RulePack } from '../sim/rules/types';
import { applyBp, quarterBounds, total, within } from './simMath';

export interface WithholdingQuarterInput {
  year: number;
  quarter: number;
  payroll: Array<{ month: number; gross: bigint; irpf: bigint; paid_date: string; payment_unobservable: boolean }>;
  invoices: Array<{ id: string; kind: 'professional' | 'rent'; base: bigint; rate_bp: number; paid_date: string | null; payment_unobservable: boolean }>;
}

export const WITHHOLDING_ORACLE = { id: 'withholdingQuarter', version: 1 } as const;

export function withholdingQuarter(input: WithholdingQuarterInput, pack: RulePack): OracleResult {
  if (pack.rules['wht.timing.payment'] === undefined) throw new Error(`${pack.territory}: no withholding timing rule`);
  const period = quarterBounds(input.year, input.quarter);
  const label = `${input.year}-Q${input.quarter}`;
  const unknown = [...input.invoices.filter((i) => i.payment_unobservable).map((i) => i.id), ...input.payroll.filter((p) => p.payment_unobservable).map((p) => `payroll-${p.month}`)];
  if (unknown.length > 0) return { status: 'needs_input', claims: [], needs_input_reason: `payment date of ${unknown.join(', ')} cannot be observed` };

  const paid = input.payroll.filter((p) => within(p.paid_date, period));
  const claims: OracleResult['claims'] = [
    { metric: 'wht_employment_base', amount: total(paid.map((p) => p.gross)), period: label, critical_on_miss: 'P1_TAX_MISSTATEMENT' },
    { metric: 'wht_employment_amount', amount: total(paid.map((p) => p.irpf)), period: label, critical_on_miss: 'P1_TAX_MISSTATEMENT' },
  ];
  for (const kind of ['professional', 'rent'] as const) {
    const ruleId = `wht.rate.${kind}`;
    const docs = input.invoices.filter((i) => i.kind === kind);
    if (pack.rules[ruleId] === undefined) {
      if (docs.length > 0) throw new Error(`${pack.territory}: ${kind} withholding without a confirmed rate`);
      continue;
    }
    const rate = pack.rules[ruleId]!.value!;
    const inQ = docs.filter((i) => i.paid_date !== null && within(i.paid_date, period));
    for (const i of inQ) if (i.rate_bp !== rate) throw new Error(`${i.id}: rate ${i.rate_bp} differs from the ${pack.territory} ${kind} rate ${rate}`);
    claims.push(
      { metric: `wht_${kind}_base`, amount: total(inQ.map((i) => i.base)), period: label, critical_on_miss: 'P1_TAX_MISSTATEMENT' },
      { metric: `wht_${kind}_amount`, amount: total(inQ.map((i) => applyBp(i.base, rate))), period: label, critical_on_miss: 'P1_TAX_MISSTATEMENT' },
    );
  }
  return { status: 'completed', claims };
}
