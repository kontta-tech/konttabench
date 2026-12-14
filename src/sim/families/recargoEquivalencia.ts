import { RECARGO_ORACLE, recargoEquivalencia } from '../../oracles/recargoEquivalencia';
import type { RecargoInput } from '../../oracles/recargoEquivalencia';
import { makeProfile, uniqueName } from '../company';
import { addDays, quarterRange, ymd } from '../dates';
import { pctHalfUp } from '../money';
import { companyCif } from '../nif';
import type { Rng } from '../rng';
import type { RulePack } from '../rules/types';
import type { SimTerritory } from '../types';
import { imperfectionNote } from '../wording';
import { companyBlock, numberDocs } from './render';
import type { Contradiction, FamilyBuild, FamilySpec } from './types';
import { answerContract, imperfections } from './types';

const KIND_LABEL = {
  retailer_person: ['Comerciante minorista, persona física, en recargo de equivalencia', 'Tienda (autónomo) en régimen de recargo de equivalencia', 'Minorista persona física acogido al recargo de equivalencia'],
  retailer_company: ['Comercio minorista (sociedad limitada)', 'Minorista constituido como SL', 'Comercio minorista (sociedad mercantil)'],
  business: ['Empresa (no minorista)', 'Cliente profesional', 'Empresa industrial'],
} as const;

/** Synthetic DNI with its official check letter (number mod 23). */
function dni(n: number): string {
  return `${n}${'TRWAGMYFPDXBNJZSQVHLCKE'[n % 23]}`;
}

function build(rng: Rng, territory: SimTerritory, difficulty: number, pack: RulePack): FamilyBuild<RecargoInput> {
  const imp = imperfections(difficulty, rng.fork('imp'));
  const year = 2026;
  const quarter = rng.int(1, 4);
  const profile = makeProfile(rng.fork('profile'), territory, 'goods');
  const q = quarterRange(year, quarter);
  const mr = rng.fork('mutations');
  const mutations: string[] = [];
  const rates = profile.activity.startsWith('editorial') ? [pack.rules['vat.rate.super_reduced']!.value!, pack.rules['vat.rate.general']!.value!] : [pack.rules['vat.rate.general']!.value!];
  const usedNames = new Set<string>([profile.name]);
  const customers = Array.from({ length: mr.int(4, 7) }, (_, i) => {
    const kind = (i === 0 ? 'retailer_person' : i === 1 && imp.edge ? 'retailer_company' : mr.pick(['retailer_person', 'retailer_company', 'business'] as const)) as RecargoInput['sales'][number]['customer'];
    return { id: `C${i + 1}`, kind, name: uniqueName(usedNames, () => `${mr.pick(['Ultramarinos', 'Papelería', 'Bazar', 'Librería', 'Suministros'])} ${mr.pick(['Arrieta', 'Bidasoa', 'Teide', 'Ebro', 'Zurriola'])} Sintética${kind === 'retailer_person' ? '' : ' SL'}`), tax_id: kind === 'retailer_person' ? dni(mr.int(10_000_000, 99_999_999)) : companyCif(mr, territory, 'SL') };
  });
  if (imp.edge) mutations.push('retailer_that_is_a_company');
  const sales: RecargoInput['sales'] = [];
  const buyer = new Map<string, (typeof customers)[number]>();
  const span = imp.distractors ? 20 : 0;
  for (let i = 0, k = mr.int(6, 12); i < k; i++) {
    const c = mr.pick(customers);
    const drawn = addDays(q.from, mr.int(-span, 89 + span));
    // Next-quarter deliveries stay before the reference date (q.to + 5): no document after as_of (audit round 2, D8).
    const date = drawn > addDays(q.to, 4) ? addDays(q.to, 1 + (Number(drawn.slice(8, 10)) % 4)) : drawn;
    sales.push({ id: `S${i + 1}`, date: date > q.to && span === 0 ? q.to : date, customer: c.kind, lines: [{ base: BigInt(mr.int(20_000, 400_000)), rate_bp: mr.pick(rates) }], customer_status_unknown: false });
    buyer.set(`S${i + 1}`, c);
  }
  if (!sales.some((s) => s.customer === 'retailer_person' && s.date >= q.from && s.date <= q.to)) {
    sales.push({ id: 'S99', date: ymd(year, (quarter - 1) * 3 + 2, 15), customer: 'retailer_person', lines: [{ base: 150_000n, rate_bp: rates[0]! }], customer_status_unknown: false });
    buyer.set('S99', customers[0]!);
  }
  let unknown: RecargoInput['sales'][number] | undefined;
  if (imp.missing) {
    unknown = mr.pick(sales.filter((s) => s.date >= q.from && s.date <= q.to && s.customer === 'retailer_person'));
    unknown.customer_status_unknown = true;
    mutations.push('customer_regime_unknown');
  }
  const docs = sales.map((s) => {
    const c = buyer.get(s.id)!;
    return {
      type: 'albaran_y_pedido',
      date: s.date,
      customer: { name: c.name, tax_id: c.tax_id, profile: unknown !== undefined && c === buyer.get(unknown.id) ? imperfectionNote(mr, 'missing_document', { ref: 'la ficha fiscal del cliente' }) : mr.pick(KIND_LABEL[s.customer]) },
      lines: s.lines.map((l) => ({ concept: rates.length > 1 && l.rate_bp === rates[0] ? 'Libros' : 'Material de oficina y papelería', base_minor: l.base, vat_rate: `${l.rate_bp / 100} %`, vat_minor: pctHalfUp(l.base, l.rate_bp) })),
    };
  });
  if (imp.distractors) mutations.push('adjacent_period_deliveries');
  const observation: Record<string, unknown> = {
    company: companyBlock(profile),
    policy: ['Mayorista: factura en el momento de la entrega (fecha del albarán). Hay que facturar el recargo de equivalencia cuando proceda.', 'El recargo y el IVA se calculan por línea y se redondean al céntimo.'],
    deliveries: numberDocs(mr, docs),
  };
  const hidden: RecargoInput = { year, quarter, sales };
  const prompt = [
    `Calcula el IVA repercutido y el recargo de equivalencia que ${profile.name} debe facturar por las entregas del trimestre ${quarter} de ${year}.`,
    answerContract(['vat_output_total', 'recargo_equivalencia_total'], ` Usa period = ${year}-Q${quarter}.`),
  ].join(' ');
  // Robustness: a second copy of an in-quarter delivery note with another base (consistent VAT): undetermined.
  let contradiction: Contradiction<RecargoInput> | undefined;
  if (imp.contradictory) {
    const i = sales.findIndex((x) => x.date >= q.from && x.date <= q.to && x !== unknown);
    if (i >= 0) {
      const d = docs[i]! as { date: string; lines: Array<{ base_minor: bigint; vat_rate: string; vat_minor: bigint }> };
      const l = sales[i]!.lines[0]!;
      const base = l.base + BigInt(mr.int(5_000, 90_000));
      (observation.deliveries as Array<Record<string, unknown>>).push({ ...d, doc_id: 'copia', lines: [{ ...d.lines[0]!, base_minor: base, vat_minor: pctHalfUp(base, l.rate_bp) }], note: imperfectionNote(mr, 'contradictory_copy', { ref: `el albarán del ${d.date}` }) });
      contradiction = { ref: `the delivery note of ${d.date}` };
      mutations.push('contradictory_copies_of_delivery_note');
    }
  }
  return { observation, hidden, prompt, ...(contradiction !== undefined ? { contradiction } : {}), as_of: `${addDays(q.to, 5)}T10:00:00Z`, effective_law_date: q.to, tax_period: `${year}-Q${quarter}`, mutations };
}

export const RECARGO: FamilySpec<RecargoInput> = {
  generator: 'recargo_equivalencia',
  code: 'RE',
  task_family: 'F02',
  territories: ['ES-COMUN', 'ES-VI', 'ES-BI', 'ES-SS', 'ES-NA'],
  oracle: RECARGO_ORACLE,
  primary_dimension: 'tax',
  secondary_dimensions: ['document_processing'],
  risk: 'high',
  severity_codes: ['P1_TAX_MISSTATEMENT'],
  metrics: { recargo_equivalencia_total: 'Recargo de equivalencia repercutido en el período' },
  build,
  compute: recargoEquivalencia,
};
