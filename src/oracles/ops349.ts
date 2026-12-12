/**
 * Independent oracle for the quarterly recapitulative statement of intra-EU operations
 * (`ops349@1`): taxable bases (without VAT) by key E, A, S, I for the quarter.
 */
import type { OracleResult } from '../sim/families/types';
import type { RulePack } from '../sim/rules/types';
import { quarterBounds, total, within } from './simMath';

export interface Ops349Input {
  year: number;
  quarter: number;
  docs: Array<{ id: string; direction: 'issued' | 'received'; date: string; lines: Array<{ base: bigint; tax_key: string }>; nature_unknown: boolean }>;
}

export const OPS349_ORACLE = { id: 'ops349', version: 1 } as const;

const KEY: Record<string, 'E' | 'A' | 'S' | 'I'> = {
  intra_eu_delivery: 'E',
  eu_goods_acquired: 'A',
  intra_eu_service_rendered: 'S',
  eu_service_acquired: 'I',
};

export function ops349(input: Ops349Input, pack: RulePack): OracleResult {
  if (pack.rules['ops349.keys'] === undefined || pack.rules['ops349.quarterly'] === undefined) throw new Error(`${pack.territory}: no 349 rules`);
  const period = quarterBounds(input.year, input.quarter);
  const label = `${input.year}-Q${input.quarter}`;
  const docs = input.docs.filter((d) => within(d.date, period));
  const unknown = docs.filter((d) => d.nature_unknown);
  if (unknown.length > 0) return { status: 'needs_input', claims: [], needs_input_reason: `nature of ${unknown.map((d) => d.id).join(', ')} cannot be read` };
  const sums: Record<'E' | 'A' | 'S' | 'I', bigint[]> = { E: [], A: [], S: [], I: [] };
  for (const d of docs) for (const l of d.lines) if (KEY[l.tax_key] !== undefined) sums[KEY[l.tax_key]!].push(l.base);
  // Quarterly filing needs E + S ≤ 50,000 € in the quarter (and the four previous ones, checked by the generator).
  const es = total(sums.E) + total(sums.S);
  if (es > BigInt(pack.rules['ops349.quarterly']!.value!)) throw new Error(`${label}: E+S ${es} exceeds the quarterly threshold`);
  return {
    status: 'completed',
    claims: (['E', 'A', 'S', 'I'] as const).map((k) => ({ metric: `ops349_${k}_total`, amount: total(sums[k]), period: label, critical_on_miss: 'P1_TAX_MISSTATEMENT' })),
  };
}
