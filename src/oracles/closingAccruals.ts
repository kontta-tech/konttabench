/**
 * Independent oracle for year-end accruals (`closingAccruals@1`): prepaid expenses (480), accrued
 * loan interest (527, actual/360 on the outstanding principal since the last instalment) and the
 * current / non-current split of the loan principal (520 / 170).
 */
import type { OracleResult } from '../sim/families/types';
import type { RulePack } from '../sim/rules/types';
import { diffDays, roundDiv, total } from './simMath';

export interface ClosingInput {
  year: number;
  prepayments: Array<{ id: string; amount: bigint; coverage_from: string; coverage_to: string; coverage_unknown: boolean }>;
  loan: { principal: bigint; rate_bp: number; start: string; instalments: Array<{ date: string; principal: bigint }> };
}

export const CLOSING_ORACLE = { id: 'closingAccruals', version: 1 } as const;

export function closingAccruals(input: ClosingInput, pack: RulePack): OracleResult {
  if (pack.rules['pgc.accrual'] === undefined || pack.rules['pgc.current_liabilities'] === undefined) throw new Error('PGC rules missing');
  const unknown = input.prepayments.filter((p) => p.coverage_unknown);
  if (unknown.length > 0) return { status: 'needs_input', claims: [], needs_input_reason: `coverage period of ${unknown.map((p) => p.id).join(', ')} unknown` };
  const yearEnd = `${input.year}-12-31`;
  const prepaid = total(
    input.prepayments.map((p) => {
      const all = diffDays(p.coverage_from, p.coverage_to) + 1;
      const after = p.coverage_to > yearEnd ? diffDays(yearEnd, p.coverage_to) : 0;
      return roundDiv(p.amount * BigInt(after), BigInt(all));
    }),
  );
  // Outstanding principal at year end and the last instalment date on or before it.
  let outstanding = input.loan.principal;
  let last = input.loan.start;
  for (const i of input.loan.instalments) {
    if (i.date > yearEnd) break;
    outstanding -= i.principal;
    last = i.date;
  }
  const accrued = roundDiv(outstanding * BigInt(input.loan.rate_bp) * BigInt(diffDays(last, yearEnd)), 3_600_000n);
  const nextYearEnd = `${input.year + 1}-12-31`;
  const shortTerm = total(input.loan.instalments.filter((i) => i.date > yearEnd && i.date <= nextYearEnd).map((i) => i.principal));
  const p = String(input.year);
  const c = (metric: string, amount: bigint) => ({ metric, amount, period: p, critical_on_miss: 'P1_JOURNAL_MISSTATEMENT' });
  return {
    status: 'completed',
    claims: [c('prepaid_expenses_480', prepaid), c('accrued_interest_527', accrued), c('loan_short_term_520', shortTerm), c('loan_long_term_170', outstanding - shortTerm)],
  };
}
