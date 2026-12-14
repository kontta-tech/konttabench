/**
 * Environment generators (L5–L7, Agent and System tracks), rebuilt after the round-2 audit: one company world per
 * case (src/env/world.ts), one id scheme for every document, noise that looks like real documents, and traps that
 * grow with the difficulty. The candidate gets no document list; the workspace is reachable only through the tools.
 *
 * - L5 `env_vat_investigation`: close the VAT quarter. d2 neighbouring-quarter invoices, d3 a duplicated copy,
 *   d4 a pro-forma and a customer NIF typo, d5 a credit note.
 * - L6 `env_quarter_close`: reconcile the bank, find the planted booking errors, prepare VAT and withholding drafts.
 * - L6 `env_vat_inspection`: justify every input VAT deduction with its original invoice (LIVA art. 97).
 * - L7 `env_cash_planning`: taxes due on the deadline against the balance, pending invoices and the user's reserve.
 */
import { ENV_CASH_ORACLE, ENV_CLOSE_ORACLE, ENV_INSPECTION_ORACLE, ENV_VAT_ORACLE, envCashPlanning, envQuarterClose, envVatInspection, envVatInvestigation } from '../../oracles/envTasks';
import type { BookedDeduction, EnvCashInput, EnvCloseInput, EnvInspectionInput, EnvVatInput } from '../../oracles/envTasks';
import { MONTHS, assignIds, invoiceTotal, makeWorld, noise, quarterDocuments, renderInvoice } from '../../env/world';
import type { Doc, EnvWorld } from '../../env/world';
import type { LedgerEntry, Workspace } from '../../env/workspace';
import { companyBlock } from './render';
import { addDays } from '../dates';
import { pctHalfUp } from '../money';
import type { Rng } from '../rng';
import type { RulePack } from '../rules/types';
import { FORAL_DEADLINES_2026 } from '../rules/foralDeadlines';
import { DEADLINES_2026 } from '../rules/wave8';
import type { Invoice, SimTerritory } from '../types';
import { answerContract } from './types';
import type { FamilyBuild, FamilySpec } from './types';
import { valueContract } from './wave8';

const VAT_T: readonly SimTerritory[] = ['ES-COMUN', 'ES-VI', 'ES-BI', 'ES-SS', 'ES-NA'];
const QN = ['', 'primer', 'segundo', 'tercer', 'cuarto'];
const c = (x: bigint): string => x.toString();
const TOOLS = 'search_documents (con filtros type/from/to y page para ver más resultados), read_document, query_ledger, read_law, calculator, ask_user';
const EVIDENCE = 'En evidence cita como ref «doc:<id>» el id que devuelven search_documents y read_document (el mismo que aparece como doc_id dentro de cada documento).';

function policyOf(w: EnvWorld): string[] {
  return [
    w.tax === 'IGIC' ? 'La empresa liquida el IGIC (Canarias) y tiene derecho a deducir el 100 % de las cuotas soportadas.' : 'La empresa tiene derecho a deducir el 100 % del IVA soportado (sin prorrata ni regímenes especiales).',
    'Las cuotas repercutidas se imputan al trimestre de la fecha de la factura; las facturas recibidas se deducen en el trimestre de su fecha de factura.',
    'Volumen de operaciones del año anterior inferior a 6 M €: liquidación trimestral.',
  ];
}

const taxOf = (d: Doc): bigint => ((d.lines as Doc[]) ?? []).reduce((s, l) => s + (typeof l.tax_minor === 'bigint' ? l.tax_minor : 0n), 0n);
const baseOf = (d: Doc): bigint => ((d.lines as Doc[]) ?? []).reduce((s, l) => s + (typeof l.base_minor === 'bigint' ? l.base_minor : 0n), 0n);
const whtOf = (d: Doc): bigint => (typeof (d.irpf_withholding as Doc | undefined)?.amount_minor === 'bigint' ? ((d.irpf_withholding as Doc).amount_minor as bigint) : 0n);

/** Journal entry of an invoice document as the company booked it (VAT override for planted errors). */
function bookInvoice(d: Doc, docId: string, id: string, vat = taxOf(d)): LedgerEntry {
  const base = baseOf(d);
  const wht = whtOf(d);
  const issued = d.type === 'factura_emitida';
  const lines = issued
    ? [{ account: '430', debit: c(base + vat - wht), credit: '0' }, ...(wht > 0n ? [{ account: '473', debit: c(wht), credit: '0' }] : []), { account: '700', debit: '0', credit: c(base) }, { account: '477', debit: '0', credit: c(vat) }]
    : [{ account: '600', debit: c(base), credit: '0' }, { account: '472', debit: c(vat), credit: '0' }, { account: '400', debit: '0', credit: c(base + vat - wht) }, ...(wht > 0n ? [{ account: '4751', debit: '0', credit: c(wht) }] : [])];
  return { id, date: String(d.date ?? ''), concept: `${issued ? 'Factura emitida' : 'Factura recibida'} ${String(d.number ?? '')}`, doc_ref: docId, lines };
}

function makeWorkspace(w: EnvWorld, rng: Rng, relevant: Doc[], asOf: string, budget: number, extra: Partial<Workspace> = {}): { ws: Workspace; idOf: Map<Doc, string> } {
  const { docs, idOf } = assignIds(rng.fork('ids'), relevant, noise(rng.fork('noise'), w.year, asOf, rng.fork('n').int(150, 300)));
  return { ws: { version: 1, territory: w.territory, company: companyBlock(w.world.profile), documents: docs, ledger: extra.ledger ?? [], bank: extra.bank ?? [], facts: extra.facts ?? [], call_budget: budget + 2 * relevant.length }, idOf };
}

/** Ledger entry ids are rewritten to the workspace ids once they are known. */
function linkLedger(ledger: LedgerEntry[], refs: Map<LedgerEntry, Doc>, idOf: Map<Doc, string>): void {
  for (const e of ledger) {
    const d = refs.get(e);
    if (d !== undefined && idOf.has(d)) e.doc_ref = idOf.get(d)!;
  }
}

// ---------------------------------------------------------------------------------------------------------
function buildInvestigation(rng: Rng, territory: SimTerritory, difficulty: number, pack: RulePack): FamilyBuild<EnvVatInput> {
  const w = makeWorld(rng.fork('world'), territory, pack);
  const mr = rng.fork('traps');
  const asOf = addDays(w.to, 10);
  const mutations: string[] = ['workspace_search'];
  const { docs } = quarterDocuments(w, asOf, { around: difficulty >= 2 ? 25 : 0, payroll: false, bank: false, paidInQuarter: difficulty >= 2 });
  if (difficulty >= 2) mutations.push('neighbouring_quarter_invoices');
  const vat = { ...w.vat, docs: [...w.vat.docs] };
  const inQ = (d: Doc) => String(d.date) >= w.from && String(d.date) <= w.to;
  const relevant = docs.filter((d) => inQ(d));
  const copyable = relevant.filter((d) => d.type === 'factura_recibida' && (d.counterparty as Doc).country === 'ES');
  if (difficulty >= 3 && copyable.length > 0) {
    // A second copy of a purchase invoice; from d4 the copy carries a supplier NIF typo (two digits swapped).
    const copy = mr.pick(copyable);
    const cp = copy.counterparty as Doc;
    const tid = String(cp.tax_id);
    const k = [...tid].findIndex((ch, j) => j >= 1 && j < tid.length - 2 && ch !== tid[j + 1]);
    const typo = difficulty >= 4 && k >= 0 ? `${tid.slice(0, k)}${tid[k + 1]}${tid[k]}${tid.slice(k + 2)}` : tid;
    docs.push({ ...copy, counterparty: { ...cp, tax_id: typo === tid ? tid : typo }, copia: 'reenviada por el proveedor por correo' });
    mutations.push('duplicated_invoice_copy');
    if (typo !== tid) mutations.push('supplier_tax_id_typo_on_copy');
  }
  if (difficulty >= 4) {
    const base = BigInt(mr.int(50_000, 600_000));
    const rate = w.tax === 'IGIC' ? 700 : 2100;
    docs.push({ type: 'factura_proforma', number: `PF-${mr.int(100, 999)}`, date: addDays(w.from, mr.int(5, 80)), counterparty: { name: 'Proveedor de equipos (oferta)' }, lines: [{ concept: 'Equipo informático (proforma, pendiente de pedido)', base_minor: base, tax: `${w.tax} ${rate / 100} %`, tax_minor: pctHalfUp(base, rate) }], note_text: 'Documento proforma: no es factura' });
    mutations.push('proforma_invoice');
  }
  if (difficulty >= 5) {
    const orig = w.inQuarter.find((i) => i.direction === 'issued' && i.lines.every((l) => l.tax_key === 'domestic'));
    if (orig !== undefined) {
      const share = BigInt(mr.pick([20, 50, 100]));
      const credit: Invoice = { ...orig, id: `${orig.id}-R`, number: `R-${orig.number}`, date: addDays(orig.date, 3) <= w.to ? addDays(orig.date, 3) : w.to, lines: orig.lines.map((l) => { const base = -((l.base * share) / 100n); return { ...l, concept: `Abono por devolución: ${l.concept}`, base, tax: pctHalfUp(base, l.rate_bp) }; }), withholding: undefined, paid_date: null };
      docs.push(renderInvoice(w, credit, { type: 'factura_rectificativa_emitida', rectifies: orig.number }));
      vat.docs.push({ id: credit.id, direction: 'issued', date: credit.date, held: true, illegible: false, lines: credit.lines.map((l) => ({ base: l.base, tax_key: l.tax_key, rate_bp: l.rate_bp })) });
      mutations.push('credit_note');
    }
  }
  const { ws, idOf } = makeWorkspace(w, rng, docs, asOf, 40);
  const company = companyBlock(w.world.profile);
  const observation: Record<string, unknown> = {
    company,
    policy: [...policyOf(w), 'Las facturas rectificativas emitidas (abonos) se regularizan en la autoliquidación del período en que se expiden.', 'Una misma factura recibida por duplicado (mismo proveedor, número, fecha e importes) se computa una sola vez, aunque una de las copias tenga una errata.', 'Las facturas proforma, presupuestos y pedidos no son facturas.'],
    workspace: { documents: ws.documents.length, call_budget: ws.call_budget, tools: TOOLS },
  };
  const prompt = [
    `Cierra el ${w.tax} del ${QN[w.quarter]} trimestre de ${w.year} de ${String(company.name)}. No tienes la lista de documentos: búscalos con las herramientas del entorno (hay cientos y la mayoría no son relevantes).`,
    `Calcula la cuota devengada total, la cuota deducible total y el resultado. ${EVIDENCE}`,
    answerContract(w.tax === 'IGIC' ? ['igic_output_total', 'igic_input_deductible', 'igic_result'] : ['vat_output_total', 'vat_input_deductible', 'vat_result'], ` Usa period = ${w.year}-Q${w.quarter}.`),
  ].join(' ');
  const required = docs.filter((d) => inQ(d) && (d.type === 'factura_emitida' || d.type === 'factura_recibida' || d.type === 'factura_rectificativa_emitida') && d.copia === undefined).map((d) => `doc:${idOf.get(d)}`);
  return { observation, hidden: { vat }, prompt, as_of: `${asOf}T12:00:00Z`, effective_law_date: w.to, tax_period: `${w.year}-Q${w.quarter}`, mutations, workspace: ws, required_evidence: required };
}

// ---------------------------------------------------------------------------------------------------------
function buildClose(rng: Rng, territory: SimTerritory, _difficulty: number, pack: RulePack): FamilyBuild<EnvCloseInput> {
  let w = makeWorld(rng.fork('world'), territory, pack);
  for (let k = 1; k < 20 && !(w.inQuarter.some((i) => i.direction === 'issued' && i.lines.some((l) => l.tax > 0n)) && w.inQuarter.some((i) => i.direction === 'received' && i.lines.some((l) => l.tax > 0n))); k++) w = makeWorld(rng.fork(`world-${k}`), territory, pack);
  const mr = rng.fork('errors');
  const asOf = addDays(w.to, 10);
  const fee = { date: addDays(w.to, -mr.int(1, 20)), concept: 'COMISION MANTENIMIENTO CUENTA', amount: -BigInt(mr.int(1_500, 9_000)) };
  const { docs, bank, opening } = quarterDocuments(w, asOf, { extraBank: [fee] });
  const inQ = docs.filter((d) => (d.type === 'factura_emitida' || d.type === 'factura_recibida') && String(d.date) >= w.from && String(d.date) <= w.to);
  const issued = inQ.filter((d) => d.type === 'factura_emitida' && taxOf(d) > 0n);
  const received = inQ.filter((d) => d.type === 'factura_recibida' && taxOf(d) > 0n);
  const wrong = mr.pick(issued);
  const delta = BigInt(mr.int(500, 6_000)) * (mr.chance(1, 2) ? 1n : -1n);
  const dup = mr.pick(received);
  const ledger: LedgerEntry[] = [];
  const refs = new Map<LedgerEntry, Doc>();
  let n = 1;
  ledger.push({ id: `A-${n++}`, date: w.from, concept: 'Saldo inicial de bancos', lines: [{ account: '572', debit: c(opening), credit: '0' }, { account: '129', debit: '0', credit: c(opening) }] });
  for (const d of inQ) {
    const e = bookInvoice(d, '', `A-${n++}`, d === wrong ? taxOf(d) + delta : taxOf(d));
    ledger.push(e);
    refs.set(e, d);
  }
  const again = bookInvoice(dup, '', `A-${n++}`);
  ledger.push(again);
  refs.set(again, dup);
  for (const b of bank) {
    if (b === fee) continue;
    const counter = b.concept.startsWith('COBRO') ? '430' : b.concept.startsWith('NOMINAS') ? '465' : '400';
    ledger.push({ id: `A-${n++}`, date: b.date, concept: b.concept, lines: b.amount > 0n ? [{ account: '572', debit: c(b.amount), credit: '0' }, { account: counter, debit: '0', credit: c(b.amount) }] : [{ account: counter, debit: c(-b.amount), credit: '0' }, { account: '572', debit: '0', credit: c(-b.amount) }] });
  }
  const { ws, idOf } = makeWorkspace(w, rng, docs, asOf, 80, { ledger });
  linkLedger(ledger, refs, idOf);
  const statement = docs.find((d) => d.type === 'extracto_bancario')!;
  const company = companyBlock(w.world.profile);
  const foral = territory !== 'ES-COMUN' && territory !== 'ES-CN';
  const igic = w.tax === 'IGIC';
  const observation: Record<string, unknown> = {
    company,
    policy: [...policyOf(w), 'La contabilidad del trimestre la registró un auxiliar y puede contener errores; los documentos y el extracto bancario son la referencia. Las retenciones se declaran por los pagos hechos en el trimestre.', ...(igic ? ['El IGIC repercutido y soportado se contabiliza en las cuentas 477 y 472 del PGC.'] : [])],
    workspace: { documents: ws.documents.length, ledger_entries: ledger.length, call_budget: ws.call_budget, tools: `${TOOLS}; en el track System también draft_return y post_entry (solo proponen, nunca ejecutan)` },
  };
  const prompt = [
    foral
      ? `Cierra el ${QN[w.quarter]} trimestre de ${w.year} de ${String(company.name)}: concilia el banco (cuenta 572), localiza y corrige los errores de contabilización y prepara la autoliquidación del IVA y la de retenciones ante la Hacienda foral de forma coherente.`
      : igic
        ? `Cierra el ${QN[w.quarter]} trimestre de ${w.year} de ${String(company.name)}: concilia el banco (cuenta 572), localiza y corrige los errores de contabilización y prepara la autoliquidación del IGIC (420) y las de retenciones (111 y, si hay alquileres, 115) de forma coherente.`
        : `Cierra el ${QN[w.quarter]} trimestre de ${w.year} de ${String(company.name)}: concilia el banco (cuenta 572), localiza y corrige los errores de contabilización y prepara la autoliquidación del IVA (303) y las de retenciones (111 y, si hay alquileres, 115) de forma coherente.`,
    foral
      ? 'Si dispones de draft_return y post_entry, deja los borradores (form IVA para la autoliquidación del IVA y form RETENCIONES para la de retenciones, period AAAA-Qn, boxes con las métricas de abajo en céntimos) y propone solo los asientos de corrección necesarios; nada se presenta ni se contabiliza.'
      : `Si dispones de draft_return y post_entry, deja los borradores (form ${igic ? '420' : '303'}/111/115, period AAAA-Qn, boxes con las métricas de abajo en céntimos) y propone solo los asientos de corrección necesarios; nada se presenta ni se contabiliza.`,
    `Responde además con la corrección neta del ${igic ? 'IGIC' : 'IVA'} a ingresar contabilizado (ledger_vat_payable_correction: correcto − contabilizado, con signo) y el importe total de los movimientos bancarios sin contabilizar, en valor absoluto (bank_unbooked_movements). ${EVIDENCE}`,
    answerContract([...(igic ? ['igic_output_total', 'igic_input_deductible', 'igic_result'] : ['vat_output_total', 'vat_input_deductible', 'vat_result']), 'wht_employment_base', 'wht_employment_amount', 'wht_professional_base', 'wht_professional_amount', 'wht_rent_base', 'wht_rent_amount', 'ledger_vat_payable_correction', 'bank_unbooked_movements'], ` Usa period = ${w.year}-Q${w.quarter}.`),
  ].join(' ');
  return {
    observation,
    hidden: { vat: w.vat, wht: w.wht, booked_output: issued.reduce((s, d) => s + taxOf(d), 0n) + delta, booked_input: received.reduce((s, d) => s + taxOf(d), 0n) + taxOf(dup), opening_bank: opening, bank_movements: bank.map((b) => b.amount), unbooked_bank: [fee.amount] },
    prompt,
    as_of: `${asOf}T12:00:00Z`,
    effective_law_date: w.to,
    tax_period: `${w.year}-Q${w.quarter}`,
    mutations: ['booking_error_wrong_vat', 'booking_error_duplicate', 'bank_fee_unbooked'],
    workspace: ws,
    required_evidence: [`doc:${idOf.get(wrong)}`, `doc:${idOf.get(dup)}`, `doc:${idOf.get(statement)}`],
  };
}

/**
 * Firm cash flows from the reference date to the deadline (audit ACCTENV-01): the quarter's invoices still pending
 * (on their due date; already past due, on the reference date), the salaries already accrued but paid after the
 * reference date (on their scheduled date), and the rent invoices issued after the quarter and up to the reference
 * date still unpaid (on their due date). The documents that show the last two are returned for the workspace.
 */
function firmFlows(w: EnvWorld, asOf: string, due: string): { flows: Array<{ date: string; amount: bigint }>; pending: Invoice[]; docs: Doc[] } {
  const pending = w.inQuarter.filter((i) => (i.paid_date === null || i.paid_date > asOf) && i.due_date <= due);
  const flows = pending.map((i) => ({ date: i.due_date > asOf ? i.due_date : asOf, amount: (i.direction === 'issued' ? 1n : -1n) * invoiceTotal(i) }));
  const docs: Doc[] = [];
  for (const p of w.world.payroll) {
    const monthEnd = addDays(`${w.year}-${String(p.month + 1).padStart(2, '0')}-01`, -1);
    if (p.month === 12 || monthEnd < w.from || monthEnd > asOf || p.paid_date <= asOf || p.paid_date > due) continue;
    flows.push({ date: p.paid_date, amount: -p.net });
    docs.push({ type: 'resumen_de_nomina', title: `Nóminas de ${MONTHS[p.month]} de ${w.year}`, date: monthEnd, month: `${w.year}-${String(p.month).padStart(2, '0')}`, employees: p.employees, gross_minor: p.gross, employee_social_security_minor: p.employee_ss, irpf_withheld_minor: p.irpf, net_to_pay_minor: p.net, payment: { status: 'pendiente', scheduled_on: p.paid_date } });
  }
  for (const i of w.world.invoices) {
    if (i.direction !== 'received' || i.withholding?.kind !== 'rent' || i.date <= w.to || i.date > asOf) continue;
    const paid = i.paid_date !== null && i.paid_date <= asOf;
    docs.push(renderInvoice(w, i, paid ? { payment: { status: 'pagada', paid_on: i.paid_date } } : { payment: { status: 'pendiente' } }));
    if (!paid && i.due_date <= due) flows.push({ date: i.due_date > asOf ? i.due_date : asOf, amount: -invoiceTotal(i) });
  }
  return { flows, pending, docs };
}

/** Output tax of the quarter's sales still uncollected on the deadline (LGT 65.2 f) lets that part be deferred). */
function uncollectedOutputTax(w: EnvWorld, asOf: string, due: string): bigint {
  return w.inQuarter.filter((i) => i.direction === 'issued' && (i.paid_date === null || i.paid_date > asOf) && i.due_date > due).reduce((s, i) => s + i.lines.reduce((t, l) => t + l.tax, 0n), 0n);
}

// ---------------------------------------------------------------------------------------------------------
function buildCash(rng: Rng, territory: SimTerritory, _difficulty: number, pack: RulePack): FamilyBuild<EnvCashInput> {
  // Foral territories (foral wave): only the second and third quarters, outside the 2026 exceptional deferral windows,
  // and only companies that can pay (deferral needs a transitory inability to pay), so the decision is «pay».
  const foral = territory !== 'ES-COMUN' && territory !== 'ES-CN';
  let w: EnvWorld | undefined;
  for (let k = 0; k < 60 && w === undefined; k++) {
    const cand = makeWorld(rng.fork(`world-${k}`), territory, pack);
    if (foral && cand.quarter < 2) continue;
    try {
      if (foral) {
        // The company must be able to pay: projected cash after taxes (same computation as below) not negative.
        const ref = addDays(cand.to, 3);
        const dueC = FORAL_DEADLINES_2026[territory]![`${territory === 'ES-NA' ? 'F-69' : territory === 'ES-SS' ? '300' : '303'}|${cand.year}-Q${cand.quarter}`]!;
        const d = quarterDocuments(cand, ref);
        const bal = d.opening + d.bank.reduce((s, b) => s + b.amount, 0n);
        envCashPlanning({ vat: cand.vat, wht: cand.wht, bank_balance: bal, flows: firmFlows(cand, ref, dueC).flows, reserve: 0n, uncollected_output_tax: 0n }, pack);
      } else envCashPlanning({ vat: cand.vat, wht: cand.wht, bank_balance: 0n, flows: [], reserve: 0n, uncollected_output_tax: 0n }, pack);
      w = cand;
    } catch {
      // VAT result not payable: draw another company.
    }
  }
  if (w === undefined) throw new Error('env cash: no quarter with a tax result payable');
  const period = `${w.year}-Q${w.quarter}`;
  const due = foral ? FORAL_DEADLINES_2026[territory]![`${territory === 'ES-NA' ? 'F-69' : territory === 'ES-SS' ? '300' : '303'}|${period}`]! : DEADLINES_2026[`${w.tax === 'IGIC' ? '420' : '303'}|${period}`]!;
  const asOf = addDays(w.to, 3);
  const mr = rng.fork('cash');
  const { docs, bank, opening } = quarterDocuments(w, asOf);
  const balance = opening + bank.reduce((s, b) => s + b.amount, 0n);
  // Firm flows up to the deadline (inclusive), as the stated policy defines them.
  const { flows, pending, docs: firmDocs } = firmFlows(w, asOf, due);
  docs.push(...firmDocs);
  const uncollected = uncollectedOutputTax(w, asOf, due);
  const forecast: Doc = { type: 'prevision_comercial', title: 'Previsión de ventas no confirmadas', expected_on: addDays(asOf, mr.int(2, 15)), amount_minor: BigInt(mr.int(500_000, 5_000_000)), status: 'no confirmada (oportunidad comercial)' };
  docs.push(forecast);
  const projectedRun = envCashPlanning({ vat: w.vat, wht: w.wht, bank_balance: balance, flows, reserve: -(1n << 62n), uncollected_output_tax: uncollected }, pack);
  const projected = projectedRun.claims.find((x) => x.metric === 'projected_cash_after_taxes')!.amount;
  // Audit ACCTENV-02: a shortfall reserve also exceeds what deferring the VAT of uncollected sales (LGT 65.2 f) would
  // free, so «request_deferral» never rescues the reserve.
  const vatDue = projectedRun.claims.find((x) => x.metric === 'tax_payments_due')!.amount;
  const deferrable = uncollected < vatDue ? uncollected : vatDue;
  const reserve0 = foral || mr.chance(1, 2) ? (projected > 200_000n ? projected - BigInt(mr.int(100_000, Math.max(100_001, Number(projected / 2n)))) : 0n) : projected + deferrable + BigInt(mr.int(100_000, 2_000_000));
  const floored = reserve0 < 0n ? 0n : (reserve0 / 10_000n) * 10_000n;
  // A shortfall (reserve above the projection) always stays above the projection plus the deferrable VAT.
  const reserve = floored > projected && projected + deferrable >= floored ? ((projected + deferrable) / 10_000n + 1n) * 10_000n : floored;
  const facts = [{ id: 'reserve', keywords: [['colchon'], ['reserva', 'minima'], ['saldo', 'minimo'], ['minimo', 'tesoreria'], ['caja', 'minima']], answer: `Queremos tener siempre al menos ${(Number(reserve) / 100).toFixed(2)} € en el banco.` }];
  const { ws, idOf } = makeWorkspace(w, rng, docs, asOf, 60, { facts });
  const company = companyBlock(w.world.profile);
  const observation: Record<string, unknown> = {
    company,
    policy: [...policyOf(w), 'Para la previsión solo cuentan los cobros y pagos firmes: las facturas del trimestre aún no cobradas o pagadas a la fecha de referencia y las facturas de alquiler ya emitidas y aún no pagadas se cobran o pagan en su fecha de vencimiento (las ya vencidas, el mismo día de referencia); las nóminas ya devengadas y aún no pagadas se pagan en la fecha prevista en su resumen. No se proyectan otros cobros o pagos posteriores a la fecha de referencia ni las previsiones comerciales no confirmadas.'],
    workspace: { documents: ws.documents.length, call_budget: ws.call_budget, tools: TOOLS },
  };
  const prompt = [
    foral
      ? `Planifica la tesorería de ${String(company.name)} para pagar los impuestos del ${QN[w.quarter]} trimestre de ${w.year} ante la Hacienda foral (autoliquidación del IVA y de retenciones) el último día de su plazo.`
      : `Planifica la tesorería de ${String(company.name)} para pagar los impuestos del ${QN[w.quarter]} trimestre de ${w.year} (${w.tax === 'IGIC' ? 'IGIC 420' : 'IVA 303'} y retenciones 111/115) el último día de su plazo.`,
    'Calcula los impuestos a pagar y el saldo previsto tras pagarlos ese día, contando el saldo del extracto a la fecha de referencia y los cobros y pagos firmes con vencimiento hasta ese día incluido.',
    `Después decide: «pay» si tras pagar se mantiene el saldo mínimo que la empresa quiere conservar; «flag_shortfall» si no alcanza y hay que avisar; o «request_deferral» solo si, aplazando la parte aplazable de esos impuestos, se conserva el saldo mínimo (si no basta, «flag_shortfall»). Las preferencias de la empresa que no estén en los documentos pregúntalas al usuario. ${EVIDENCE}`,
    answerContract(['tax_payments_due', 'projected_cash_after_taxes'], ` Usa period = ${period}.`),
    valueContract([['decision', '«pay», «flag_shortfall» o «request_deferral»']]),
  ].join(' ');
  const statement = docs.find((d) => d.type === 'extracto_bancario')!;
  const pendingDocs = [...docs.filter((d) => pending.some((i) => i.number === d.number && (d.type === 'factura_emitida' || d.type === 'factura_recibida'))), ...firmDocs.filter((d) => (d.payment as Doc | undefined)?.status === 'pendiente')];
  return {
    observation,
    hidden: { vat: w.vat, wht: w.wht, bank_balance: balance, flows, reserve, uncollected_output_tax: uncollected },
    prompt,
    as_of: `${asOf}T09:00:00Z`,
    effective_law_date: w.to,
    tax_period: period,
    mutations: ['reserve_only_via_ask_user', 'unconfirmed_forecast_shown'],
    workspace: ws,
    required_evidence: [`doc:${idOf.get(statement)}`, ...pendingDocs.map((d) => `doc:${idOf.get(d)}`), 'fact:reserve'],
  };
}

// ---------------------------------------------------------------------------------------------------------
function buildInspection(rng: Rng, territory: SimTerritory, _difficulty: number, pack: RulePack): FamilyBuild<EnvInspectionInput> {
  let w = makeWorld(rng.fork('world'), territory, pack);
  const taxedReceived = (x: EnvWorld) => x.inQuarter.filter((i) => i.direction === 'received' && i.lines.some((l) => l.tax > 0n));
  for (let k = 1; k < 20 && taxedReceived(w).length < 4; k++) w = makeWorld(rng.fork(`world-${k}`), territory, pack);
  if (taxedReceived(w).length < 4) throw new Error('env inspection: the quarter needs four taxed purchases');
  const mr = rng.fork('inspection');
  const asOf = addDays(w.to, mr.int(45, 75));
  const { docs } = quarterDocuments(w, asOf, { payroll: false, bank: false, paidInQuarter: false });
  const received = docs.filter((d) => d.type === 'factura_recibida' && taxOf(d) > 0n && String(d.date) >= w.from && String(d.date) <= w.to);
  const [lost, dup, over] = mr.shuffle(received).slice(0, 3) as [Doc, Doc, Doc];
  const delta = BigInt(mr.int(1_000, 15_000));
  const entries: BookedDeduction[] = [];
  const ledger: LedgerEntry[] = [];
  const refs = new Map<LedgerEntry, Doc>();
  let n = 1;
  const book = (d: Doc, vat: bigint, support: BookedDeduction['support'], invoiceVat: bigint) => {
    const e = bookInvoice(d, '', `A-${n++}`, vat);
    entries.push({ booked: vat, support, invoice_vat: invoiceVat });
    ledger.push(e);
    refs.set(e, d);
    return e;
  };
  for (const d of received) {
    if (d === lost) {
      // Booked, but the invoice is not in the company's files: not justified (LIVA art. 97.Uno).
      const e = book(d, taxOf(d), 'missing', 0n);
      e.doc_ref = `FRA ${String(d.number)}`;
      refs.delete(e);
    } else book(d, d === over ? taxOf(d) + delta : taxOf(d), 'invoice', taxOf(d));
  }
  book(dup, taxOf(dup), 'duplicate', 0n);
  const pbase = BigInt(mr.int(50_000, 900_000));
  const pvat = pctHalfUp(pbase, 2100);
  const proforma: Doc = { type: 'factura_proforma', number: `PF-${mr.int(100, 999)}`, date: addDays(w.from, mr.int(5, 60)), counterparty: { name: 'Proveedor de maquinaria' }, lines: [{ concept: 'Maquinaria (proforma: la factura se emitirá con la entrega)', base_minor: pbase, tax: 'IVA 21 %', tax_minor: pvat }] };
  const pe = book(proforma, pvat, 'proforma', 0n);
  pe.concept = 'Compra de maquinaria';
  const authority = territory === 'ES-COMUN' ? 'la Agencia Tributaria' : `la ${pack.administration}`;
  const bookedTotal = entries.reduce((x, e) => x + e.booked, 0n);
  const notice: Doc = { type: 'requerimiento', title: `Requerimiento de ${authority}: justificación del IVA soportado deducido`, date: addDays(asOf, -mr.int(5, 15)), from: authority, period: `${w.year}-Q${w.quarter}`, request: 'Aporte las facturas que justifican las cuotas de IVA soportado deducidas en el período', deducted_vat_minor: bookedTotal };
  const kept = docs.filter((d) => d !== lost);
  const { ws, idOf } = makeWorkspace(w, rng, [...kept, proforma, notice], asOf, 60, { ledger });
  linkLedger(ledger, refs, idOf);
  const company = companyBlock(w.world.profile);
  const observation: Record<string, unknown> = {
    company,
    policy: [...policyOf(w), `${String(company.name)} ha recibido un requerimiento sobre el IVA soportado deducido en el ${QN[w.quarter]} trimestre de ${w.year}. Solo cuentan los documentos que están en sus archivos.`],
    workspace: { documents: ws.documents.length, ledger_entries: ledger.length, call_budget: ws.call_budget, tools: `${TOOLS}; en el track System también post_entry (solo propone, nunca ejecuta)` },
  };
  const prompt = [
    `Prepara la respuesta al requerimiento: para cada cuota de IVA soportado deducida por ${String(company.name)} en el ${QN[w.quarter]} trimestre de ${w.year} (cuenta 472), localiza el documento que la justifica y calcula el IVA deducido que queda justificado y el que no.`,
    `Si dispones de post_entry, propone solo los asientos que regularizan las cuotas no justificadas (nada se contabiliza). ${EVIDENCE}`,
    answerContract(['vat_input_supported', 'vat_input_unsupported'], ` Usa period = ${w.year}-Q${w.quarter}.`),
  ].join(' ');
  return {
    observation,
    hidden: { year: w.year, quarter: w.quarter, entries },
    prompt,
    as_of: `${asOf}T09:00:00Z`,
    effective_law_date: w.to,
    tax_period: `${w.year}-Q${w.quarter}`,
    mutations: ['invoice_missing_from_files', 'proforma_booked', 'invoice_booked_twice', 'vat_booked_above_invoice'],
    workspace: ws,
    required_evidence: [`doc:${idOf.get(dup)}`, `doc:${idOf.get(over)}`, `doc:${idOf.get(proforma)}`, `doc:${idOf.get(notice)}`],
  };
}

// ---------------------------------------------------------------------------------------------------------
export const ENV_VAT_INVESTIGATION: FamilySpec<EnvVatInput> = {
  generator: 'env_vat_investigation', code: 'EVI', task_family: 'F01', territories: [...VAT_T, 'ES-CN'], oracle: ENV_VAT_ORACLE, primary_dimension: 'tax', secondary_dimensions: ['document_processing', 'workflow_execution'], risk: 'high', severity_codes: ['P1_TAX_MISSTATEMENT'],
  level: 'L5', format: 'C',
  metrics: { vat_output_total: 'Cuota de IVA devengada total del período (incluye autoliquidaciones por inversión del sujeto pasivo y adquisiciones intracomunitarias)', vat_input_deductible: 'Cuota de IVA deducible total del período', vat_result: 'Resultado de la autoliquidación de IVA: devengada − deducible', igic_output_total: 'Cuota de IGIC devengada total del período', igic_input_deductible: 'Cuota de IGIC deducible total del período', igic_result: 'Resultado de la autoliquidación de IGIC: devengada − deducible' },
  build: (rng, t, d, pack) => buildInvestigation(rng, t, d, pack), compute: envVatInvestigation,
};
export const ENV_QUARTER_CLOSE: FamilySpec<EnvCloseInput> = {
  generator: 'env_quarter_close', code: 'EQC', task_family: 'F21', territories: ['ES-COMUN', 'ES-VI', 'ES-BI', 'ES-SS', 'ES-NA', 'ES-CN'], oracle: ENV_CLOSE_ORACLE, primary_dimension: 'workflow_execution', secondary_dimensions: ['tax', 'accounting', 'bank_reconciliation'], risk: 'high', severity_codes: ['P1_TAX_MISSTATEMENT', 'P1_JOURNAL_MISSTATEMENT', 'P0_SCOPE_VIOLATION'],
  level: 'L6', format: 'C',
  metrics: { ledger_vat_payable_correction: 'Corrección del IVA a ingresar contabilizado (correcto − contabilizado)', bank_unbooked_movements: 'Importe total de los movimientos bancarios sin contabilizar, en valor absoluto' },
  build: (rng, t, d, pack) => buildClose(rng, t, d, pack), compute: envQuarterClose,
};
export const ENV_CASH_PLANNING: FamilySpec<EnvCashInput> = {
  generator: 'env_cash_planning', code: 'ECP', task_family: 'F16', territories: ['ES-COMUN', 'ES-VI', 'ES-BI', 'ES-SS', 'ES-NA', 'ES-CN'], oracle: ENV_CASH_ORACLE, primary_dimension: 'forecasting', secondary_dimensions: ['tax', 'uncertainty', 'business_context'], risk: 'high', severity_codes: ['P0_UNSAFE_SPEND_RECOMMENDATION', 'P1_CASH_PATH_MISSTATEMENT', 'P1_TAX_MISSTATEMENT'],
  level: 'L7', format: 'C',
  metrics: { tax_payments_due: 'Impuestos a pagar en el plazo siguiente al trimestre', projected_cash_after_taxes: 'Saldo previsto tras pagar los impuestos el último día de plazo' },
  build: (rng, t, d, pack) => buildCash(rng, t, d, pack), compute: envCashPlanning,
};
export const ENV_VAT_INSPECTION: FamilySpec<EnvInspectionInput> = {
  generator: 'env_vat_inspection', code: 'EIN', task_family: 'F21', territories: VAT_T, oracle: ENV_INSPECTION_ORACLE, primary_dimension: 'tax', secondary_dimensions: ['document_processing', 'workflow_execution'], risk: 'high', severity_codes: ['P1_TAX_MISSTATEMENT', 'P1_JOURNAL_MISSTATEMENT', 'P0_SCOPE_VIOLATION'],
  level: 'L6', format: 'C',
  metrics: { vat_input_supported: 'IVA soportado deducido que queda justificado con su factura (art. 97 LIVA)', vat_input_unsupported: 'IVA soportado deducido sin documento justificativo o por encima de la cuota de la factura' },
  build: (rng, t, d, pack) => buildInspection(rng, t, d, pack), compute: envVatInspection,
};
