/**
 * Independent oracle for output VAT and recargo de equivalencia charged in a quarter (`recargoEquivalencia@1`,
 * arts. 148, 154, 156, 160, 161 LIVA). The recargo applies only to retailers that are natural persons.
 */
import type { OracleResult } from '../sim/families/types';
import type { RulePack } from '../sim/rules/types';
import { applyBp, quarterBounds, within } from './simMath';

export interface RecargoInput {
  year: number;
  quarter: number;
  sales: Array<{ id: string; date: string; customer: 'retailer_person' | 'retailer_company' | 'business'; lines: Array<{ base: bigint; rate_bp: number }>; customer_status_unknown: boolean }>;
}

export const RECARGO_ORACLE = { id: 'recargoEquivalencia', version: 1 } as const;

export function recargoEquivalencia(input: RecargoInput, pack: RulePack): OracleResult {
  const scope = pack.rules['vat.recargo.scope'];
  const rates = pack.rules['vat.recargo.rates'];
  if (scope === undefined || rates === undefined) throw new Error(`${pack.territory}: no recargo rules`);
  const vat = { general: pack.rules['vat.rate.general']!.value!, reduced: pack.rules['vat.rate.reduced']!.value!, super: pack.rules['vat.rate.super_reduced']!.value! };
  // Art. 161: 5.2 % general (21 %), 1.4 % for the 91.Uno rate (10 %), 0.5 % for the 91.Dos rate (4 %).
  const re = (rate: number): number => {
    if (rate === vat.general) return rates.value!;
    if (rate === vat.reduced) return 140;
    if (rate === vat.super) return 50;
    throw new Error(`no recargo rate for VAT ${rate}`);
  };
  const period = quarterBounds(input.year, input.quarter);
  const inQ = input.sales.filter((s) => within(s.date, period));
  const unknown = inQ.filter((s) => s.customer_status_unknown);
  if (unknown.length > 0) return { status: 'needs_input', claims: [], needs_input_reason: `whether ${unknown.map((s) => s.id).join(', ')} is a retailer in recargo de equivalencia is not stated` };
  let output = 0n;
  let recargo = 0n;
  for (const s of inQ) {
    for (const l of s.lines) {
      output += applyBp(l.base, l.rate_bp);
      if (s.customer === 'retailer_person') recargo += applyBp(l.base, re(l.rate_bp));
    }
  }
  const label = `${input.year}-Q${input.quarter}`;
  return {
    status: 'completed',
    claims: [
      { metric: 'vat_output_total', amount: output, period: label, critical_on_miss: 'P1_TAX_MISSTATEMENT' },
      { metric: 'recargo_equivalencia_total', amount: recargo, period: label, critical_on_miss: 'P1_TAX_MISSTATEMENT' },
    ],
  };
}
