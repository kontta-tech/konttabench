/**
 * Independent oracle for a lessee's lease accounting in 2026 (`leaseAccounting@1`, PGC NRV 8ª): finance lease
 * liability at the lower of fair value and the present value of minimum payments at the implicit monthly rate,
 * effective-interest schedule (interest rounded to the cent each month), and operating lease expense.
 */
import type { OracleResult } from '../sim/families/types';
import type { RulePack } from '../sim/rules/types';
import { roundDiv } from './simMath';

export interface LeaseInput {
  year: number;
  finance: { fair_value: bigint; payment: bigint; months: number; purchase_option: bigint; monthly_rate_bp: number; first_payment_month: number; amount_unknown: boolean };
  operating: { monthly_rent: bigint; first_month: number; last_month: number };
}

export const LEASE_ORACLE = { id: 'leaseAccounting', version: 1 } as const;

/** Present value of `months` payments in arrears plus the option paid with the last one, at r = bp/10000 per month. */
export function presentValue(payment: bigint, months: number, option: bigint, bp: number): bigint {
  const A = BigInt(10_000 + bp);
  const B = 10_000n;
  // Σ_{k=1..n} P·B^k/A^k + O·B^n/A^n, over the common denominator A^n.
  let num = 0n;
  for (let k = 1; k <= months; k++) num += payment * B ** BigInt(k) * A ** BigInt(months - k);
  num += option * B ** BigInt(months);
  return roundDiv(num, A ** BigInt(months));
}

export function leaseAccounting(input: LeaseInput, pack: RulePack): OracleResult {
  if (pack.rules['pgc.lease.nrv8'] === undefined) throw new Error('PGC lease rule missing');
  if (input.finance.amount_unknown) return { status: 'needs_input', claims: [], needs_input_reason: 'the fair value of the leased asset is not determined' };
  const f = input.finance;
  const pv = presentValue(f.payment, f.months, f.purchase_option, f.monthly_rate_bp);
  const initial = pv < f.fair_value ? pv : f.fair_value;
  let balance = initial;
  let interestYear = 0n;
  for (let k = 1; k <= f.months; k++) {
    const month = f.first_payment_month + k - 1;
    if (month > 12) break;
    const interest = roundDiv(balance * BigInt(f.monthly_rate_bp), 10_000n);
    interestYear += interest;
    balance += interest - f.payment - (k === f.months ? f.purchase_option : 0n);
  }
  const o = input.operating;
  const opMonths = Math.max(0, Math.min(12, o.last_month) - o.first_month + 1);
  const p = String(input.year);
  const c = (metric: string, amount: bigint) => ({ metric, amount, period: p, critical_on_miss: 'P1_JOURNAL_MISSTATEMENT' });
  return {
    status: 'completed',
    claims: [c('lease_liability_initial', initial), c('lease_interest_expense_year', interestYear), c('lease_liability_year_end', balance), c('operating_lease_expense_year', o.monthly_rent * BigInt(opMonths))],
  };
}
