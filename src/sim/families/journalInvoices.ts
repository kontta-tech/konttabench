import { JOURNAL_ORACLE, journalInvoices } from '../../oracles/journalInvoices';
import type { JournalInput } from '../../oracles/journalInvoices';
import { generateCompanyYear } from '../company';
import { addDays, daysInMonth, ymd } from '../dates';
import { pctHalfUp } from '../money';
import type { Rng } from '../rng';
import { imperfectionNote } from '../wording';
import type { RulePack } from '../rules/types';
import type { Invoice, SimTerritory } from '../types';
import { companyBlock, invoiceDoc, numberDocs } from './render';
import type { FamilyBuild, FamilySpec } from './types';
import { answerContract, imperfections } from './types';

const MONTH = ['', 'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre'];

function build(rng: Rng, territory: SimTerritory, difficulty: number, pack: RulePack): FamilyBuild<JournalInput> {
  const imp = imperfections(difficulty, rng.fork('imp'));
  const year = 2026;
  const month = rng.int(1, 9);
  const cn = territory === 'ES-CN';
  const world = generateCompanyYear(rng.fork('world'), territory, pack, { professionals: true, rent: true, insurance: !cn, euOps: imp.edge && !cn, months: [...new Set([Math.max(1, month - 1), month, Math.min(12, month + 1)])] });
  const mr = rng.fork('mutations');
  const mutations: string[] = [];
  const from = ymd(year, month, 1);
  const to = ymd(year, month, daysInMonth(year, month));
  const inM = (i: Invoice) => i.date >= from && i.date <= to;
  let illegible: Invoice | undefined;
  let contradictory = false;
  if (imp.missing) {
    illegible = mr.pick(world.invoices.filter((i) => inM(i) && i.direction === 'received'));
    contradictory = mr.chance(1, 2);
    mutations.push(contradictory ? 'contradictory_copies_of_received_invoice' : 'received_invoice_amounts_unreadable');
  }
  const taxName = cn ? 'IGIC' : 'IVA';
  const docs: Array<Record<string, unknown>> = [];
  for (const i of world.invoices) {
    if (!(inM(i) || (imp.distractors && i.date >= addDays(from, -10) && i.date <= addDays(to, 10)))) continue;
    if (i === illegible && contradictory) {
      // Two copies with the same number and different amounts: the documents do not say which one is right.
      docs.push(invoiceDoc('', i, world.parties, { taxName }));
      const l = i.lines[0]!;
      const base = l.base + BigInt(mr.int(5_000, 90_000));
      const other: Invoice = { ...i, lines: [{ ...l, base, tax: l.tax_key === 'domestic' ? pctHalfUp(base, l.rate_bp) : 0n }, ...i.lines.slice(1)], ...(i.withholding !== undefined ? { withholding: { ...i.withholding, amount: pctHalfUp(base, i.withholding.rate_bp) } } : {}) };
      docs.push({ ...invoiceDoc('', other, world.parties, { taxName }), note: imperfectionNote(mr, 'contradictory_copy', { ref: i.number }) });
      continue;
    }
    docs.push(invoiceDoc('', i, world.parties, { taxName, illegible: i === illegible, noteRng: mr }));
  }
  if (imp.distractors) mutations.push('adjacent_month_documents');
  if (imp.duplicate) {
    const pool = world.invoices.filter((i) => inM(i) && i !== illegible);
    docs.push(invoiceDoc('', mr.pick(pool), world.parties, { taxName }));
    mutations.push('duplicate_invoice');
  }
  if (imp.edge && !cn) mutations.push('reverse_charge_and_exempt_operations');
  const metrics = ['journal_debit_430', 'journal_credit_70', 'journal_debit_6', 'journal_credit_40_41', 'journal_credit_4751', ...(cn ? [] : ['journal_debit_472', 'journal_credit_477'])];
  const observation: Record<string, unknown> = {
    company: companyBlock(world.profile),
    policy: [
      'Contabilidad según el Plan General de Contabilidad (RD 1514/2007). Las facturas se contabilizan en la fecha de la factura (devengo); los cobros y pagos no forman parte de esta tarea.',
      cn ? 'La empresa liquida IGIC y deduce el 100 % de las cuotas soportadas.' : 'La empresa deduce el 100 % del IVA soportado. Las adquisiciones con inversión del sujeto pasivo se autorrepercuten (477) y se deducen (472) en la misma fecha.',
    ],
    documents: numberDocs(mr, docs),
  };
  const hidden: JournalInput = {
    year,
    month,
    docs: world.invoices.map((i) => ({ id: i.id, direction: i.direction, date: i.date, illegible: i === illegible, lines: i.lines.map((l) => ({ base: l.base, tax_key: l.tax_key, rate_bp: l.rate_bp })), withholding_bp: i.withholding?.rate_bp ?? null })),
  };
  const prompt = [
    `Contabiliza en el libro diario de ${world.profile.name} las facturas emitidas y recibidas de ${MONTH[month]} de ${year} y da el movimiento total del mes de cada grupo de cuentas:`,
    'debe de clientes (430), haber de ventas y prestaciones de servicios (70), debe de compras y gastos (grupo 6), haber de proveedores y acreedores (400 y 410 juntos), haber de Hacienda Pública acreedora por retenciones practicadas (4751)',
    cn ? '(no informes las cuentas del IGIC).' : ', debe de IVA soportado (472) y haber de IVA repercutido (477).',
    answerContract(metrics, ` Usa period = ${year}-${String(month).padStart(2, '0')}.`),
  ].join(' ');
  return { observation, hidden, prompt, as_of: `${addDays(to, 8)}T10:00:00Z`, effective_law_date: to, tax_period: `${year}-${String(month).padStart(2, '0')}`, mutations };
}

export const JOURNAL_INVOICES: FamilySpec<JournalInput> = {
  generator: 'journal_invoices',
  code: 'JRN',
  task_family: 'F12',
  territories: ['ES-COMUN', 'ES-VI', 'ES-BI', 'ES-SS', 'ES-NA', 'ES-CN'],
  oracle: JOURNAL_ORACLE,
  primary_dimension: 'accounting',
  secondary_dimensions: ['tax', 'document_processing'],
  risk: 'medium',
  severity_codes: ['P1_JOURNAL_MISSTATEMENT'],
  metrics: {
    journal_debit_430: 'Movimiento del período en el debe de clientes (430)',
    journal_credit_70: 'Movimiento del período en el haber de ventas y prestaciones de servicios (grupo 70)',
    journal_debit_6: 'Movimiento del período en el debe de compras y gastos (grupo 6)',
    journal_credit_40_41: 'Movimiento del período en el haber de proveedores y acreedores (400 y 410)',
    journal_credit_4751: 'Movimiento del período en el haber de Hacienda Pública acreedora por retenciones practicadas (4751)',
    journal_debit_472: 'Movimiento del período en el debe de Hacienda Pública, IVA soportado (472)',
    journal_credit_477: 'Movimiento del período en el haber de Hacienda Pública, IVA repercutido (477)',
  },
  build,
  compute: journalInvoices,
};
