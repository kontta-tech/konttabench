/**
 * Independent oracle for the quarterly IRPF instalment of an individual in estimación directa
 * (`selfEmployed130@1`, RIRPF arts. 110.1.a) and 111.1, version of 28/02/2026).
 */
import type { OracleResult } from '../sim/families/types';
import type { RulePack } from '../sim/rules/types';
import { applyBp } from './simMath';

export interface Instalment130Input {
  year: number;
  quarter: number;
  /** Income and deductible expenses of each quarter (without VAT). */
  quarters: Array<{ income: bigint; expenses: bigint; expenses_unknown: boolean }>;
  prior_year_net_yield: bigint;
}

export const INSTALMENT_130_ORACLE = { id: 'selfEmployed130', version: 1 } as const;

export function selfEmployed130(input: Instalment130Input, pack: RulePack): OracleResult {
  const rule = pack.rules['irpf.instalment.art110'];
  if (rule === undefined) throw new Error(`${pack.territory}: no art. 110 rule`);
  if (input.prior_year_net_yield <= 1_200_000n) throw new Error('the minoración of art. 110.3.c is not modelled: prior-year net yield must exceed 12,000 €');
  const upTo = input.quarters.slice(0, input.quarter);
  if (upTo.some((q) => q.expenses_unknown)) return { status: 'needs_input', claims: [], needs_input_reason: 'expenses of a quarter of the year are not determined' };
  // Amount due each quarter: 20 % of the cumulative net yield minus what should have been paid before, never negative.
  let due = 0n;
  let cumulative = 0n;
  let amount = 0n;
  for (const q of upTo) {
    cumulative += q.income - q.expenses;
    const gross = applyBp(cumulative, rule.value!) - due;
    amount = gross > 0n ? gross : 0n;
    due += amount;
  }
  return { status: 'completed', claims: [{ metric: 'irpf_instalment_130', amount, period: `${input.year}-Q${input.quarter}`, critical_on_miss: 'P1_TAX_MISSTATEMENT' }] };
}
