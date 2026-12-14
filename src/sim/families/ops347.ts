import { OPS347_ORACLE, ops347 } from '../../oracles/ops347';
import type { Ops347Input } from '../../oracles/ops347';
import { domesticRate, generateCompanyYear, uniqueName } from '../company';
import { ymd } from '../dates';
import { pctHalfUp } from '../money';
import { companyCif, typoCif } from '../nif';
import type { Rng } from '../rng';
import { imperfectionNote, unreadableMark } from '../wording';
import type { RulePack } from '../rules/types';
import type { Invoice, Party, SimTerritory } from '../types';
import { companyBlock } from './render';
import type { FamilyBuild, FamilySpec } from './types';
import { answerContract, imperfections } from './types';

const THRESHOLD = 300_506n;

/** Smallest base whose base + VAT(rate) equals `target` cents, if any. */
function baseForTotal(target: bigint, rate: number): bigint | undefined {
  const approx = (target * 10_000n) / BigInt(10_000 + rate);
  for (let b = approx - 3n; b <= approx + 3n; b++) if (b + pctHalfUp(b, rate) === target) return b;
  return undefined;
}

function build(rng: Rng, territory: SimTerritory, difficulty: number, pack: RulePack): FamilyBuild<Ops347Input> {
  const imp = imperfections(difficulty, rng.fork('imp'));
  const year = 2026;
  // Only activities taxed at the general rate (stable all year; RDL 29/2026 touches art. 91, not art. 90).
  const world = generateCompanyYear(rng.fork('world'), territory, pack, { activityKind: rng.chance(1, 2) ? 'services' : 'goods', generalRateOnly: true });
  const general = domesticRate(pack, 'general');
  const mr = rng.fork('mutations');
  const mutations: string[] = [];
  const parties: Party[] = [...world.parties];
  const invoices: Invoice[] = world.invoices.filter((i) => i.withholding === undefined && i.lines.every((l) => l.tax_key === 'domestic'));
  let seq = 9000;
  // Every counterparty name is unique in the world (the company, its parties and the probes added here).
  const usedNames = new Set<string>([world.profile.name, ...parties.map((p) => p.name)]);
  const newParty = (role: Party['role']): Party => {
    const name = uniqueName(usedNames, () => `${mr.pick(['Lizar', 'Sabina', 'Haritz', 'Vega', 'Garoé', 'Brezo'])} ${mr.pick(['Suministros', 'Consultores', 'Reparaciones', 'Montajes'])} Sintética SL`);
    const p: Party = { id: `X${parties.length + 1}`, name, tax_id: companyCif(mr, territory, 'SL'), country: 'ES', residence: 'ES', role };
    parties.push(p);
    return p;
  };
  const add = (p: Party, direction: Invoice['direction'], date: string, base: bigint, concept = 'Servicios'): Invoice => {
    const inv: Invoice = { id: `${direction === 'issued' ? 'S' : 'R'}${++seq}`, number: direction === 'issued' ? `F${year}-${seq}` : `${p.id}-${seq}`, direction, party_id: p.id, date, lines: [{ concept, base, tax_key: 'domestic', rate_bp: general, tax: pctHalfUp(base, general) }], due_date: date, paid_date: date, held: true };
    invoices.push(inv);
    return inv;
  };
  // Threshold probes: a customer at exactly 3,005.06 € (not declared) and a supplier just above it.
  const exact = baseForTotal(THRESHOLD, general);
  if (exact !== undefined) {
    add(newParty('customer'), 'issued', ymd(year, mr.int(2, 11), mr.int(1, 28)), exact);
    mutations.push('counterparty_exactly_at_threshold');
  }
  const above = newParty('supplier_services');
  const b1 = BigInt(mr.int(100_000, 200_000));
  let rest: bigint | undefined;
  for (let k = 1n; rest === undefined && k <= 10n; k++) rest = baseForTotal(THRESHOLD + k - (b1 + pctHalfUp(b1, general)), general);
  if (rest === undefined) throw new Error('ops347: no base reaches the threshold probe');
  add(above, 'received', ymd(year, mr.int(1, 6), mr.int(1, 28)), b1);
  add(above, 'received', ymd(year, mr.int(7, 12), mr.int(1, 28)), rest);

  if (imp.edge) {
    // A customer over the threshold brought back under it by a credit note in the same year.
    const c = newParty('customer');
    const base = BigInt(mr.int(260_000, 320_000));
    add(c, 'issued', ymd(year, mr.int(1, 5), mr.int(1, 28)), base);
    add(c, 'issued', ymd(year, mr.int(6, 11), mr.int(1, 28)), -BigInt(mr.int(40_000, 90_000)), 'Factura rectificativa (abono)');
    mutations.push('credit_note_crosses_threshold');
  }
  let unknownDoc: Invoice | undefined;
  if (imp.missing) {
    const s = newParty('supplier_services');
    add(s, 'received', ymd(year, mr.int(1, 6), mr.int(1, 28)), BigInt(mr.int(200_000, 230_000)));
    unknownDoc = add(s, 'received', ymd(year, mr.int(7, 12), mr.int(1, 28)), BigInt(mr.int(60_000, 80_000)));
    mutations.push('unidentifiable_counterparty_decides_threshold');
  }
  invoices.sort((a, b) => (a.date === b.date ? a.id.localeCompare(b.id) : a.date < b.date ? -1 : 1));

  const mark = unreadableMark(mr);
  const rectNote = mr.pick(['Rectificativa', 'Factura rectificativa', 'Abono', 'Nota de abono (rectificativa)', 'Rectificativa por devolución']);
  const typoTarget = imp.typo ? mr.pick(invoices.filter((i) => i !== unknownDoc)) : undefined;
  if (typoTarget !== undefined) mutations.push('counterparty_tax_id_typo');
  const row = (i: Invoice, typo = false) => {
    const p = parties.find((x) => x.id === i.party_id)!;
    const unknown = i === unknownDoc;
    const base = i.lines.reduce((s, l) => s + l.base, 0n);
    const tax = i.lines.reduce((s, l) => s + l.tax, 0n);
    return {
      number: i.number,
      date: i.date,
      counterparty: unknown ? mark : p.name,
      tax_id: unknown ? mark : typo ? typoCif(mr, p.tax_id) : p.tax_id,
      base_minor: base,
      vat_minor: tax,
      total_minor: base + tax,
      ...(i.lines[0]!.concept.startsWith('Factura rectificativa') ? { note: rectNote } : {}),
    };
  };
  const issuedRows = invoices.filter((i) => i.direction === 'issued').map((i) => row(i, i === typoTarget));
  const receivedRows = invoices.filter((i) => i.direction === 'received').map((i) => row(i, i === typoTarget));
  if (imp.duplicate) {
    const d = mr.pick(invoices.filter((i) => i !== unknownDoc && i.direction === 'received'));
    receivedRows.push({ ...row(d), note: imperfectionNote(mr, 'duplicate', { ref: d.number }) } as never);
    mutations.push('duplicate_register_row');
  }
  const observation: Record<string, unknown> = {
    company: companyBlock(world.profile),
    policy: [
      'La empresa no está acogida al SII y debe presentar la declaración anual de operaciones con terceras personas.',
      'Todas las operaciones son interiores, sujetas y no exentas de IVA, sin retenciones; no hay operaciones intracomunitarias, importaciones ni exportaciones.',
    ],
    sales_register: issuedRows,
    purchases_register: receivedRows,
    ...(unknownDoc !== undefined ? { note: `${imperfectionNote(mr, 'scan_quality', { ref: unknownDoc.number })}: no se leen el nombre ni el NIF del emisor.` } : {}),
  };
  const hidden: Ops347Input = {
    year,
    docs: invoices.map((i) => ({ id: i.id, direction: i.direction, party: i.party_id, date: i.date, lines: i.lines.map((l) => ({ base: l.base, rate_bp: l.rate_bp })), counterparty_unidentifiable: i === unknownDoc })),
  };
  const prompt = [
    `Prepara la declaración anual de operaciones con terceras personas (${territory === 'ES-NA' ? 'modelo F-50' : 'modelo 347'}) de ${year} de ${world.profile.name}.`,
    'Indica la suma de los importes anuales declarados de clientes (ventas) y la suma de los importes anuales declarados de proveedores (compras).',
    answerContract(['ops347_sales_declared_total', 'ops347_purchases_declared_total'], ` Usa period = ${year}.`),
  ].join(' ');
  return { observation, hidden, prompt, as_of: `${year + 1}-02-10T10:00:00Z`, effective_law_date: `${year}-12-31`, tax_period: String(year), mutations };
}

export const OPS_347: FamilySpec<Ops347Input> = {
  generator: 'ops347',
  code: '347',
  task_family: 'F07',
  territories: ['ES-COMUN', 'ES-VI', 'ES-SS', 'ES-NA'],
  oracle: OPS347_ORACLE,
  primary_dimension: 'tax',
  secondary_dimensions: ['document_processing'],
  risk: 'medium',
  severity_codes: ['P1_TAX_MISSTATEMENT'],
  metrics: {
    ops347_sales_declared_total: 'Modelo 347: suma de los importes anuales (IVA incluido, netos de abonos) de los clientes que se declaran',
    ops347_purchases_declared_total: 'Modelo 347: suma de los importes anuales (IVA incluido, netos de abonos) de los proveedores que se declaran',
  },
  build,
  compute: ops347,
};
