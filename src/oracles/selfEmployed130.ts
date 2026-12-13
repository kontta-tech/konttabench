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
  /** Foral territories: net yield and sales of the penultimate year (2024); its return unreadable. */
  penultimate_year_net_yield?: bigint;
  penultimate_year_turnover?: bigint;
  penultimate_unknown?: boolean;
}

export const INSTALMENT_130_ORACLE = { id: 'selfEmployed130', version: 2 } as const;

/** Basque territories (5 % of the 2024 yield; Q1 2026 exempt) and Navarra (bracket percentage of the 2024 yield, in quarters). */
function foral130(input: Instalment130Input, pack: RulePack): OracleResult {
  const claim = (amount: bigint): OracleResult => ({ status: 'completed', claims: [{ metric: 'irpf_instalment_130', amount, period: `${input.year}-Q${input.quarter}`, critical_on_miss: 'P1_TAX_MISSTATEMENT' }] });
  const basque = pack.rules['irpf.foral.instalment'];
  if (basque !== undefined && input.year === 2026 && input.quarter === 1) return claim(0n); // 2026 urgent measures
  if (input.penultimate_unknown === true) return { status: 'needs_input', claims: [], needs_input_reason: 'the net yield of the penultimate year is not readable' };
  const y = input.penultimate_year_net_yield!;
  if (basque !== undefined) {
    if (y > 0n) return claim(applyBp(y, basque.value!));
    if (pack.territory !== 'ES-BI') throw new Error('only the Bizkaia generator draws a non-positive penultimate yield');
    return claim(applyBp(input.penultimate_year_turnover!, 50)); // DF 47/2014 art. 110.1 a): 0.5 % of sales
  }
  if (y <= 1_200_000n) throw new Error('Navarra generator draws yields above 12,000 €');
  const rate = y <= 2_400_000n ? 1200 : y <= 3_600_000n ? 1800 : pack.rules['irpf.na.instalment']!.value!;
  const annual = applyBp(y, rate);
  if (annual % 4n !== 0n) throw new Error('Navarra generator draws yields whose instalment splits in four exact parts');
  return claim(annual / 4n);
}

export function selfEmployed130(input: Instalment130Input, pack: RulePack): OracleResult {
  if (pack.rules['irpf.foral.instalment'] !== undefined || pack.rules['irpf.na.instalment'] !== undefined) return foral130(input, pack);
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
