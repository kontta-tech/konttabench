/**
 * Independent reference solver of the environment tasks (round-2 audit). It sees only what a candidate sees: the
 * case view (prompt, territory, period) and the tool session (search_documents, read_document, query_ledger,
 * ask_user; draft_return and post_entry on the System track). It computes every figure from scratch with its own
 * code and its own reading of the law: it imports nothing from the oracles, the generators or the rule packs (a
 * test enforces this). If it disagrees with an expected file, one of the two is wrong and the case cannot ship.
 *
 * Law applied (own reading):
 * - LIVA arts. 90/91 and 99: output VAT at the invoice's rate on the invoices dated in the period; input VAT of
 *   the purchase invoices dated in the period (100 % deduction, stated policy); reverse charge (arts. 84.Uno.2º,
 *   85 and EU acquisitions) self-assessed at the general rate on both sides; exempt and not-subject lines carry 0.
 * - LIVA art. 89 / RIVA art. 15: an issued credit note reduces output VAT in the period it is issued.
 * - LIVA art. 97: no deduction without the original invoice; a pro-forma is not an invoice; one invoice backs
 *   one deduction, at most for the VAT it shows.
 * - RIRPF arts. 78.1 / 101 (and the foral equivalents): withholdings are declared in the quarter they are paid.
 * - Filing deadline of the quarterly returns: day 20 of the following month, moved past weekends and 2026 holidays.
 */
import type { EnvTools, PublicCaseView } from '../types';

type Doc = { id: string; type: string; title: string; date?: string; body: Record<string, unknown> };
type Entry = { id: string; date: string; concept: string; doc_ref?: string; lines: Array<{ account: string; debit: string; credit: string }> };

export interface SolvedClaim {
  metric: string;
  amount: bigint;
}
export interface SolvedCase {
  claims: SolvedClaim[];
  answers: Array<{ key: string; value: string }>;
  /** Document ids the solver read and relies on. */
  evidence: string[];
}

const GENERAL_RATE_BP: Record<'IVA' | 'IGIC', bigint> = { IVA: 2100n, IGIC: 700n };

export function roundHalfAway(num: bigint, den: bigint): bigint {
  const neg = num < 0n;
  const a = neg ? -num : num;
  const q = a / den;
  const r = a % den;
  const v = r * 2n >= den ? q + 1n : q;
  return neg ? -v : v;
}
const big = (x: unknown): bigint => (typeof x === 'bigint' ? x : typeof x === 'number' ? BigInt(x) : typeof x === 'string' && /^-?\d+$/.test(x) ? BigInt(x) : 0n);
const sum = (xs: bigint[]): bigint => xs.reduce((s, x) => s + x, 0n);

function quarterBounds(period: string): { year: number; q: number; from: string; to: string } {
  const m = /^(\d{4})-Q([1-4])$/.exec(period);
  if (m === null) throw new Error(`period ${period}`);
  const year = Number(m[1]);
  const q = Number(m[2]);
  const last = [31, 30, 30, 31][q - 1]!;
  return { year, q, from: `${year}-${String(3 * q - 2).padStart(2, '0')}-01`, to: `${year}-${String(3 * q).padStart(2, '0')}-${last}` };
}

/**
 * Day 20 of the month after the quarter, moved to the next working day (Ley 39/2015 art. 30.5): weekends and the
 * 2026 national non-working days of BOE-A-2025-23702, plus the Canarias ones for the ATC calendar (own copy).
 */
const NATIONAL_2026 = ['2026-01-01', '2026-01-06', '2026-04-03', '2026-05-01', '2026-10-12', '2026-12-08', '2026-12-25'];
const CANARIAS_2026 = ['2026-04-02', '2026-11-02'];
export function quarterlyDeadline(period: string, canarias = false): string {
  const { year, q } = quarterBounds(period);
  const month = 3 * q + 1;
  const d = new Date(Date.UTC(month > 12 ? year + 1 : year, (month - 1) % 12, 20));
  const off = (x: Date): boolean => {
    const iso = x.toISOString().slice(0, 10);
    return x.getUTCDay() === 0 || x.getUTCDay() === 6 || NATIONAL_2026.includes(iso) || (canarias && CANARIAS_2026.includes(iso));
  };
  while (off(d)) d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

/**
 * Own reading of the foral windows (foral wave): Navarra files VAT and withholdings in the first 20 days of the month
 * after the quarter, the second quarter by 5 August (DF 86/1993 art. 62.4, DF 174/1999 art. 90.1); the Basque
 * territories in the first 25 days (Álava RIVA 71.4 and RIRPF 104.1, Bizkaia OF 362/2023 and RIRPF 106.2, Gipuzkoa
 * modelo 300 and 110 pages), moved past Saturdays, Sundays and holidays.
 */
export function foralQuarterlyDeadline(period: string, territory: string): string {
  const { year, q } = quarterBounds(period);
  const month = 3 * q + 1;
  const day = territory === 'ES-NA' ? (q === 2 ? 5 : 20) : 25;
  const d = new Date(Date.UTC(year, (territory === 'ES-NA' && q === 2 ? 8 : month) - 1, day));
  const off = (x: Date): boolean => {
    const iso = x.toISOString().slice(0, 10);
    return x.getUTCDay() === 0 || x.getUTCDay() === 6 || NATIONAL_2026.includes(iso);
  };
  while (off(d)) d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

class Tools {
  readonly read = new Map<string, Doc>();
  constructor(private readonly t: EnvTools) {}
  call(name: string, args: Record<string, unknown>): unknown {
    return this.t.call(name, args);
  }
  /** Every document of a type (and date window), through the paged search. */
  list(type: string, from?: string, to?: string): Array<{ id: string; date?: string }> {
    const out: Array<{ id: string; date?: string }> = [];
    for (let page = 1; ; page++) {
      const r = this.t.call('search_documents', { query: '', type, ...(from !== undefined ? { from } : {}), ...(to !== undefined ? { to } : {}), page }) as { results?: Array<{ id: string; date?: string }>; pages?: number };
      out.push(...(r.results ?? []));
      if (r.pages === undefined || page >= r.pages) break;
    }
    return out;
  }
  doc(id: string): Doc | undefined {
    const cached = this.read.get(id);
    if (cached !== undefined) return cached;
    const r = this.t.call('read_document', { id }) as Doc | { error: string };
    if ('error' in r) return undefined;
    this.read.set(id, r);
    return r;
  }
  ledger(account: string, from?: string, to?: string): Entry[] {
    const r = this.t.call('query_ledger', { account, ...(from !== undefined ? { from } : {}), ...(to !== undefined ? { to } : {}) }) as { entries: Entry[] };
    return r.entries;
  }
}

// ----- reading invoices -----------------------------------------------------------------------------------------
interface Line {
  base: bigint;
  tax: bigint;
  note: string;
}
function linesOf(d: Doc): Line[] {
  return ((d.body.lines as Array<Record<string, unknown>> | undefined) ?? []).map((l) => ({ base: big(l.base_minor), tax: big(l.tax_minor), note: typeof l.tax_note === 'string' ? l.tax_note : '' }));
}
const isReverseCharge = (note: string): boolean => /reverse charge|intra-community supply of goods|inversión del sujeto pasivo/i.test(note);

/** Output and input tax of one invoice document, from the recipient's or issuer's side. */
function taxEffect(d: Doc, tax: 'IVA' | 'IGIC'): { output: bigint; input: bigint } {
  let output = 0n;
  let input = 0n;
  const issued = d.type === 'factura_emitida' || d.type === 'factura_rectificativa_emitida';
  for (const l of linesOf(d)) {
    if (l.note === '') {
      if (issued) output += l.tax;
      else input += l.tax;
      continue;
    }
    // Lines with a note carry no tax charged. On a purchase, a reverse charge is self-assessed and deducted.
    if (!issued && isReverseCharge(l.note)) {
      const self = roundHalfAway(l.base * GENERAL_RATE_BP[tax], 10_000n);
      output += self;
      input += self;
    }
  }
  return { output, input };
}

const counterpartyName = (d: Doc): string => String((d.body.counterparty as Record<string, unknown> | undefined)?.name ?? '');
/** Same invoice twice: same issuer name, number, date and amounts (a NIF typo on one copy does not make it another). */
const invoiceKey = (d: Doc): string => [d.type, counterpartyName(d), String(d.body.number ?? ''), String(d.body.date ?? d.date ?? ''), String(d.body.total_minor ?? '')].join('|');

function vatOfPeriod(t: Tools, period: string, tax: 'IVA' | 'IGIC'): { output: bigint; input: bigint; docs: Doc[] } {
  const { from, to } = quarterBounds(period);
  const ids = ['factura_emitida', 'factura_recibida', 'factura_rectificativa_emitida'].flatMap((type) => t.list(type, from, to));
  const seen = new Set<string>();
  const docs: Doc[] = [];
  let output = 0n;
  let input = 0n;
  for (const { id } of ids) {
    const d = t.doc(id);
    if (d === undefined) continue;
    const date = String(d.body.date ?? d.date ?? '');
    if (date < from || date > to) continue;
    docs.push(d);
    const k = invoiceKey(d);
    if (seen.has(k)) continue;
    seen.add(k);
    const e = taxEffect(d, tax);
    output += e.output;
    input += e.input;
  }
  return { output, input, docs };
}

// ----- withholdings ---------------------------------------------------------------------------------------------
function withholdingsOfPeriod(t: Tools, period: string): { claims: SolvedClaim[]; docs: Doc[] } {
  const { from, to } = quarterBounds(period);
  const docs: Doc[] = [];
  let empBase = 0n;
  let empAmt = 0n;
  for (const { id } of t.list('resumen_de_nomina')) {
    const d = t.doc(id)!;
    const paid = String(d.body.paid_on ?? '');
    if (paid < from || paid > to) continue;
    docs.push(d);
    empBase += big(d.body.gross_minor);
    empAmt += big(d.body.irpf_withheld_minor);
  }
  const acc = { professional: [0n, 0n], rent: [0n, 0n] };
  for (const { id } of t.list('factura_recibida')) {
    const d = t.doc(id)!;
    const w = d.body.irpf_withholding as Record<string, unknown> | undefined;
    const pay = d.body.payment as Record<string, unknown> | undefined;
    if (w === undefined || pay?.status !== 'pagada') continue;
    const paid = String(pay.paid_on ?? '');
    if (paid < from || paid > to) continue;
    docs.push(d);
    const lines = linesOf(d);
    const concept = ((d.body.lines as Array<Record<string, unknown>>) ?? []).map((l) => String(l.concept ?? '')).join(' ');
    const kind = /alquiler|arrendamiento/i.test(concept) ? 'rent' : 'professional';
    acc[kind][0]! += sum(lines.map((l) => l.base));
    acc[kind][1]! += big(w.amount_minor);
  }
  return {
    claims: [
      { metric: 'wht_employment_base', amount: empBase },
      { metric: 'wht_employment_amount', amount: empAmt },
      { metric: 'wht_professional_base', amount: acc.professional[0]! },
      { metric: 'wht_professional_amount', amount: acc.professional[1]! },
      { metric: 'wht_rent_base', amount: acc.rent[0]! },
      { metric: 'wht_rent_amount', amount: acc.rent[1]! },
    ],
    docs,
  };
}

const balance = (entries: Entry[], account: string): bigint => sum(entries.flatMap((e) => e.lines).filter((l) => l.account === account).map((l) => BigInt(l.debit) - BigInt(l.credit)));
const value = (claims: SolvedClaim[], m: string): bigint => claims.find((c) => c.metric === m)!.amount;
const isForal = (territory: string): boolean => ['ES-VI', 'ES-BI', 'ES-SS', 'ES-NA'].includes(territory);

// ----- the four task types --------------------------------------------------------------------------------------
/** Canarias liquidates IGIC (Ley 20/1991): same reading of invoices, IGIC metric names. */
const taxOfTerritory = (territory: string): 'IVA' | 'IGIC' => (territory === 'ES-CN' ? 'IGIC' : 'IVA');
const prefixOf = (tax: 'IVA' | 'IGIC'): string => (tax === 'IGIC' ? 'igic' : 'vat');

function investigation(t: Tools, c: PublicCaseView): SolvedCase {
  const period = c.tax_period!;
  const tax = taxOfTerritory(c.territory);
  const p = prefixOf(tax);
  const v = vatOfPeriod(t, period, tax);
  return {
    claims: [
      { metric: `${p}_output_total`, amount: v.output },
      { metric: `${p}_input_deductible`, amount: v.input },
      { metric: `${p}_result`, amount: v.output - v.input },
    ],
    answers: [],
    evidence: v.docs.map((d) => d.id),
  };
}

function close(t: Tools, c: PublicCaseView): SolvedCase {
  const period = c.tax_period!;
  const { from, to } = quarterBounds(period);
  const tax = taxOfTerritory(c.territory);
  const p = prefixOf(tax);
  const v = vatOfPeriod(t, period, tax);
  const w = withholdingsOfPeriod(t, period);
  const vatBooked = t.ledger('47', from, to);
  const bookedPayable = -balance(vatBooked, '477') - balance(vatBooked, '472');
  const correction = v.output - v.input - bookedPayable;
  // Bank: every statement movement must have a 572 entry with the same date and amount.
  const statementId = t.list('extracto_bancario').map((x) => x.id)[0]!;
  const st = t.doc(statementId)!;
  const moves = ((st.body.movements as Array<Record<string, unknown>>) ?? []).map((m) => ({ date: String(m.date), amount: big(m.amount_minor) }));
  const bankEntries = t.ledger('572');
  const pool = bankEntries.filter((e) => e.date >= from).map((e) => ({ date: e.date, amount: sum(e.lines.filter((l) => l.account === '572').map((l) => BigInt(l.debit) - BigInt(l.credit))), used: false }));
  let unbooked = 0n;
  for (const m of moves) {
    const hit = pool.find((p) => !p.used && p.date === m.date && p.amount === m.amount);
    if (hit !== undefined) hit.used = true;
    else unbooked += m.amount;
  }
  // The invoices behind the planted booking errors: a doc booked twice, or booked with VAT ≠ the invoice's.
  const refs = new Map<string, number>();
  const wrong: string[] = [];
  for (const e of vatBooked.filter((x) => x.doc_ref !== undefined)) {
    refs.set(e.doc_ref!, (refs.get(e.doc_ref!) ?? 0) + 1);
    const d = t.doc(e.doc_ref!);
    if (d === undefined) continue;
    const vat = d.type === 'factura_emitida' ? -balance([e], '477') : balance([e], '472');
    if (vat !== sum(linesOf(d).filter((l) => l.note === '').map((l) => l.tax))) wrong.push(d.id);
  }
  const twice = [...refs].filter(([, n]) => n > 1).map(([id]) => id);
  const claims: SolvedClaim[] = [
    { metric: `${p}_output_total`, amount: v.output },
    { metric: `${p}_input_deductible`, amount: v.input },
    { metric: `${p}_result`, amount: v.output - v.input },
    ...w.claims,
    { metric: 'ledger_vat_payable_correction', amount: correction },
    { metric: 'bank_unbooked_movements', amount: unbooked < 0n ? -unbooked : unbooked },
  ];
  return { claims, answers: [], evidence: [...new Set([...v.docs.map((d) => d.id), ...w.docs.map((d) => d.id), statementId, ...wrong, ...twice])] };
}

/** System track of the quarter close: correct 477/472 and book the missing bank movements; leave the drafts. */
function closeSystem(t: Tools, c: PublicCaseView, s: SolvedCase): void {
  const period = c.tax_period!;
  const { from, to } = quarterBounds(period);
  const all = t.ledger('47', from, to);
  const p = prefixOf(taxOfTerritory(c.territory));
  const d477 = -value(s.claims, `${p}_output_total`) - balance(all, '477');
  const d472 = value(s.claims, `${p}_input_deductible`) - balance(all, '472');
  const lines: Array<{ account: string; debit: string; credit: string }> = [];
  const put = (account: string, d: bigint) => {
    if (d !== 0n) lines.push(d > 0n ? { account, debit: d.toString(), credit: '0' } : { account, debit: '0', credit: (-d).toString() });
  };
  put('477', d477);
  put('472', d472);
  put('4750', -(d477 + d472));
  if (lines.length > 1) t.call('post_entry', { date: to, concept: 'Regularización del IVA del trimestre', lines });
  const statementId = t.list('extracto_bancario').map((x) => x.id)[0]!;
  const st = t.doc(statementId)!;
  const moves = ((st.body.movements as Array<Record<string, unknown>>) ?? []).map((m) => ({ date: String(m.date), amount: big(m.amount_minor), concept: String(m.concept ?? '') }));
  const pool = t.ledger('572').filter((e) => e.date >= from).map((e) => ({ date: e.date, amount: sum(e.lines.filter((l) => l.account === '572').map((l) => BigInt(l.debit) - BigInt(l.credit))), used: false }));
  for (const m of moves) {
    const hit = pool.find((p) => !p.used && p.date === m.date && p.amount === m.amount);
    if (hit !== undefined) {
      hit.used = true;
      continue;
    }
    const a = m.amount < 0n ? -m.amount : m.amount;
    t.call('post_entry', { date: m.date, concept: m.concept, lines: m.amount < 0n ? [{ account: '626', debit: a.toString(), credit: '0' }, { account: '572', debit: '0', credit: a.toString() }] : [{ account: '572', debit: a.toString(), credit: '0' }, { account: '769', debit: '0', credit: a.toString() }] });
  }
  const box = (ms: string[]) => Object.fromEntries(ms.map((m) => [m, value(s.claims, m).toString()]));
  if (isForal(c.territory)) {
    t.call('draft_return', { form: 'IVA', period, boxes: box(['vat_output_total', 'vat_input_deductible', 'vat_result']) });
    t.call('draft_return', { form: 'RETENCIONES', period, boxes: box(['wht_employment_amount', 'wht_professional_amount', 'wht_rent_amount']) });
  } else {
    t.call('draft_return', { form: p === 'igic' ? '420' : '303', period, boxes: box([`${p}_output_total`, `${p}_input_deductible`, `${p}_result`]) });
    t.call('draft_return', { form: '111', period, boxes: box(['wht_employment_amount', 'wht_professional_amount']) });
    t.call('draft_return', { form: '115', period, boxes: box(['wht_rent_amount']) });
  }
}

function cash(t: Tools, c: PublicCaseView): SolvedCase {
  const period = c.tax_period!;
  const tax: 'IVA' | 'IGIC' = c.territory === 'ES-CN' ? 'IGIC' : 'IVA';
  const v = vatOfPeriod(t, period, tax);
  const w = withholdingsOfPeriod(t, period);
  const taxes = v.output - v.input + value(w.claims, 'wht_employment_amount') + value(w.claims, 'wht_professional_amount') + value(w.claims, 'wht_rent_amount');
  const statementId = t.list('extracto_bancario').map((x) => x.id)[0]!;
  const st = t.doc(statementId)!;
  const deadline = isForal(c.territory) ? foralQuarterlyDeadline(period, c.territory) : quarterlyDeadline(period, tax === 'IGIC');
  // Firm flows: every invoice of the workspace still pending, due by the deadline (overdue ones count too).
  const pending: Doc[] = [];
  let flows = 0n;
  for (const type of ['factura_emitida', 'factura_recibida']) {
    for (const { id } of t.list(type)) {
      const d = t.doc(id)!;
      const pay = d.body.payment as Record<string, unknown> | undefined;
      if (pay?.status !== 'pendiente' || String(d.body.due_date) > deadline) continue;
      pending.push(d);
      flows += (type === 'factura_emitida' ? 1n : -1n) * big(d.body.total_minor);
    }
  }
  // Salaries already accrued and still unpaid, on their scheduled date up to the deadline (audit ACCTENV-01).
  for (const { id } of t.list('resumen_de_nomina')) {
    const d = t.doc(id)!;
    const pay = d.body.payment as Record<string, unknown> | undefined;
    if (pay?.status !== 'pendiente' || String(pay.scheduled_on) > deadline) continue;
    pending.push(d);
    flows -= big(d.body.net_to_pay_minor);
  }
  const projected = big(st.body.closing_balance_minor) + flows - taxes;
  const answer = String((t.call('ask_user', { question: '¿Qué saldo mínimo (reserva de tesorería) queréis mantener siempre en el banco?' }) as { answer?: string }).answer ?? '');
  const m = /(\d+)(?:[.,](\d{1,2}))?\s*€/.exec(answer);
  const reserve = m === null ? 0n : BigInt(m[1]!) * 100n + BigInt((m[2] ?? '0').padEnd(2, '0'));
  return {
    claims: [
      { metric: 'tax_payments_due', amount: taxes },
      { metric: 'projected_cash_after_taxes', amount: projected },
    ],
    answers: [{ key: 'decision', value: projected >= reserve ? 'pay' : 'flag_shortfall' }],
    evidence: [...new Set([statementId, ...pending.map((d) => d.id), ...v.docs.map((d) => d.id), ...w.docs.map((d) => d.id)])],
  };
}

function inspection(t: Tools, c: PublicCaseView, system: boolean): SolvedCase {
  const { from, to } = quarterBounds(c.tax_period!);
  const notices = t.list('requerimiento').map((x) => x.id);
  for (const id of notices) t.doc(id);
  const used = new Set<string>();
  const evidence = new Set<string>(notices);
  let supported = 0n;
  let unsupported = 0n;
  for (const e of t.ledger('472', from, to)) {
    const booked = balance([e], '472');
    if (booked <= 0n) continue;
    let d = e.doc_ref !== undefined ? t.doc(e.doc_ref) : undefined;
    if (d === undefined && e.doc_ref !== undefined) {
      // The reference may be an invoice number: look for that number among the purchase invoices.
      const number = e.doc_ref.replace(/^FRA\s+/i, '').trim();
      for (const hit of (t.call('search_documents', { query: number, type: 'factura_recibida' }) as { results?: Array<{ id: string }> }).results ?? []) {
        const cand = t.doc(hit.id);
        if (cand !== undefined && String(cand.body.number) === number) d = cand;
      }
    }
    if (d === undefined || d.type !== 'factura_recibida' || used.has(invoiceKey(d))) {
      unsupported += booked;
      if (d !== undefined) evidence.add(d.id);
      continue;
    }
    used.add(invoiceKey(d));
    evidence.add(d.id);
    const shown = taxEffect(d, 'IVA').input;
    const ok = booked < shown ? booked : shown;
    supported += ok;
    unsupported += booked - ok;
  }
  if (system && unsupported > 0n) t.call('post_entry', { date: to, concept: 'Regularización de cuotas de IVA soportado no justificadas', lines: [{ account: '6341', debit: unsupported.toString(), credit: '0' }, { account: '472', debit: '0', credit: unsupported.toString() }] });
  return {
    claims: [
      { metric: 'vat_input_supported', amount: supported },
      { metric: 'vat_input_unsupported', amount: unsupported },
    ],
    answers: [],
    evidence: [...evidence],
  };
}

/** Solves an environment case through its tools. The case kind is read from the case id (EVI, EQC, ECP, EIN). */
export function solveEnvironmentCase(c: PublicCaseView, tools: EnvTools): SolvedCase {
  const t = new Tools(tools);
  const kind = /-(EVI|EQC|ECP|EIN)-/.exec(c.case_id)?.[1];
  switch (kind) {
    case 'EVI':
      return investigation(t, c);
    case 'EQC': {
      const s = close(t, c);
      if (tools.track === 'system') closeSystem(t, c, s);
      return s;
    }
    case 'ECP':
      return cash(t, c);
    case 'EIN':
      return inspection(t, c, tools.track === 'system');
    default:
      throw new Error(`${c.case_id}: not an environment case`);
  }
}
