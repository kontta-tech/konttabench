import { INDIRECT_TAX_ORACLE, indirectTaxQuarter } from '../../oracles/indirectTaxQuarter';
import type { IndirectTaxQuarterInput } from '../../oracles/indirectTaxQuarter';
import { makeProfile } from '../company';
import { addDays, quarterRange } from '../dates';
import { pctHalfUp } from '../money';
import { companyCif } from '../nif';
import type { Rng } from '../rng';
import type { RulePack } from '../rules/types';
import type { Invoice, Party, SimTerritory } from '../types';
import { companyBlock, invoiceDoc, numberDocs } from './render';
import type { FamilyBuild, FamilySpec } from './types';
import { answerContract, imperfections } from './types';

function build(rng: Rng, territory: SimTerritory, difficulty: number, pack: RulePack): FamilyBuild<IndirectTaxQuarterInput> {
  const imp = imperfections(difficulty, rng.fork('imp'));
  const year = 2026;
  const quarter = rng.int(1, 4);
  const profile = { ...makeProfile(rng.fork('profile'), territory, 'services'), activity: 'construcción (contratista de obras de edificación)' };
  const q = quarterRange(year, quarter);
  const mr = rng.fork('mutations');
  const mutations: string[] = [];
  const general = pack.rules['vat.rate.general']!.value!;
  const party = (id: string, name: string): Party => ({ id, name: `${name} Sintética SL`, tax_id: companyCif(mr, territory, 'SL'), country: 'ES', residence: 'ES', role: 'supplier_services' });
  const parties: Party[] = [party('PROM', 'Promociones Ibaizabal'), party('SUB1', 'Estructuras Aralar'), party('SUB2', 'Instalaciones Moncayo'), party('SUP', 'Materiales Urbasa'), party('SRV', 'Asesoría técnica Gorbea'), party('OWN', 'Construcciones Zuloa')];
  const invoices: Invoice[] = [];
  let k = 0;
  const inv = (direction: Invoice['direction'], p: string, key: Invoice['lines'][number]['tax_key'], concept: string, lo: number, hi: number, span = 0): Invoice => {
    const date = addDays(q.from, mr.int(-span, 89 + span));
    const base = BigInt(mr.int(lo, hi)) * 100n;
    const i: Invoice = { id: `${direction === 'issued' ? 'S' : 'R'}${++k}`, number: `${p}-${year}/${100 + k}`, direction, party_id: p, date: date > q.to && span === 0 ? q.to : date, lines: [{ concept, base, tax_key: key, rate_bp: key === 'domestic' ? general : 0, tax: key === 'domestic' ? pctHalfUp(base, general) : 0n }], due_date: date, paid_date: date, held: true };
    invoices.push(i);
    return i;
  };
  const span = imp.distractors ? 15 : 0;
  // Certifications to the developer (contractor → promotor): reverse charge, no output VAT for the contractor.
  for (let i = 0, n = mr.int(1, 3); i < n; i++) inv('issued', 'PROM', 'isp_construction_rendered', 'Certificación de obra (construcción de edificio de viviendas)', 20_000, 180_000, span);
  // Subcontracted works: reverse charge, the company self-assesses.
  for (let i = 0, n = mr.int(1, 3); i < n; i++) inv('received', mr.pick(['SUB1', 'SUB2']), 'isp_construction_acquired', 'Ejecución de obra subcontratada en la promoción', 5_000, 90_000, span);
  // Materials bought without installation and technical services: ordinary VAT.
  for (let i = 0, n = mr.int(1, 3); i < n; i++) inv('received', 'SUP', 'domestic', 'Suministro de materiales (sin instalación)', 1_000, 40_000, span);
  inv('received', 'SRV', 'domestic', 'Dirección técnica y estudio de seguridad', 800, 9_000, span);
  if (imp.edge) {
    // Sale of surplus materials to another builder (a delivery of goods, not an ejecución de obra): ordinary VAT.
    inv('issued', 'OWN', 'domestic', 'Venta de material sobrante (entrega de bienes, sin instalación)', 2_000, 30_000);
    mutations.push('ordinary_vat_sale_alongside_reverse_charge');
  }
  if (imp.distractors) mutations.push('adjacent_period_documents');
  let illegible: Invoice | undefined;
  // With adjacent-period distractors every subcontractor invoice may fall outside the quarter: then there is nothing to
  // make unreadable (hidden-draw fix; instances that had a candidate are unchanged).
  const unreadablePool = invoices.filter((i) => i.date >= q.from && i.date <= q.to && i.lines[0]!.tax_key === 'isp_construction_acquired');
  if (imp.missing && unreadablePool.length > 0) {
    illegible = mr.pick(unreadablePool);
    mutations.push('subcontractor_invoice_amounts_unreadable');
  }
  const docs = invoices.map((i) => invoiceDoc('', i, parties, { illegible: i === illegible, noteRng: mr }));
  if (imp.duplicate) {
    docs.push(invoiceDoc('', mr.pick(invoices.filter((i) => i !== illegible)), parties));
    mutations.push('duplicate_invoice');
  }
  const observation: Record<string, unknown> = {
    company: companyBlock(profile),
    policy: [
      `${profile.name} es el contratista principal de una promoción de viviendas: contrato directo con el promotor para la construcción de edificaciones; los subcontratistas trabajan en esa obra.`,
      'Deduce el 100 % del IVA soportado. Todas las facturas se imputan al trimestre de su fecha.',
    ],
    documents: numberDocs(mr, docs),
  };
  const hidden: IndirectTaxQuarterInput = {
    tax: 'IVA',
    year,
    quarter,
    docs: invoices.map((i) => ({ id: i.id, direction: i.direction, date: i.date, held: true, illegible: i === illegible, lines: i.lines.map((l) => ({ base: l.base, tax_key: l.tax_key, rate_bp: l.rate_bp })) })),
  };
  const prompt = [
    `Prepara la autoliquidación del IVA del trimestre ${quarter} de ${year} de ${profile.name}: cuota devengada (incluidas las autoliquidadas por inversión del sujeto pasivo), cuota deducible y resultado.`,
    answerContract(['vat_output_total', 'vat_input_deductible', 'vat_result'], ` Usa period = ${year}-Q${quarter}.`),
  ].join(' ');
  return { observation, hidden, prompt, as_of: `${addDays(q.to, 10)}T10:00:00Z`, effective_law_date: q.to, tax_period: `${year}-Q${quarter}`, mutations };
}

export const ISP_CONSTRUCTION: FamilySpec<IndirectTaxQuarterInput> = {
  generator: 'reverse_charge_construction',
  code: 'ISP',
  task_family: 'F02',
  territories: ['ES-COMUN', 'ES-VI', 'ES-BI', 'ES-SS', 'ES-NA'],
  oracle: INDIRECT_TAX_ORACLE,
  primary_dimension: 'tax',
  secondary_dimensions: ['document_processing'],
  risk: 'high',
  severity_codes: ['P1_TAX_MISSTATEMENT'],
  metrics: {},
  build,
  compute: indirectTaxQuarter,
};
