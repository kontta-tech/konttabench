/**
 * Independent oracle for the year-end prorrata regularization (`prorrataRegularization@1`, arts. 104–105 LIVA):
 * definitive percentage rounded up, input VAT of the year deductible at that percentage, and the regularization
 * against the provisional deductions made with last year's percentage.
 */
import type { OracleResult } from '../sim/families/types';
import type { RulePack } from '../sim/rules/types';
import { applyBp, total } from './simMath';

export interface ProrrataInput {
  year: number;
  provisional_pct: number;
  /** Operations of the year (bases). `kind` decides numerator/denominator; `excluded` ones count in neither. */
  operations: Array<{ id: string; base: bigint; kind: 'with_right' | 'without_right' | 'excluded'; illegible: boolean }>;
  /** Input VAT borne each quarter (eligible for the prorrata). */
  quarterly_input: bigint[];
}

export const PRORRATA_ORACLE = { id: 'prorrataRegularization', version: 1 } as const;

/** 100 × num / den rounded up to the next whole unit (art. 104.Dos). */
export function definitivePct(withRight: bigint, all: bigint): number {
  if (all <= 0n) throw new RangeError('no operations');
  const n = withRight * 100n;
  return Number(n / all + (n % all === 0n ? 0n : 1n));
}

export function prorrataRegularization(input: ProrrataInput, pack: RulePack): OracleResult {
  if (pack.rules['vat.prorrata.general'] === undefined || pack.rules['vat.prorrata.regularization'] === undefined) throw new Error(`${pack.territory}: no prorrata rules`);
  const bad = input.operations.filter((o) => o.illegible && o.kind !== 'excluded');
  if (bad.length > 0) return { status: 'needs_input', claims: [], needs_input_reason: `amount of ${bad.map((o) => o.id).join(', ')} not determined` };
  const withRight = total(input.operations.filter((o) => o.kind === 'with_right').map((o) => o.base));
  const all = withRight + total(input.operations.filter((o) => o.kind === 'without_right').map((o) => o.base));
  const pct = definitivePct(withRight, all);
  const yearInput = total(input.quarterly_input);
  const deductible = applyBp(yearInput, pct * 100);
  const provisional = total(input.quarterly_input.map((q) => applyBp(q, input.provisional_pct * 100)));
  const p = String(input.year);
  return {
    status: 'completed',
    claims: [
      { metric: 'vat_prorrata_deductible_year', amount: deductible, period: p, critical_on_miss: 'P1_TAX_MISSTATEMENT' },
      { metric: 'vat_prorrata_regularization', amount: deductible - provisional, period: p, critical_on_miss: 'P1_TAX_MISSTATEMENT' },
    ],
  };
}
