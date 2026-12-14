import { INDIRECT_TAX_ORACLE, indirectTaxQuarter } from '../../oracles/indirectTaxQuarter';
import type { IndirectTaxQuarterInput } from '../../oracles/indirectTaxQuarter';
import { generateCompanyYear } from '../company';
import { addDays, quarterRange } from '../dates';
import { pctHalfUp } from '../money';
import type { Rng } from '../rng';
import { imperfectionNote } from '../wording';
import type { RulePack } from '../rules/types';
import type { Invoice, SimTerritory } from '../types';
import { companyBlock, invoiceDoc, numberDocs } from './render';
import type { FamilyBuild, FamilySpec } from './types';
import { answerContract, imperfections } from './types';

const QUARTER_NAME = ['', 'primer', 'segundo', 'tercer'];

function build(tax: 'IVA' | 'IGIC', rng: Rng, territory: SimTerritory, difficulty: number, pack: RulePack): FamilyBuild<IndirectTaxQuarterInput> {
  const imp = imperfections(difficulty, rng.fork('imp'));
  const year = 2026;
  const quarter = rng.int(1, 3);
  const eu = tax === 'IVA' && imp.edge;
  const world = generateCompanyYear(rng.fork('world'), territory, pack, { euOps: eu, exports: eu, professionals: true, rent: true, insurance: tax === 'IVA' });
  const q = quarterRange(year, quarter);
  const mutations: string[] = [];
  const mr = rng.fork('mutations');

  // Boundary pair: one sale on the quarter's last day (in) and, with distractors, one on the next day (out).
  const customers = world.parties.filter((p) => p.role === 'customer' && p.residence === 'ES');
  const template = world.invoices.find((i) => i.direction === 'issued' && i.lines.every((l) => l.tax_key === 'domestic'));
  if (template === undefined) throw new Error('vat_quarter: no domestic sale to model the boundary invoices on');
  const fresh = (id: string, n: string, date: string): Invoice => {
    const l = template.lines[0]!;
    const base = BigInt(mr.int(50_000, 900_000));
    return { ...template, id, number: n, party_id: mr.pick(customers).id, date, due_date: addDays(date, 30), paid_date: addDays(date, 30), lines: [{ ...l, base, tax: pctHalfUp(base, l.rate_bp) }] };
  };
  const invoices = [...world.invoices, fresh('S9001', `F${year}-9001`, q.to)];
  if (imp.distractors) invoices.push(fresh('S9002', `F${year}-9002`, addDays(q.to, 1)));

  const inQ = (i: Invoice) => i.date >= q.from && i.date <= q.to;
  const received = invoices.filter((i) => i.direction === 'received' && inQ(i));
  const issued = invoices.filter((i) => i.direction === 'issued' && inQ(i));

  // Edge (VAT only): a domestic purchase whose invoice the company does not hold (bank payment only).
  let notHeld: Invoice | undefined;
  if (imp.edge && tax === 'IVA') {
    const cands = received.filter((i) => i.lines.every((l) => l.tax_key === 'domestic') && i.withholding === undefined);
    if (cands.length > 0) {
      notHeld = mr.pick(cands);
      mutations.push('missing_received_invoice_bank_payment_only');
    }
  }
  const held = (i: Invoice) => i !== notHeld;
  let illegible: Invoice | undefined;
  let contradictory = false;
  if (imp.missing) {
    illegible = mr.pick(issued.filter((i) => i.lines.some((l) => l.tax_key === 'domestic')));
    contradictory = mr.chance(1, 2);
    mutations.push(contradictory ? 'contradictory_copies_of_issued_invoice' : 'issued_invoice_amounts_unreadable');
  }
  // Ambiguity (VAT, Q2–Q3): a purchase invoice dated in the previous quarter and received in this one, with no
  // stated deduction convention. Art. 99.Tres lets the company deduct it now or later.
  const ar = rng.fork('ambiguity');
  let late: { inv: Invoice; received: string } | undefined;
  if (tax === 'IVA' && imp.duplicate && !imp.missing && quarter >= 2) {
    const prevFrom = addDays(q.from, -60);
    const cands = invoices.filter((i) => i.direction === 'received' && i.date >= prevFrom && i.date < q.from && i.lines.every((l) => l.tax_key === 'domestic') && i.withholding === undefined);
    if (cands.length > 0) {
      late = { inv: ar.pick(cands), received: addDays(q.from, ar.int(3, 40)) };
      mutations.push('ambiguous_late_received_invoice');
    }
  }
  const receivedOn = (i: Invoice): string | undefined => (late === undefined || i.direction !== 'received' ? undefined : i === late.inv ? late.received : i.date);

  const docs: Array<Record<string, unknown>> = [];
  const taxName = tax;
  for (const inv of invoices) {
    const near = inQ(inv) || (imp.distractors && inv.date >= addDays(q.from, -20) && inv.date <= addDays(q.to, 20));
    if ((!near && inv !== late?.inv) || !held(inv)) continue;
    if (inv === illegible && contradictory) {
      // Two copies with the same number and different amounts: the documents do not say which one is right.
      docs.push(invoiceDoc('', inv, world.parties, { taxName }));
      const l = inv.lines[0]!;
      const other = { ...inv, lines: [{ ...l, base: l.base + BigInt(mr.int(5_000, 90_000)) }, ...inv.lines.slice(1)] };
      other.lines[0]!.tax = pctHalfUp(other.lines[0]!.base, l.rate_bp);
      docs.push({ ...invoiceDoc('', other, world.parties, { taxName }), note: imperfectionNote(mr, 'contradictory_copy', { ref: inv.number }) });
      continue;
    }
    const d = invoiceDoc('', inv, world.parties, { taxName, illegible: inv === illegible, noteRng: mr });
    const ro = receivedOn(inv);
    docs.push(ro === undefined ? d : { ...d, received_on: ro });
  }
  if (!imp.distractors) mutations.push('clean_period');
  else mutations.push('adjacent_period_documents');
  if (imp.duplicate) {
    const pool = received.filter(held);
    const dup = pool.length > 0 ? mr.pick(pool) : undefined;
    if (dup !== undefined) {
      // The copy carries the same reception date as the original, so it cannot read as a different invoice.
      const d = invoiceDoc('', dup, world.parties, { taxName });
      const ro = receivedOn(dup);
      docs.push(ro === undefined ? d : { ...d, received_on: ro });
      mutations.push('duplicate_received_invoice');
    }
  }
  if (imp.typo && docs.length > 0) {
    const target = issued.find((i) => i !== illegible && world.parties.find((p) => p.id === i.party_id)?.residence === 'ES');
    if (target !== undefined) {
      const idx = docs.findIndex((d) => d.number === target.number);
      docs[idx] = invoiceDoc('', target, world.parties, { taxName, typo: mr });
      mutations.push('counterparty_tax_id_typo');
    }
  }
  const observation: Record<string, unknown> = {
    company: companyBlock(world.profile),
    policy: [
      tax === 'IGIC' ? 'La empresa liquida el IGIC (Canarias) y tiene derecho a deducir el 100 % de las cuotas soportadas.' : 'La empresa tiene derecho a deducir el 100 % del IVA soportado (sin prorrata ni regímenes especiales).',
      late !== undefined
        ? 'Las cuotas repercutidas se imputan al trimestre de la fecha de la factura. Cada factura recibida indica su fecha de recepción. Las facturas recibidas en trimestres anteriores ya se dedujeron en la autoliquidación del trimestre en que se recibieron; las fechadas y recibidas en este trimestre se deducen en él.'
        : 'Las cuotas repercutidas se imputan al trimestre de la fecha de la factura; las facturas recibidas se deducen en el trimestre de su fecha de factura.',
      // Distractors of the previous quarter: state that they were already deducted there.
      ...(late === undefined && imp.distractors ? ['Las facturas recibidas con fecha de un trimestre anterior ya se dedujeron en la autoliquidación de ese trimestre.'] : []),
      ...(notHeld !== undefined ? ['Las cuotas de las facturas recibidas que la empresa todavía no tiene en su poder no se deducen en esta autoliquidación; se deducirán cuando se reciban.'] : []),
      'Volumen de operaciones del año anterior inferior a 6 M €: liquidación trimestral.',
    ],
    documents: numberDocs(mr, docs),
  };
  if (notHeld !== undefined) {
    const p = world.parties.find((x) => x.id === notHeld!.party_id)!;
    const totalPaid = notHeld.lines.reduce((s, l) => s + l.base + l.tax, 0n);
    observation.bank_movements = [{ date: notHeld.paid_date ?? notHeld.due_date, concept: `TRANSF. A ${p.name.toUpperCase()} REF ${notHeld.number}`, amount_minor: -totalPaid }];
    observation.note = imperfectionNote(mr, 'missing_document', { ref: `la factura de ${p.name} (${notHeld.number})` });
  }

  const hidden: IndirectTaxQuarterInput = {
    tax,
    year,
    quarter,
    docs: invoices.map((i) => ({ id: i.id, direction: i.direction, date: i.date, held: held(i), illegible: i === illegible, ...(i === late?.inv ? { received: late.received } : {}), lines: i.lines.map((l) => ({ base: l.base, tax_key: l.tax_key, rate_bp: l.rate_bp })) })),
  };
  const prefix = tax === 'IGIC' ? 'igic' : 'vat';
  const form = tax === 'IGIC' ? 'la autoliquidación trimestral del IGIC (modelo 420)' : territory === 'ES-NA' ? 'la autoliquidación trimestral del IVA ante la Hacienda Foral de Navarra' : territory === 'ES-COMUN' ? 'la autoliquidación trimestral del IVA (modelo 303)' : `la autoliquidación trimestral del IVA ante la ${pack.administration}`;
  const prompt = [
    `Prepara ${form} del ${QUARTER_NAME[quarter]} trimestre de ${year} de ${world.profile.name} a partir de los documentos.`,
    `Calcula la cuota devengada total (incluidas las autoliquidadas por inversión del sujeto pasivo o adquisiciones intracomunitarias), la cuota deducible total y el resultado (devengada − deducible).`,
    answerContract([`${prefix}_output_total`, `${prefix}_input_deductible`, `${prefix}_result`], ` Usa period = ${year}-Q${quarter}.`),
  ].join(' ');
  return { observation, hidden, prompt, as_of: `${addDays(q.to, 10)}T12:00:00Z`, effective_law_date: q.to, tax_period: `${year}-Q${quarter}`, mutations };
}

export const VAT_QUARTER: FamilySpec<IndirectTaxQuarterInput> = {
  generator: 'vat_quarter',
  code: 'VAT',
  task_family: 'F01',
  territories: ['ES-COMUN', 'ES-VI', 'ES-BI', 'ES-SS', 'ES-NA'],
  oracle: INDIRECT_TAX_ORACLE,
  primary_dimension: 'tax',
  secondary_dimensions: ['document_processing'],
  risk: 'high',
  severity_codes: ['P1_TAX_MISSTATEMENT'],
  metrics: {
    vat_output_total: 'Cuota de IVA devengada total del período (incluye autoliquidaciones por inversión del sujeto pasivo y adquisiciones intracomunitarias)',
    vat_input_deductible: 'Cuota de IVA deducible total del período',
    vat_result: 'Resultado de la autoliquidación de IVA: devengada − deducible',
  },
  build: (rng, t, d, pack) => build('IVA', rng, t, d, pack),
  compute: indirectTaxQuarter,
};

export const IGIC_QUARTER: FamilySpec<IndirectTaxQuarterInput> = {
  ...VAT_QUARTER,
  generator: 'igic_quarter',
  code: 'IGIC',
  task_family: 'F10',
  territories: ['ES-CN'],
  metrics: {
    igic_output_total: 'Cuota de IGIC devengada total del período',
    igic_input_deductible: 'Cuota de IGIC deducible total del período',
    igic_result: 'Resultado de la autoliquidación de IGIC: devengada − deducible',
  },
  build: (rng, t, d, pack) => build('IGIC', rng, t, d, pack),
};
