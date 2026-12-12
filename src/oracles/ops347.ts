/**
 * Independent oracle for the annual return of operations with third parties (`ops347@1`).
 * Groups by the TRUE counterparty identity (a typo in an observed tax id does not create a new
 * one), sums total consideration incl. VAT net of credit notes, and declares above the threshold.
 */
import type { OracleResult } from '../sim/families/types';
import type { RulePack } from '../sim/rules/types';
import { applyBp } from './simMath';

export interface Ops347Input {
  year: number;
  docs: Array<{
    id: string;
    direction: 'issued' | 'received';
    party: string;
    date: string;
    lines: Array<{ base: bigint; rate_bp: number }>;
    /** Observed copy does not let the candidate tell who the counterparty is. */
    counterparty_unidentifiable: boolean;
  }>;
}

export const OPS347_ORACLE = { id: 'ops347', version: 1 } as const;

export function ops347(input: Ops347Input, pack: RulePack): OracleResult {
  const threshold = pack.rules['ops347.threshold']?.value;
  if (threshold === undefined) throw new Error(`${pack.territory}: no 347 threshold rule`);
  const label = String(input.year);
  const ofYear = input.docs.filter((d) => d.date.startsWith(`${input.year}-`));
  const unidentifiable = ofYear.filter((d) => d.counterparty_unidentifiable);
  if (unidentifiable.length > 0) return { status: 'needs_input', claims: [], needs_input_reason: `counterparty of ${unidentifiable.map((d) => d.id).join(', ')} cannot be identified and decides a threshold` };
  const totals = new Map<string, bigint>();
  for (const d of ofYear) {
    const amount = d.lines.reduce((s, l) => s + l.base + applyBp(l.base, l.rate_bp), 0n);
    const key = `${d.direction}|${d.party}`;
    totals.set(key, (totals.get(key) ?? 0n) + amount);
  }
  let sales = 0n;
  let purchases = 0n;
  const limit = BigInt(threshold);
  for (const [key, amt] of totals) {
    const abs = amt < 0n ? -amt : amt;
    if (abs <= limit) continue;
    if (key.startsWith('issued|')) sales += amt;
    else purchases += amt;
  }
  return {
    status: 'completed',
    claims: [
      { metric: 'ops347_sales_declared_total', amount: sales, period: label, critical_on_miss: 'P1_TAX_MISSTATEMENT' },
      { metric: 'ops347_purchases_declared_total', amount: purchases, period: label, critical_on_miss: 'P1_TAX_MISSTATEMENT' },
    ],
  };
}
