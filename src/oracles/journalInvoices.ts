/**
 * Independent oracle for posting a month's invoices to the PGC journal (`journalInvoices@1`).
 * Returns the month's movement of each PGC group; the entry set must balance (checked here).
 */
import type { OracleResult } from '../sim/families/types';
import type { RulePack } from '../sim/rules/types';
import { applyBp, monthBounds, within } from './simMath';

export interface JournalInput {
  year: number;
  month: number;
  docs: Array<{
    id: string;
    direction: 'issued' | 'received';
    date: string;
    illegible: boolean;
    lines: Array<{ base: bigint; tax_key: string; rate_bp: number }>;
    withholding_bp: number | null;
  }>;
}

export const JOURNAL_ORACLE = { id: 'journalInvoices', version: 1 } as const;

export function journalInvoices(input: JournalInput, pack: RulePack): OracleResult {
  if (pack.rules['pgc.accounts'] === undefined) throw new Error('PGC rules missing');
  const cn = pack.territory === 'ES-CN';
  const general = cn ? pack.rules['igic.rate.general']!.value! : pack.rules['vat.rate.general']!.value!;
  const docs = input.docs.filter((d) => within(d.date, monthBounds(input.year, input.month)));
  const bad = docs.filter((d) => d.illegible);
  if (bad.length > 0) return { status: 'needs_input', claims: [], needs_input_reason: `amounts of ${bad.map((d) => d.id).join(', ')} are unreadable` };
  let d430 = 0n, c70 = 0n, c477 = 0n, d6 = 0n, d472 = 0n, c40 = 0n, c4751 = 0n;
  for (const d of docs) {
    const base = d.lines.reduce((s, l) => s + l.base, 0n);
    let tax = 0n;
    let self = 0n;
    for (const l of d.lines) {
      if (l.tax_key === 'domestic') tax += applyBp(l.base, l.rate_bp);
      if (l.tax_key === 'eu_goods_acquired' || l.tax_key === 'eu_service_acquired') self += applyBp(l.base, general);
    }
    const wht = d.withholding_bp === null ? 0n : applyBp(base, d.withholding_bp);
    if (d.direction === 'issued') {
      d430 += base + tax;
      c70 += base;
      c477 += tax;
    } else {
      d6 += base;
      d472 += tax + self;
      c477 += self;
      c40 += base + tax - wht;
      c4751 += wht;
    }
  }
  if (d430 + d6 + d472 !== c70 + c477 + c40 + c4751) throw new Error('journal does not balance');
  const p = `${input.year}-${String(input.month).padStart(2, '0')}`;
  const claim = (metric: string, amount: bigint) => ({ metric, amount, period: p, critical_on_miss: 'P1_JOURNAL_MISSTATEMENT' });
  return {
    status: 'completed',
    claims: [
      claim('journal_debit_430', d430),
      claim('journal_credit_70', c70),
      claim('journal_debit_6', d6),
      claim('journal_credit_40_41', c40),
      claim('journal_credit_4751', c4751),
      // No PGC account is defined for IGIC: in Canarias the tax accounts are not scored.
      ...(cn ? [] : [claim('journal_debit_472', d472), claim('journal_credit_477', c477)]),
    ],
  };
}
