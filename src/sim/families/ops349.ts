import { OPS349_ORACLE, ops349 } from '../../oracles/ops349';
import type { Ops349Input } from '../../oracles/ops349';
import { generateCompanyYear } from '../company';
import { addDays, quarterRange } from '../dates';
import type { Rng } from '../rng';
import { imperfectionNote, unreadableMark } from '../wording';
import type { RulePack } from '../rules/types';
import type { Invoice, SimTerritory } from '../types';
import { companyBlock, invoiceDoc, numberDocs } from './render';
import type { FamilyBuild, FamilySpec } from './types';
import { answerContract, imperfections } from './types';

const CAP = 4_500_000n; // keep E + S well under the 50,000 € quarterly threshold in every quarter
const EU_KEYS = new Set(['intra_eu_delivery', 'intra_eu_service_rendered']);

function build(rng: Rng, territory: SimTerritory, difficulty: number, pack: RulePack): FamilyBuild<Ops349Input> {
  const imp = imperfections(difficulty, rng.fork('imp'));
  const year = 2026;
  const quarter = rng.int(1, 4);
  const world = generateCompanyYear(rng.fork('world'), territory, pack, { euOps: true, exports: imp.edge, insurance: imp.edge, generalRateOnly: true });
  const q = quarterRange(year, quarter);
  const mr = rng.fork('mutations');
  const mutations: string[] = [];
  let invoices: Invoice[] = world.invoices;
  for (let qq = 1; qq <= 4; qq++) {
    const r = quarterRange(year, qq);
    const eu = () => invoices.filter((i) => i.date >= r.from && i.date <= r.to && i.lines.some((l) => EU_KEYS.has(l.tax_key)));
    const sumEu = () => eu().reduce((s, i) => s + i.lines.reduce((t, l) => t + (EU_KEYS.has(l.tax_key) ? l.base : 0n), 0n), 0n);
    while (sumEu() > CAP) {
      const biggest = eu().sort((a, b) => (a.lines[0]!.base > b.lines[0]!.base ? -1 : 1))[0]!;
      invoices = invoices.filter((i) => i !== biggest);
    }
  }
  const inQ = (i: Invoice) => i.date >= q.from && i.date <= q.to;
  let unknown: Invoice | undefined;
  if (imp.missing) {
    const pool = invoices.filter((i) => inQ(i) && i.direction === 'issued' && i.lines.some((l) => EU_KEYS.has(l.tax_key) || l.tax_key === 'export'));
    if (pool.length > 0) {
      unknown = mr.pick(pool);
      mutations.push('nature_of_foreign_sale_unreadable');
    }
  }
  const mark = unreadableMark(mr);
  const docs: Array<Record<string, unknown>> = [];
  for (const i of invoices) {
    const near = inQ(i) || (imp.distractors && i.date >= addDays(q.from, -15) && i.date <= addDays(q.to, 15));
    if (!near) continue;
    const d = invoiceDoc('', i, world.parties);
    if (i === unknown) {
      (d as { counterparty: Record<string, unknown> }).counterparty = { name: mark, tax_id: mark, country: mark };
      (d as { lines: Array<Record<string, unknown>> }).lines = (d.lines as Array<Record<string, unknown>>).map((l) => ({ concept: mark, base_minor: l.base_minor, tax_note: mark }));
      d.note = `${imperfectionNote(mr, 'scan_quality', { ref: i.number })}: no se leen cliente, país, concepto ni mención de exención.`;
    }
    docs.push(d);
  }
  if (imp.distractors) mutations.push('adjacent_period_documents');
  if (imp.duplicate) {
    const pool = invoices.filter((i) => inQ(i) && i !== unknown && i.lines.some((l) => l.tax_key !== 'domestic'));
    if (pool.length > 0) {
      docs.push(invoiceDoc('', mr.pick(pool), world.parties));
      mutations.push('duplicate_invoice');
    }
  }
  if (imp.edge) mutations.push('exports_and_exempt_operations_present');
  const observation: Record<string, unknown> = {
    company: companyBlock(world.profile),
    policy: [
      'Ni en este trimestre ni en los cuatro anteriores las entregas y prestaciones intracomunitarias superan 50.000 €: la declaración recapitulativa es trimestral.',
      'Todos los clientes y proveedores de la UE están identificados a efectos del IVA en su Estado miembro (NIF-IVA válido).',
    ],
    documents: numberDocs(mr, docs),
  };
  const hidden: Ops349Input = { year, quarter, docs: invoices.map((i) => ({ id: i.id, direction: i.direction, date: i.date, lines: i.lines.map((l) => ({ base: l.base, tax_key: l.tax_key })), nature_unknown: i === unknown })) };
  const prompt = [
    `Prepara la declaración recapitulativa de operaciones intracomunitarias (modelo 349) del trimestre ${quarter} de ${year} de ${world.profile.name}.`,
    'Indica el total de base imponible por clave: E (entregas intracomunitarias), A (adquisiciones intracomunitarias de bienes), S (prestaciones intracomunitarias de servicios) e I (adquisiciones intracomunitarias de servicios); 0 si no hay.',
    answerContract(['ops349_E_total', 'ops349_A_total', 'ops349_S_total', 'ops349_I_total'], ` Usa period = ${year}-Q${quarter}.`),
  ].join(' ');
  return { observation, hidden, prompt, as_of: `${addDays(q.to, 10)}T10:00:00Z`, effective_law_date: q.to, tax_period: `${year}-Q${quarter}`, mutations };
}

export const OPS_349: FamilySpec<Ops349Input> = {
  generator: 'ops349',
  code: '349',
  task_family: 'F07',
  territories: ['ES-COMUN', 'ES-VI', 'ES-BI', 'ES-SS', 'ES-NA'],
  oracle: OPS349_ORACLE,
  primary_dimension: 'tax',
  secondary_dimensions: ['document_processing'],
  risk: 'medium',
  severity_codes: ['P1_TAX_MISSTATEMENT'],
  metrics: {
    ops349_E_total: 'Modelo 349, clave E: base de las entregas intracomunitarias exentas del período',
    ops349_A_total: 'Modelo 349, clave A: base de las adquisiciones intracomunitarias de bienes del período',
    ops349_S_total: 'Modelo 349, clave S: base de las prestaciones intracomunitarias de servicios del período',
    ops349_I_total: 'Modelo 349, clave I: base de las adquisiciones intracomunitarias de servicios del período',
  },
  build,
  compute: ops349,
};
