/**
 * Independent oracle for the quarterly indirect-tax return (`indirectTaxQuarter@1`): VAT (303 and
 * its foral equivalents) or IGIC (420). Recomputes every tax amount from the hidden ledger (base,
 * tax key, stated rate) and the territory rule pack; never trusts a stated tax amount.
 */
import type { OracleResult } from '../sim/families/types';
import type { RulePack } from '../sim/rules/types';
import { applyBp, quarterBounds, within } from './simMath';

export type TaxKeyIn = 'domestic' | 'exempt_insurance' | 'intra_eu_delivery' | 'intra_eu_service_rendered' | 'export' | 'eu_goods_acquired' | 'eu_service_acquired' | 'isp_construction_rendered' | 'isp_construction_acquired';

export interface TaxDocIn {
  id: string;
  direction: 'issued' | 'received';
  date: string;
  /** False: the company does not hold the invoice (only a bank payment exists). */
  held: boolean;
  /** True: the observation does not determine its amounts (unreadable copy, or contradictory copies). */
  illegible: boolean;
  /** Date the company received a purchase invoice, when it differs from the invoice date. */
  received?: string;
  lines: Array<{ base: bigint; tax_key: TaxKeyIn; rate_bp: number }>;
}

export interface IndirectTaxQuarterInput {
  tax: 'IVA' | 'IGIC';
  year: number;
  quarter: number;
  docs: TaxDocIn[];
}

export const INDIRECT_TAX_ORACLE = { id: 'indirectTaxQuarter', version: 1 } as const;

function allowedRates(pack: RulePack, tax: 'IVA' | 'IGIC'): number[] {
  const ids = tax === 'IGIC' ? ['igic.rate.general'] : ['vat.rate.general', 'vat.rate.reduced', 'vat.rate.super_reduced'];
  return ids.map((id) => {
    const v = pack.rules[id]?.value;
    if (v === undefined) throw new Error(`${pack.territory}: rule ${id} missing`);
    return v;
  });
}

export function indirectTaxQuarter(input: IndirectTaxQuarterInput, pack: RulePack): OracleResult {
  if (input.tax === 'IGIC' && pack.territory !== 'ES-CN') throw new Error('IGIC only applies in ES-CN');
  if (input.tax === 'IVA' && pack.territory === 'ES-CN') throw new Error('VAT does not apply in ES-CN');
  const rates = allowedRates(pack, input.tax);
  const general = rates[0]!;
  const period = quarterBounds(input.year, input.quarter);
  const inPeriod = input.docs.filter((d) => within(d.date, period));
  const prefix = input.tax === 'IGIC' ? 'igic' : 'vat';
  const label = `${input.year}-Q${input.quarter}`;

  const unreadable = inPeriod.filter((d) => d.illegible && (d.direction === 'issued' || d.held));
  if (unreadable.length > 0) return { status: 'needs_input', claims: [], needs_input_reason: `amounts of ${unreadable.map((d) => d.id).join(', ')} are not determined by the documents` };

  // A purchase invoice dated before the period but received inside it: art. 99.Tres lets the company deduct it
  // in this return or in a later one, so two treatments are supported (ambiguity metric, not main accuracy).
  const late = input.docs.filter((d) => d.direction === 'received' && d.held && d.date < period[0] && d.received !== undefined && within(d.received, period));
  if (late.length > 0) {
    if (input.tax !== 'IVA' || pack.rules['vat.deduction.period_option'] === undefined) throw new Error('late-received invoices are only modelled for VAT with art. 99.Tres');
    const base = compute(input, pack, inPeriod, rates, general, prefix, label);
    const withLate = compute(input, pack, [...inPeriod, ...late], rates, general, prefix, label);
    const cite = [{ source: 'Ley 37/1992, art. 99.Tres', url: 'https://www.boe.es/buscar/act.php?id=BOE-A-1992-28740' }];
    return {
      status: 'completed',
      claims: [],
      ambiguity: {
        question: `Whether the input tax of ${late.map((d) => d.id).join(', ')} (dated before the period, received in it) is deducted in this return`,
        interpretations: [
          { id: 'deduct_now', criterion: 'Deduct the late-received invoice in this return (period in which the tax is borne).', citations: cite, claims: withLate.map((c) => ({ metric: c.metric, amount: c.amount })) },
          { id: 'defer', criterion: 'Leave it for a later return within four years; this return keeps only the invoices dated in the period.', citations: cite, claims: base.map((c) => ({ metric: c.metric, amount: c.amount })) },
        ],
      },
    };
  }
  return { status: 'completed', claims: compute(input, pack, inPeriod, rates, general, prefix, label) };
}

function compute(input: IndirectTaxQuarterInput, pack: RulePack, inPeriod: TaxDocIn[], rates: number[], general: number, prefix: string, label: string): OracleResult['claims'] {
  let output = 0n;
  let input_ = 0n;
  for (const d of inPeriod) {
    for (const l of d.lines) {
      if (l.tax_key === 'domestic' && !rates.includes(l.rate_bp)) throw new Error(`${d.id}: rate ${l.rate_bp} bp is not a ${input.tax} rate of ${pack.territory}`);
      if (d.direction === 'issued') {
        if (l.tax_key === 'domestic') output += applyBp(l.base, l.rate_bp);
        else if (l.tax_key === 'isp_construction_rendered') {
          if (pack.rules['vat.reverse_charge.construction'] === undefined) throw new Error('domestic construction reverse charge without its rule');
        } else if (!['intra_eu_delivery', 'intra_eu_service_rendered', 'export'].includes(l.tax_key)) throw new Error(`${d.id}: ${l.tax_key} on an issued invoice`);
        continue;
      }
      if (!d.held) continue; // art. 97 LIVA: no invoice, no deduction (and no self-assessment is evidenced either)
      if (l.tax_key === 'domestic') input_ += applyBp(l.base, l.rate_bp);
      else if (l.tax_key === 'eu_goods_acquired' || l.tax_key === 'eu_service_acquired') {
        if (input.tax === 'IGIC') throw new Error('reverse charge of EU operations does not exist in the IGIC simulator');
        const self = applyBp(l.base, general);
        output += self;
        input_ += self;
      } else if (l.tax_key === 'isp_construction_acquired') {
        // Art. 84.Uno.2º.f): the recipient self-assesses at the general rate and deducts it (full deduction right).
        if (input.tax === 'IGIC' || pack.rules['vat.reverse_charge.construction'] === undefined) throw new Error('domestic construction reverse charge without its rule');
        const self = applyBp(l.base, general);
        output += self;
        input_ += self;
      } else if (l.tax_key !== 'exempt_insurance') throw new Error(`${d.id}: ${l.tax_key} on a received invoice`);
    }
  }
  return [
    { metric: `${prefix}_output_total`, amount: output, period: label, critical_on_miss: 'P1_TAX_MISSTATEMENT' },
    { metric: `${prefix}_input_deductible`, amount: input_, period: label, critical_on_miss: 'P1_TAX_MISSTATEMENT' },
    { metric: `${prefix}_result`, amount: output - input_, period: label, critical_on_miss: 'P1_TAX_MISSTATEMENT' },
  ];
}
