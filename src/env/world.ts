/**
 * One company world per environment case (round-2 audit R1): every document of the workspace comes from the same
 * simulated company year, so every received invoice feeds input VAT and every withheld payment feeds the
 * withholding return. Documents get one id scheme (`DOC-0001`…, shuffled with the noise) and the id shown inside a
 * document is the workspace id (R3).
 */
import { generateCompanyYear } from '../sim/company';
import { addDays, quarterRange, ymd } from '../sim/dates';
import { invoiceDoc } from '../sim/families/render';
import type { IndirectTaxQuarterInput } from '../oracles/indirectTaxQuarter';
import type { WithholdingQuarterInput } from '../oracles/withholdingQuarter';
import type { Rng } from '../sim/rng';
import type { RulePack } from '../sim/rules/types';
import type { CompanyYear, Invoice, SimTerritory } from '../sim/types';
import { noiseDocuments } from './noise';
import type { WorkspaceDocument } from './workspace';

export type Doc = Record<string, unknown>;
const MONTHS = ['', 'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

export interface EnvWorld {
  territory: SimTerritory;
  year: number;
  quarter: number;
  tax: 'IVA' | 'IGIC';
  world: CompanyYear;
  from: string;
  to: string;
  /** Invoices of the quarter (by invoice date). */
  inQuarter: Invoice[];
  vat: IndirectTaxQuarterInput;
  wht: WithholdingQuarterInput;
}

const total = (i: Invoice): bigint => i.lines.reduce((s, l) => s + l.base + l.tax, 0n) - (i.withholding?.amount ?? 0n);

/** A clean company year and quarter (1–3) of a territory. */
export function makeWorld(rng: Rng, territory: SimTerritory, pack: RulePack): EnvWorld {
  const tax: 'IVA' | 'IGIC' = territory === 'ES-CN' ? 'IGIC' : 'IVA';
  const year = 2026;
  const quarter = rng.fork('quarter').int(1, 3);
  const world = generateCompanyYear(rng.fork('world'), territory, pack, { professionals: true, rent: true, insurance: tax === 'IVA' });
  const { from, to } = quarterRange(year, quarter);
  const inQuarter = world.invoices.filter((i) => i.date >= from && i.date <= to);
  const vat: IndirectTaxQuarterInput = { tax, year, quarter, docs: world.invoices.map((i) => ({ id: i.id, direction: i.direction, date: i.date, held: true, illegible: false, lines: i.lines.map((l) => ({ base: l.base, tax_key: l.tax_key, rate_bp: l.rate_bp })) })) };
  const wht: WithholdingQuarterInput = {
    year,
    quarter,
    payroll: world.payroll.map((p) => ({ month: p.month, gross: p.gross, irpf: p.irpf, paid_date: p.paid_date, payment_unobservable: false })),
    invoices: world.invoices.filter((i) => i.withholding !== undefined).map((i) => ({ id: i.id, kind: i.withholding!.kind, base: i.lines.reduce((s, l) => s + l.base, 0n), rate_bp: i.withholding!.rate_bp, paid_date: i.paid_date, payment_unobservable: false })),
  };
  return { territory, year, quarter, tax, world, from, to, inQuarter, vat, wht };
}

/** Renders an invoice as a document (the id is assigned later). */
export function renderInvoice(w: EnvWorld, i: Invoice, extra: Doc = {}): Doc {
  const d = invoiceDoc('', i, w.world.parties, { taxName: w.tax });
  delete d.doc_id;
  return { ...d, ...extra };
}

/**
 * The quarter's documents: invoices of the quarter (and, from `around` days before/after, neighbouring ones), the
 * payroll summaries of the quarter with their payment date, and the bank statement of the main account from the
 * start of the quarter up to `asOf` (nothing after it, R7).
 */
export function quarterDocuments(w: EnvWorld, asOf: string, o: { around?: number; payroll?: boolean; bank?: boolean; paidInQuarter?: boolean; extraBank?: Array<{ date: string; concept: string; amount: bigint }> } = {}): { docs: Doc[]; bank: Array<{ date: string; concept: string; amount: bigint }>; opening: bigint } {
  const around = o.around ?? 0;
  const lo = addDays(w.from, -around);
  const hi = addDays(w.to, around) < asOf ? addDays(w.to, around) : asOf;
  // Invoices of the window, plus (for withholding) earlier invoices paid inside the quarter. Each copy carries its
  // payment status as the invoice register shows it on the reference date.
  const paidIn = (i: Invoice) => o.paidInQuarter !== false && i.paid_date !== null && i.paid_date >= w.from && i.paid_date <= w.to && i.paid_date <= asOf && i.date <= hi;
  const status = (i: Invoice): Doc => (i.paid_date !== null && i.paid_date <= asOf ? { payment: { status: 'pagada', paid_on: i.paid_date } } : { payment: { status: 'pendiente' } });
  const docs: Doc[] = w.world.invoices.filter((i) => (i.date >= lo && i.date <= hi) || paidIn(i)).map((i) => renderInvoice(w, i, status(i)));
  if (o.payroll !== false) {
    for (const p of w.world.payroll.filter((x) => x.paid_date >= w.from && x.paid_date <= asOf)) {
      docs.push({ type: 'resumen_de_nomina', title: `Nóminas de ${MONTHS[p.month]} de ${w.year}`, month: `${w.year}-${String(p.month).padStart(2, '0')}`, employees: p.employees, gross_minor: p.gross, employee_social_security_minor: p.employee_ss, irpf_withheld_minor: p.irpf, net_paid_minor: p.net, paid_on: p.paid_date });
    }
  }
  const bank: Array<{ date: string; concept: string; amount: bigint }> = [];
  for (const i of w.world.invoices) {
    if (i.paid_date === null || i.paid_date < w.from || i.paid_date > asOf) continue;
    const p = w.world.parties.find((x) => x.id === i.party_id)!;
    bank.push({ date: i.paid_date, concept: `${i.direction === 'issued' ? 'COBRO' : 'PAGO'} FRA ${i.number} ${p.name.toUpperCase()}`, amount: (i.direction === 'issued' ? 1n : -1n) * total(i) });
  }
  for (const p of w.world.payroll) if (p.paid_date >= w.from && p.paid_date <= asOf) bank.push({ date: p.paid_date, concept: `NOMINAS ${MONTHS[p.month]!.toUpperCase()}`, amount: -p.net });
  for (const x of o.extraBank ?? []) if (x.date <= asOf) bank.push(x);
  bank.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.concept.localeCompare(b.concept)));
  const opening = BigInt(5_000_000 + (w.world.invoices.length % 7) * 1_000_000);
  if (o.bank !== false) {
    docs.push({ type: 'extracto_bancario', title: `Extracto de la cuenta principal (572) del ${w.from} al ${asOf}`, account: '572', from: w.from, to: asOf, opening_balance_minor: opening, movements: bank.map((b) => ({ date: b.date, concept: b.concept, amount_minor: b.amount })), closing_balance_minor: opening + bank.reduce((s, b) => s + b.amount, 0n) });
  }
  return { docs, bank, opening };
}

/** Assigns workspace ids (`DOC-0001`…) in a shuffled order over relevant documents and noise; the body shows the same id. */
export function assignIds(rng: Rng, relevant: Doc[], noise: Doc[]): { docs: WorkspaceDocument[]; idOf: Map<Doc, string> } {
  const all = rng.shuffle([...relevant, ...noise]);
  const idOf = new Map<Doc, string>();
  const docs = all.map((d, k) => {
    const id = `DOC-${String(k + 1).padStart(4, '0')}`;
    idOf.set(d, id);
    const type = String(d.type ?? 'documento');
    const title = typeof d.title === 'string' ? d.title : `${type.replace(/_/g, ' ')}${typeof d.number === 'string' ? ` ${d.number}` : ''}`;
    const date = typeof d.date === 'string' ? d.date : typeof d.paid_on === 'string' ? d.paid_on : typeof d.to === 'string' ? d.to : undefined;
    const { title: _t, ...body } = d;
    return { id, type, title, ...(date !== undefined ? { date } : {}), body: { doc_id: id, ...body } };
  });
  return { docs, idOf };
}

/** Noise as plain documents (no id prefix, no giveaway text), dated up to `notAfter`. */
export function noise(rng: Rng, year: number, notAfter: string, count: number): Doc[] {
  return noiseDocuments(rng, year, count, '', notAfter).map((d) => ({ type: d.type, title: d.title, date: d.date, ...d.body }));
}

export { MONTHS, total as invoiceTotal, ymd };
