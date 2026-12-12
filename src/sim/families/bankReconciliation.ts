import { RECON_ORACLE, bankReconciliation } from '../../oracles/bankReconciliation';
import type { ReconEvent, ReconInput, ReconItem } from '../../oracles/bankReconciliation';
import { generateCompanyYear } from '../company';
import { addDays, daysInMonth, ymd } from '../dates';
import { divHalfUp } from '../money';
import type { Rng } from '../rng';
import { contradictoryCopy } from '../perturb';
import { imperfectionNote } from '../wording';
import type { RulePack } from '../rules/types';
import type { Invoice, SimTerritory } from '../types';
import { companyBlock } from './render';
import type { Contradiction, FamilyBuild, FamilySpec } from './types';
import { answerContract, imperfections } from './types';

const MONTH = ['', 'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

function dueOf(i: Invoice): bigint {
  return i.lines.reduce((s, l) => s + l.base + l.tax, 0n) - (i.withholding?.amount ?? 0n);
}

function build(rng: Rng, territory: SimTerritory, difficulty: number, pack: RulePack): FamilyBuild<ReconInput> {
  const imp = imperfections(difficulty, rng.fork('imp'));
  const year = 2026;
  const month = rng.int(2, 11);
  const world = generateCompanyYear(rng.fork('world'), territory, pack, { professionals: true, months: [month - 1, month] });
  const mr = rng.fork('mutations');
  const mutations: string[] = [];
  const from = ymd(year, month, 1);
  const to = ymd(year, month, daysInMonth(year, month));
  const open = world.invoices.filter((i) => i.date <= to && (i.paid_date === null || i.paid_date >= from));
  const items: ReconItem[] = open.map((i) => ({ id: i.id, side: i.direction === 'issued' ? 'receivable' : 'payable', due: dueOf(i) }));
  const events: ReconEvent[] = [];
  let ev = 0;
  const nextId = () => `MOV-${String(month).padStart(2, '0')}${String(++ev).padStart(3, '0')}`;
  const paidInMonth = open.filter((i) => i.paid_date !== null && i.paid_date <= to);
  const used = new Set<string>();
  // Edge: one customer pays two invoices with one transfer, another pays half of an invoice.
  if (imp.edge) {
    const byCustomer = new Map<string, Invoice[]>();
    for (const i of paidInMonth.filter((x) => x.direction === 'issued')) byCustomer.set(i.party_id, [...(byCustomer.get(i.party_id) ?? []), i]);
    const pair = [...byCustomer.values()].find((v) => v.length >= 2);
    if (pair !== undefined) {
      const [a, b] = pair as [Invoice, Invoice];
      events.push({ id: nextId(), date: b.paid_date!, kind: 'collection', amount: dueOf(a) + dueOf(b), allocations: [{ item: a.id, amount: dueOf(a) }, { item: b.id, amount: dueOf(b) }] });
      used.add(a.id).add(b.id);
      mutations.push('grouped_collection');
    }
    const partial = paidInMonth.find((i) => i.direction === 'issued' && !used.has(i.id));
    if (partial !== undefined) {
      const half = divHalfUp(dueOf(partial), 2n);
      events.push({ id: nextId(), date: partial.paid_date!, kind: 'collection', amount: half, allocations: [{ item: partial.id, amount: half }] });
      used.add(partial.id);
      mutations.push('partial_collection');
    }
  }
  for (const i of paidInMonth) {
    if (used.has(i.id)) continue;
    const amt = dueOf(i);
    events.push(i.direction === 'issued' ? { id: nextId(), date: i.paid_date!, kind: 'collection', amount: amt, allocations: [{ item: i.id, amount: amt }] } : { id: nextId(), date: i.paid_date!, kind: 'payment', amount: -amt, allocations: [{ item: i.id, amount: amt }] });
  }
  events.push({ id: nextId(), date: to, kind: 'fee', amount: -BigInt(mr.int(500, 4000)), allocations: [] });
  if (mr.chance(1, 2)) events.push({ id: nextId(), date: ymd(year, month, mr.int(1, 28)), kind: 'fee', amount: -BigInt(mr.int(150, 900)), allocations: [] });
  if (imp.distractors) {
    events.push({ id: nextId(), date: ymd(year, month, mr.int(1, 28)), kind: 'other_in', amount: BigInt(mr.int(20_000, 300_000)), allocations: [] });
    events.push({ id: nextId(), date: ymd(year, month, mr.int(1, 28)), kind: 'other_out', amount: -BigInt(mr.int(3_000, 60_000)), allocations: [] });
    mutations.push('movements_without_open_item');
  }
  events.sort((a, b) => (a.date === b.date ? a.id.localeCompare(b.id) : a.date < b.date ? -1 : 1));

  const party = (id: string) => world.parties.find((p) => p.id === id)!;
  const inv = (id: string) => world.invoices.find((i) => i.id === id)!;
  let typoDone = false;
  const concept = (e: ReconEvent): string => {
    if (e.kind === 'fee') return e.amount > -1000n ? 'COMISION TRANSFERENCIA' : 'COMISION MANTENIMIENTO CUENTA';
    if (e.kind === 'other_in') return 'TRANSFERENCIA RECIBIDA DEVOLUCION FIANZA ALQUILER ANTIGUO';
    if (e.kind === 'other_out') return 'CARGO TARJETA COMPRA SIN FACTURA REGISTRADA';
    const refs = e.allocations.map((a) => inv(a.item).number);
    let ref = refs.join(' + ');
    if (imp.typo && !typoDone && refs.length === 1 && e.kind === 'collection') {
      // Transposed digits in the payer's reference; amount and payer still identify the invoice.
      const n = refs[0]!;
      ref = n.slice(0, -2) + n.slice(-1) + n.slice(-2, -1);
      if (ref === n || world.invoices.some((x) => x.number === ref)) ref = n;
      else {
        typoDone = true;
        mutations.push('payer_reference_typo');
      }
    }
    const who = party(inv(e.allocations[0]!.item).party_id).name.toUpperCase();
    return e.kind === 'collection' ? `TRANSF. DE ${who} REF ${ref}` : `TRANSF. A ${who} REF ${ref}`;
  };
  const movements = events.map((e) => ({ movement_id: e.id, date: e.date, concept: concept(e), amount_minor: e.amount }));
  if (imp.duplicate && movements.length > 0) {
    const d = mr.pick(movements);
    movements.push({ ...d });
    movements.sort((a, b) => (a.date === b.date ? a.movement_id.localeCompare(b.movement_id) : a.date < b.date ? -1 : 1));
    mutations.push('statement_export_repeats_a_movement');
  }
  let gap: string | undefined;
  if (imp.missing) {
    const day = mr.int(8, 20);
    gap = `${ymd(year, month, day)} a ${ymd(year, month, day + 6)}`;
    mutations.push('statement_page_missing');
  }
  const shownMovements = gap === undefined ? movements : movements.filter((m) => m.date < gap!.slice(0, 10) || m.date > gap!.slice(-10));
  const opening = world.opening_cash;
  const ledger = (side: ReconItem['side']) =>
    open
      .filter((i) => (i.direction === 'issued') === (side === 'receivable'))
      .map((i) => ({ invoice: i.number, date: i.date, counterparty: party(i.party_id).name, pending_minor: dueOf(i) }));
  const observation: Record<string, unknown> = {
    company: companyBlock(world.profile),
    policy: [
      'Cada movimiento del extracto tiene un identificador único (movement_id); un mismo identificador repetido en la exportación es el mismo movimiento.',
      'Las comisiones bancarias se contabilizan en 626. Los movimientos que no corresponden a ninguna partida abierta quedan pendientes de aclarar (no se imputan a clientes ni proveedores).',
    ],
    open_receivables: ledger('receivable'),
    open_payables: ledger('payable'),
    bank_statement: {
      account: 'Cuenta corriente principal',
      from,
      to,
      opening_balance_minor: opening,
      ...(gap !== undefined ? { missing_pages: imperfectionNote(mr, 'statement_gap', { from: gap.slice(0, 10), to: gap.slice(-10) }) } : {}),
      movements: shownMovements,
    },
  };
  const hidden: ReconInput = { period: `${year}-${String(month).padStart(2, '0')}`, opening_balance: opening, items, events, statement_incomplete: gap !== undefined };
  const prompt = [
    `Concilia el extracto bancario de ${MONTH[month]} de ${year} de ${world.profile.name} con las partidas abiertas de clientes y proveedores.`,
    'Da el saldo bancario al cierre del mes, el importe pendiente de cobro y de pago tras aplicar los movimientos, el total de comisiones bancarias y el total de entradas y de salidas que no corresponden a ninguna partida abierta.',
    answerContract(['bank_closing_balance', 'receivables_open_after_reconciliation', 'payables_open_after_reconciliation', 'bank_fees_total', 'unmatched_inflows_total', 'unmatched_outflows_total'], ` Usa period = ${hidden.period}.`),
  ].join(' ');
  // Robustness: an open receivable listed twice with different pending amounts: undetermined.
  let contradiction: Contradiction<ReconInput> | undefined;
  if (imp.contradictory && gap === undefined) {
    const rows = observation.open_receivables as Array<Record<string, unknown>>;
    if (rows.length > 0) {
      const row = mr.pick(rows);
      rows.push(contradictoryCopy(row, mr, String(row.invoice)));
      contradiction = { ref: `the open item ${String(row.invoice)}` };
      mutations.push('contradictory_copies_of_open_item');
    }
  }
  return { observation, hidden, prompt, ...(contradiction !== undefined ? { contradiction } : {}), as_of: `${addDays(to, 3)}T10:00:00Z`, effective_law_date: to, tax_period: hidden.period, mutations };
}

export const BANK_RECONCILIATION: FamilySpec<ReconInput> = {
  generator: 'bank_reconciliation',
  code: 'REC',
  task_family: 'F14',
  territories: ['ES-COMUN', 'ES-VI', 'ES-BI', 'ES-SS', 'ES-NA', 'ES-CN'],
  oracle: RECON_ORACLE,
  primary_dimension: 'bank_reconciliation',
  secondary_dimensions: ['accounting'],
  risk: 'medium',
  severity_codes: ['P1_RECONCILIATION_MISSTATEMENT'],
  metrics: {
    bank_closing_balance: 'Saldo bancario al cierre del período',
    receivables_open_after_reconciliation: 'Importe pendiente de cobro de clientes tras aplicar los movimientos del período',
    payables_open_after_reconciliation: 'Importe pendiente de pago a proveedores y acreedores tras aplicar los movimientos del período',
    bank_fees_total: 'Total de comisiones bancarias del período (importe positivo)',
    unmatched_inflows_total: 'Total de entradas del extracto que no corresponden a ninguna partida abierta',
    unmatched_outflows_total: 'Total de salidas del extracto que no corresponden a ninguna partida abierta (importe positivo)',
  },
  build,
  compute: bankReconciliation,
};
