/**
 * Independent oracle for a month's bank reconciliation (`bankReconciliation@1`): applies the TRUE
 * bank events (each movement once, whatever the export repeats) to the open items.
 */
import type { OracleResult } from '../sim/families/types';
import type { RulePack } from '../sim/rules/types';
import { total } from './simMath';

export interface ReconItem {
  id: string;
  side: 'receivable' | 'payable';
  /** Amount pending at the start of the period (or at issue, if issued during it). Positive. */
  due: bigint;
}

export interface ReconEvent {
  id: string;
  date: string;
  kind: 'collection' | 'payment' | 'fee' | 'other_in' | 'other_out';
  /** Signed bank amount: + inflow, − outflow. */
  amount: bigint;
  allocations: Array<{ item: string; amount: bigint }>;
}

export interface ReconInput {
  period: string;
  opening_balance: bigint;
  items: ReconItem[];
  events: ReconEvent[];
  statement_incomplete: boolean;
}

export const RECON_ORACLE = { id: 'bankReconciliation', version: 1 } as const;

export function bankReconciliation(input: ReconInput, pack: RulePack): OracleResult {
  if (pack.rules['pgc.accounts'] === undefined) throw new Error('PGC rules missing');
  if (input.statement_incomplete) return { status: 'needs_input', claims: [], needs_input_reason: 'part of the bank statement is missing' };
  const pending = new Map(input.items.map((i) => [i.id, i.due]));
  for (const e of input.events) {
    const allocated = total(e.allocations.map((a) => a.amount));
    if (e.kind === 'collection' && allocated !== e.amount) throw new Error(`${e.id}: collection not fully allocated`);
    if (e.kind === 'payment' && allocated !== -e.amount) throw new Error(`${e.id}: payment not fully allocated`);
    for (const a of e.allocations) {
      const left = pending.get(a.item);
      if (left === undefined || a.amount > left) throw new Error(`${e.id}: bad allocation to ${a.item}`);
      pending.set(a.item, left - a.amount);
    }
  }
  const open = (side: ReconItem['side']) => total(input.items.filter((i) => i.side === side).map((i) => pending.get(i.id)!));
  const c = (metric: string, amount: bigint) => ({ metric, amount, period: input.period, critical_on_miss: 'P1_RECONCILIATION_MISSTATEMENT' });
  return {
    status: 'completed',
    claims: [
      c('bank_closing_balance', input.opening_balance + total(input.events.map((e) => e.amount))),
      c('receivables_open_after_reconciliation', open('receivable')),
      c('payables_open_after_reconciliation', open('payable')),
      c('bank_fees_total', -total(input.events.filter((e) => e.kind === 'fee').map((e) => e.amount))),
      c('unmatched_inflows_total', total(input.events.filter((e) => e.kind === 'other_in').map((e) => e.amount))),
      c('unmatched_outflows_total', -total(input.events.filter((e) => e.kind === 'other_out').map((e) => e.amount))),
    ],
  };
}
