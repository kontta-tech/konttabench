/**
 * Independent oracle for payroll accrual (`payrollAccrual@1`): month expense (640, 642) and the
 * balances at month end of 465 (net pay), 476 (social security) and 4751 (payroll IRPF),
 * from accrual and payment events.
 */
import type { OracleResult } from '../sim/families/types';
import type { RulePack } from '../sim/rules/types';
import { monthBounds, total } from './simMath';

export interface PayrollAccrualInput {
  year: number;
  month: number;
  months: Array<{
    month: number;
    gross: bigint;
    employee_ss: bigint;
    irpf: bigint;
    employer_ss: bigint;
    net_paid: string;
    ss_paid: string;
    irpf_paid: string;
    summary_observable: boolean;
  }>;
}

export const PAYROLL_ORACLE = { id: 'payrollAccrual', version: 1 } as const;

export function payrollAccrual(input: PayrollAccrualInput, pack: RulePack): OracleResult {
  if (pack.rules['pgc.accrual'] === undefined) throw new Error('PGC rules missing');
  const [, end] = monthBounds(input.year, input.month);
  const cur = input.months.find((m) => m.month === input.month);
  if (cur === undefined) throw new Error('month missing');
  if (!cur.summary_observable) return { status: 'needs_input', claims: [], needs_input_reason: `payroll summary of month ${input.month} is missing` };
  const accrued = input.months.filter((m) => m.month <= input.month);
  for (const m of accrued) if (m.month !== input.month && !m.summary_observable && (m.net_paid > end || m.ss_paid > end || m.irpf_paid > end)) {
    return { status: 'needs_input', claims: [], needs_input_reason: `payroll summary of month ${m.month} is missing and still open` };
  }
  const p = `${input.year}-${String(input.month).padStart(2, '0')}`;
  const c = (metric: string, amount: bigint) => ({ metric, amount, period: p, critical_on_miss: 'P1_JOURNAL_MISSTATEMENT' });
  const net = (m: PayrollAccrualInput['months'][number]) => m.gross - m.employee_ss - m.irpf;
  return {
    status: 'completed',
    claims: [
      c('payroll_expense_640', cur.gross),
      c('payroll_expense_642', cur.employer_ss),
      c('balance_465', total(accrued.filter((m) => m.net_paid > end).map(net))),
      c('balance_476', total(accrued.filter((m) => m.ss_paid > end).map((m) => m.employee_ss + m.employer_ss))),
      c('balance_4751_payroll', total(accrued.filter((m) => m.irpf_paid > end).map((m) => m.irpf))),
    ],
  };
}
