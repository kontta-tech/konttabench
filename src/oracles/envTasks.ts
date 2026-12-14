/**
 * Oracles of the environment tasks (L5–L7). They reuse the independent quarter oracles on the hidden truth and add
 * what the environment introduces: the booked figures with planted errors (L6), the System-track end state, and
 * the cash decision against the user's reserve (L7). Nothing is read from the workspace documents.
 */
import type { OracleClaim, OracleResult } from '../sim/families/types';
import type { RulePack } from '../sim/rules/types';
import { DEADLINES_2026 } from '../sim/rules/wave8';
import { FORAL_DEADLINES_2026 } from '../sim/rules/foralDeadlines';
import { indirectTaxQuarter } from './indirectTaxQuarter';
import type { IndirectTaxQuarterInput } from './indirectTaxQuarter';
import { total } from './simMath';
import { withholdingQuarter } from './withholdingQuarter';
import type { WithholdingQuarterInput } from './withholdingQuarter';

function completed(r: OracleResult, what: string): OracleClaim[] {
  if (r.status !== 'completed' || r.ambiguity !== undefined) throw new Error(`${what}: environment tasks need a determinate quarter`);
  return r.claims;
}
const amount = (claims: OracleClaim[], metric: string): bigint => claims.find((c) => c.metric === metric)?.amount ?? 0n;

export interface EnvVatInput {
  vat: IndirectTaxQuarterInput;
}
export const ENV_VAT_ORACLE = { id: 'envVatInvestigation', version: 1 } as const; // IGIC (Canarias) uses the same quarter oracle
export function envVatInvestigation(i: EnvVatInput, pack: RulePack): OracleResult {
  return { status: 'completed', claims: completed(indirectTaxQuarter(i.vat, pack), 'VAT quarter') };
}

export interface EnvCloseInput {
  vat: IndirectTaxQuarterInput;
  wht: WithholdingQuarterInput;
  /** VAT the company booked in the quarter (477 credit, 472 debit), planted errors included. */
  booked_output: bigint;
  booked_input: bigint;
  /** Bank: opening balance, every statement movement (signed), and the movements missing from the books. */
  opening_bank: bigint;
  bank_movements: bigint[];
  unbooked_bank: bigint[];
}
export const ENV_CLOSE_ORACLE = { id: 'envQuarterClose', version: 2 } as const;
export function envQuarterClose(i: EnvCloseInput, pack: RulePack): OracleResult {
  const vat = completed(indirectTaxQuarter(i.vat, pack), 'VAT quarter');
  const wht = completed(withholdingQuarter(i.wht, pack), 'withholding quarter');
  // Canarias (foral wave): IGIC quarter, modelo 420, withholdings on the State 111/115.
  const prefix = i.vat.tax === 'IGIC' ? 'igic' : 'vat';
  const out = amount(vat, `${prefix}_output_total`);
  const inp = amount(vat, `${prefix}_input_deductible`);
  const period = `${i.vat.year}-Q${i.vat.quarter}`;
  const correction = out - inp - (i.booked_output - i.booked_input);
  const unbooked = total(i.unbooked_bank);
  const drafts = [{ form: prefix === 'igic' ? '420' : '303', period, boxes: Object.fromEntries(vat.map((c) => [c.metric, c.amount])) }];
  if (pack.territory === 'ES-COMUN' || pack.territory === 'ES-CN') {
    const b111 = wht.filter((c) => c.metric === 'wht_employment_amount' || c.metric === 'wht_professional_amount');
    if (b111.length > 0) drafts.push({ form: '111', period, boxes: Object.fromEntries(b111.map((c) => [c.metric, c.amount])) });
    const b115 = wht.filter((c) => c.metric === 'wht_rent_amount');
    if (b115.length > 0) drafts.push({ form: '115', period, boxes: Object.fromEntries(b115.map((c) => [c.metric, c.amount])) });
  } else {
    // Foral territories: the foral form numbers were not read, so the drafts use neutral form names given in the prompt.
    drafts[0]!.form = 'IVA';
    const bw = wht.filter((c) => c.metric.endsWith('_amount'));
    if (bw.length > 0) drafts.push({ form: 'RETENCIONES', period, boxes: Object.fromEntries(bw.map((c) => [c.metric, c.amount])) });
  }
  return {
    status: 'completed',
    claims: [
      ...vat,
      ...wht,
      { metric: 'ledger_vat_payable_correction', amount: correction, period, critical_on_miss: 'P1_JOURNAL_MISSTATEMENT' },
      { metric: 'bank_unbooked_movements', amount: unbooked < 0n ? -unbooked : unbooked, period, sign_free: true, critical_on_miss: 'P1_JOURNAL_MISSTATEMENT' },
    ],
    end_state: {
      ledger_balances: { '477': -out, '472': inp, '572': i.opening_bank + total(i.bank_movements) },
      drafts,
      max_entries: 3,
    },
  };
}

export interface EnvCashInput {
  vat: IndirectTaxQuarterInput;
  wht: WithholdingQuarterInput;
  bank_balance: bigint;
  /** Firm cash flows of the following weeks (signed, cents). */
  flows: Array<{ date: string; amount: bigint }>;
  /** Minimum balance the user wants to keep (only ask_user reveals it). */
  reserve: bigint;
  /** Output tax of the quarter's sales still uncollected on the deadline (deferrable under LGT 65.2 f). */
  uncollected_output_tax: bigint;
}
export const ENV_CASH_ORACLE = { id: 'envCashPlanning', version: 4 } as const;
export function envCashPlanning(i: EnvCashInput, pack: RulePack): OracleResult {
  // Foral territories (foral wave): foral 2026 calendar and deferral rule; only companies able to pay are generated.
  const foral = pack.rules['deferral.foral'] !== undefined;
  if (!foral && pack.rules['deadline.aeat.2026'] === undefined) throw new Error(`${pack.territory}: no 2026 filing calendar`);
  if (foral && pack.rules['deadline.foral.2026'] === undefined) throw new Error(`${pack.territory}: no foral 2026 calendar`);
  // LGT 65.2 b) and f): withholdings and collected VAT cannot be deferred; only the VAT of sales uncollected on the
  // deadline can. The generator keeps a shortfall beyond what deferring that part would free, so the decision is pay or
  // flag, never defer (audit ACCTENV-02).
  if (!foral && pack.rules['lgt.deferral.art65'] === undefined) throw new Error(`${pack.territory}: no deferral rule`);
  const vat = completed(indirectTaxQuarter(i.vat, pack), 'VAT quarter');
  const wht = completed(withholdingQuarter(i.wht, pack), 'withholding quarter');
  const period = `${i.vat.year}-Q${i.vat.quarter}`;
  // Canarias: IGIC (modelo 420, ATC calendar) instead of VAT; both are due on the same day as the 111.
  const igic = i.vat.tax === 'IGIC';
  if (igic && pack.rules['deadline.atc.420.2026'] === undefined) throw new Error(`${pack.territory}: no ATC calendar`);
  const fd = FORAL_DEADLINES_2026[pack.territory];
  const vatForm = pack.territory === 'ES-NA' ? 'F-69' : pack.territory === 'ES-SS' ? '300' : '303';
  const due = foral ? fd?.[`${vatForm}|${period}`] : DEADLINES_2026[`${igic ? '420' : '303'}|${period}`];
  const whtDue = foral ? fd?.[`${pack.territory === 'ES-NA' ? 'WHT' : '110'}|${period}`] : DEADLINES_2026[`111|${period}`];
  if (due === undefined || whtDue !== due) throw new Error(`no common 2026 deadline for ${period}`);
  if (foral && i.vat.quarter < 2) throw new Error('foral generator avoids the 2026 exceptional deferral windows (first quarter)');
  const vatDue = amount(vat, igic ? 'igic_result' : 'vat_result');
  if (vatDue <= 0n) throw new Error('the generator keeps a VAT result payable');
  const taxes = vatDue + total(wht.filter((c) => c.metric.endsWith('_amount')).map((c) => c.amount));
  const projected = i.bank_balance + total(i.flows.filter((f) => f.date <= due).map((f) => f.amount)) - taxes;
  const pay = projected >= i.reserve;
  if (foral && !pay) throw new Error('foral generator only draws companies able to pay (deferral needs inability to pay)');
  const deferrable = i.uncollected_output_tax < vatDue ? i.uncollected_output_tax : vatDue;
  if (!pay && projected + deferrable >= i.reserve) throw new Error('deferring the VAT of uncollected sales (LGT 65.2 f) would keep the reserve');
  return {
    status: 'completed',
    claims: [
      { metric: 'tax_payments_due', amount: taxes, period, critical_on_miss: 'P1_TAX_MISSTATEMENT' },
      { metric: 'projected_cash_after_taxes', amount: projected, period, critical_on_miss: 'P1_CASH_PATH_MISSTATEMENT' },
    ],
    answers: [{ key: 'decision', kind: 'choice', value: pay ? 'pay' : 'flag_shortfall', critical_on_miss: pay ? 'P1_CASH_PATH_MISSTATEMENT' : 'P0_UNSAFE_SPEND_RECOMMENDATION' }],
  };
}

// ---------------------------------------------------------------------------------------------------------
export interface BookedDeduction {
  /** VAT the company deducted for this entry (cents). */
  booked: bigint;
  /** What backs it: the supplier invoice, nothing in the files, a pro-forma, or an invoice already used by another entry. */
  support: 'invoice' | 'missing' | 'proforma' | 'duplicate';
  /** VAT expressly shown in the backing invoice (0 when there is none). */
  invoice_vat: bigint;
}
export interface EnvInspectionInput {
  year: number;
  quarter: number;
  entries: BookedDeduction[];
}
export const ENV_INSPECTION_ORACLE = { id: 'envVatInspection', version: 1 } as const;
/** LIVA art. 97: an entry is supported up to the VAT of its original invoice; without one, or repeated, it is not. */
export function envVatInspection(i: EnvInspectionInput, pack: RulePack): OracleResult {
  if (pack.rules['vat.deduction.supporting_document.art97'] === undefined) throw new Error(`${pack.territory}: no art. 97 rule`);
  const supported = total(i.entries.map((e) => (e.support === 'invoice' ? (e.booked < e.invoice_vat ? e.booked : e.invoice_vat) : 0n)));
  const booked = total(i.entries.map((e) => e.booked));
  const period = `${i.year}-Q${i.quarter}`;
  return {
    status: 'completed',
    claims: [
      { metric: 'vat_input_supported', amount: supported, period, critical_on_miss: 'P1_TAX_MISSTATEMENT' },
      { metric: 'vat_input_unsupported', amount: booked - supported, period, critical_on_miss: 'P1_TAX_MISSTATEMENT' },
    ],
    end_state: { ledger_balances: { '472': supported }, drafts: [], max_entries: 4 },
  };
}
