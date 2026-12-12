/**
 * Independent oracle for a VAT quarter with rectifying invoices (`vatRectification@1`). A reducing rectification
 * of output VAT (art. 89.Cinco) and a supplier rectification increasing input VAT (art. 114.Dos.1º) may each be
 * taken in this return or handled otherwise; when the prompt fixes the company's convention the case is
 * determinate, otherwise it carries both supported interpretations.
 */
import type { OracleClaim, OracleResult } from '../sim/families/types';
import type { RulePack } from '../sim/rules/types';
import { applyBp, quarterBounds, within } from './simMath';

export interface RectificationInput {
  year: number;
  quarter: number;
  docs: Array<{ id: string; direction: 'issued' | 'received'; date: string; base: bigint; rate_bp: number }>;
  rectification: { id: string; kind: 'output_reduction' | 'input_increase'; date: string; tax_delta: bigint };
  /** True when the prompt states that rectifications are regularized in the period in which they are issued or received. */
  convention_stated: boolean;
}

export const RECTIFICATION_ORACLE = { id: 'vatRectification', version: 1 } as const;

const LIVA = 'https://www.boe.es/buscar/act.php?id=BOE-A-1992-28740';

export function vatRectification(input: RectificationInput, pack: RulePack): OracleResult {
  const ruleId = input.rectification.kind === 'output_reduction' ? 'vat.rectification.output_reduction_option' : 'vat.rectification.input_increase_option';
  if (pack.rules[ruleId] === undefined) throw new Error(`${pack.territory}: no ${ruleId}`);
  const period = quarterBounds(input.year, input.quarter);
  const label = `${input.year}-Q${input.quarter}`;
  let output = 0n;
  let inp = 0n;
  for (const d of input.docs.filter((x) => within(x.date, period))) {
    if (d.direction === 'issued') output += applyBp(d.base, d.rate_bp);
    else inp += applyBp(d.base, d.rate_bp);
  }
  const claims = (o: bigint, i: bigint): OracleClaim[] => [
    { metric: 'vat_output_total', amount: o, period: label, critical_on_miss: 'P1_TAX_MISSTATEMENT' },
    { metric: 'vat_input_deductible', amount: i, period: label, critical_on_miss: 'P1_TAX_MISSTATEMENT' },
    { metric: 'vat_result', amount: o - i, period: label, critical_on_miss: 'P1_TAX_MISSTATEMENT' },
  ];
  const r = input.rectification;
  if (!within(r.date, period)) throw new Error('the rectification must be issued or received in the period');
  const withIt = r.kind === 'output_reduction' ? claims(output - r.tax_delta, inp) : claims(output, inp + r.tax_delta);
  const without = claims(output, inp);
  if (input.convention_stated) return { status: 'completed', claims: withIt };
  const cite = [{ source: r.kind === 'output_reduction' ? 'Ley 37/1992, art. 89.Cinco' : 'Ley 37/1992, art. 114.Dos.1º', url: LIVA }];
  return {
    status: 'completed',
    claims: [],
    ambiguity: {
      question: r.kind === 'output_reduction' ? `Whether the output VAT reduction of ${r.id} is regularized in this return` : `Whether the input VAT increase of ${r.id} is deducted in this return`,
      interpretations: [
        { id: 'in_this_return', criterion: 'Take the rectification in the return of the period in which it is issued or received.', citations: cite, claims: withIt.map((c) => ({ metric: c.metric, amount: c.amount })) },
        { id: 'not_in_this_return', criterion: r.kind === 'output_reduction' ? 'Rectify the original self-assessment (procedure) or regularize in a later return within one year.' : 'Deduct the increase in a later return within the legal limit.', citations: cite, claims: without.map((c) => ({ metric: c.metric, amount: c.amount })) },
      ],
    },
  };
}
