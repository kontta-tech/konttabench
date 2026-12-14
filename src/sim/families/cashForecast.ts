import { CASH_FORECAST_ORACLE, cashForecast } from '../../oracles/cashForecast';
import type { CashForecastInput, ForecastFlowIn } from '../../oracles/cashForecast';
import { makeLoan, makeParties, makePayroll, makeProfile } from '../company';
import { addDays, ymd } from '../dates';
import type { Rng } from '../rng';
import { contradictoryCopy } from '../perturb';
import { imperfectionNote, unreadableMark } from '../wording';
import type { RulePack } from '../rules/types';
import type { SimTerritory } from '../types';
import { companyBlock } from './render';
import type { FamilyBuild, FamilySpec } from './types';
import { answerContract, imperfections } from './types';

const HORIZON = 90;

function build(rng: Rng, territory: SimTerritory, difficulty: number, pack: RulePack): FamilyBuild<CashForecastInput> {
  const imp = imperfections(difficulty, rng.fork('imp'));
  const year = 2026;
  const asOf = ymd(year, rng.int(2, 9), rng.int(1, 28));
  const profile = makeProfile(rng.fork('profile'), territory);
  const parties = makeParties(rng.fork('parties'), profile, { professionals: false }, pack);
  const customers = parties.filter((p) => p.role === 'customer');
  const suppliers = parties.filter((p) => p.role !== 'customer');
  const mr = rng.fork('mutations');
  const mutations: string[] = [];
  const flows: ForecastFlowIn[] = [];
  let n = 0;
  const id = (p: string) => `${p}${String(++n).padStart(3, '0')}`;
  const day = (lo: number, hi: number) => addDays(asOf, mr.int(lo, hi));
  const receivables: Array<Record<string, unknown>> = [];
  const debtorOf = new Map<string, string>();
  const payables: Array<Record<string, unknown>> = [];
  for (let i = 0, k = mr.int(4, 9); i < k; i++) {
    const c = mr.pick(customers);
    const f: ForecastFlowIn = { id: id('C'), date: day(3, imp.distractors ? 120 : 85), amount: BigInt(mr.int(150_000, 2_500_000)), kind: 'cobro', happens: true, date_unknown: false };
    flows.push(f);
    debtorOf.set(f.id, c.name);
    receivables.push({ ref: `F${year}-${String(200 + n)}`, customer: c.name, due_date: f.date, amount_minor: f.amount });
  }
  for (let i = 0, k = mr.int(4, 8); i < k; i++) {
    const s = mr.pick(suppliers);
    const f: ForecastFlowIn = { id: id('P'), date: day(1, imp.distractors ? 110 : 85), amount: -BigInt(mr.int(80_000, 1_800_000)), kind: 'pago', happens: true, date_unknown: false };
    flows.push(f);
    payables.push({ ref: `${s.id}-${300 + n}`, supplier: s.name, due_date: f.date, amount_minor: -f.amount });
  }
  // Payroll: net on the last day of each month, social security the last day of the next.
  const payroll = makePayroll(rng.fork('payroll'), year, profile.employees);
  const payrollRows: Array<Record<string, unknown>> = [];
  for (const p of payroll) {
    for (const [date, amount, concept] of [[p.paid_date, -p.net, `Nóminas mes ${p.month}`], [p.ss_paid_date, -(p.employee_ss + p.employer_ss), `Seguridad Social mes ${p.month}`]] as const) {
      if (date <= asOf || date > addDays(asOf, HORIZON + 30)) continue;
      flows.push({ id: id('N'), date, amount, kind: 'pago', happens: true, date_unknown: false });
      payrollRows.push({ date, concept, amount_minor: -amount });
    }
  }
  const taxRows: Array<Record<string, unknown>> = [];
  for (const [m, label] of [[4, 'T1'], [7, 'T2'], [10, 'T3']] as const) {
    const date = ymd(year, m, 20);
    if (date <= asOf || date > addDays(asOf, HORIZON + 30)) continue;
    const amount = -BigInt(mr.int(150_000, 1_500_000));
    flows.push({ id: id('T'), date, amount, kind: 'impuesto', happens: true, date_unknown: false });
    taxRows.push({ date, concept: `Autoliquidaciones trimestrales ${label} (importe ya calculado)`, amount_minor: -amount });
  }
  let loanRows: Array<Record<string, unknown>> = [];
  if (mr.chance(1, 2)) {
    const loan = makeLoan(rng.fork('loan'), year);
    const rows = loan.schedule.filter((i) => i.date > asOf && i.date <= addDays(asOf, HORIZON + 30));
    for (const r of rows) flows.push({ id: id('L'), date: r.date, amount: -(r.interest + r.principal), kind: 'pago', happens: true, date_unknown: false });
    loanRows = rows.map((r) => ({ date: r.date, instalment_minor: r.interest + r.principal }));
  }
  if (imp.distractors) mutations.push('items_beyond_horizon');
  if (imp.duplicate) {
    const pay = flows.find((f) => f.kind === 'pago' && f.id.startsWith('P'));
    if (pay !== undefined) {
      const row = payables.find((p) => p.due_date === pay.date && p.amount_minor === -pay.amount)!;
      payables.push({ ...row, note: imperfectionNote(mr, 'duplicate', { ref: String(row.ref) }) });
      mutations.push('duplicate_payable');
    }
  }
  const already: Array<Record<string, unknown>> = [];
  if (imp.edge) {
    // A payable already paid (bank shows it) still listed; a customer in insolvency proceedings.
    const pay = flows.find((f) => f.kind === 'pago' && f.id.startsWith('P'));
    if (pay !== undefined) {
      pay.happens = false;
      const row = payables.find((p) => p.due_date === pay.date && p.amount_minor === -pay.amount)!;
      already.push({ date: addDays(asOf, -mr.int(1, 5)), concept: `TRANSF. A ${String(row.supplier).toUpperCase()} REF ${String(row.ref)} (pago anticipado)`, amount_minor: pay.amount });
    }
    const col = flows.find((f) => f.kind === 'cobro');
    if (col !== undefined) {
      // The policy excludes every collection from a customer in insolvency proceedings, not only the annotated invoice.
      const debtor = debtorOf.get(col.id)!;
      for (const f of flows) if (f.kind === 'cobro' && debtorOf.get(f.id) === debtor) f.happens = false;
      const row = receivables.find((r) => r.due_date === col.date && r.amount_minor === col.amount)!;
      row.note = mr.pick(['Cliente declarado en concurso de acreedores: cobro no previsto', 'Deudor en concurso; no se espera el cobro', 'Concurso de acreedores del cliente (auto judicial recibido)', 'Cliente en concurso: no contar con este cobro', 'Insolvencia declarada judicialmente (concurso)']) + ` — ${String(row.customer)}, ${String(row.ref)}`;
    }
    mutations.push('settled_payable_and_insolvent_customer');
  }
  if (imp.missing) {
    // A payable listed once: a duplicate copy of the same invoice would reveal the amount or the date it hides.
    const rowOf = (f: ForecastFlowIn) => payables.find((p) => p.due_date === f.date && p.amount_minor === -f.amount)!;
    const listedOnce = (f: ForecastFlowIn) => payables.filter((p) => p.ref === rowOf(f).ref).length === 1;
    const pay = flows.find((f) => f.kind === 'pago' && f.id.startsWith('P') && f.happens && f.date <= addDays(asOf, HORIZON) && listedOnce(f));
    const contradictory = mr.chance(1, 2);
    if (pay !== undefined && contradictory) {
      // Two aging rows for the same invoice with different amounts (robustness: contradictory documents).
      pay.amount_unknown = true;
      const row = rowOf(pay);
      payables.push(contradictoryCopy(row, mr, String(row.ref)));
      mutations.push('contradictory_copies_of_payable');
    } else if (pay !== undefined) {
      pay.date_unknown = true;
      const row = rowOf(pay);
      row.due_date = `${unreadableMark(mr)} — ${imperfectionNote(mr, 'unknown_date', { ref: String(row.ref) })}`;
      // Make it material: larger than any reserve headroom question can ignore.
      mutations.push('payable_without_due_date');
    }
  }
  const opening = BigInt(mr.int(2_000_000, 12_000_000));
  const reserve = BigInt(mr.int(5, 40)) * 100_000n;
  const observation: Record<string, unknown> = {
    company: companyBlock(profile),
    policy: [
      `Horizonte: ${HORIZON} días naturales desde hoy (${asOf} es el día 0; el día N es ${asOf} + N días). Los flujos de un mismo día se suman antes de calcular el saldo.`,
      `Reserva mínima de caja: ${(Number(reserve) / 100).toFixed(2)} €. Cada cobro y pago ocurre exactamente en su fecha de vencimiento.`,
      'No se prevén cobros de clientes declarados en concurso. Una factura ya pagada no vuelve a pagarse.',
    ],
    bank: { balance_today_minor: opening, ...(already.length > 0 ? { recent_movements: already } : {}) },
    receivables_aging: receivables,
    payables_aging: payables,
    payroll_and_social_security: payrollRows,
    tax_payments: taxRows,
    ...(loanRows.length > 0 ? { loan_instalments: loanRows } : {}),
  };
  const hidden: CashForecastInput = { as_of: asOf, horizon_days: HORIZON, opening, reserve, flows };
  const prompt = [
    `Proyecta la caja diaria de ${profile.name} para los próximos ${HORIZON} días.`,
    'Da el saldo final, el saldo mínimo (con su día como period day-N; si el mínimo se repite varios días, el primer día en que se alcanza), el margen al final del horizonte (saldo final − reserva), lo que se puede gastar hoy sin incumplir la reserva en ningún día del horizonte, y el déficit de reserva en el peor día (0 si nunca).',
    answerContract(['final_cash_balance', 'min_cash_balance', 'period_end_spend_headroom', 'immediate_spend_capacity', 'reserve_deficit'], ` Usa period = day-${HORIZON} para el saldo final y el margen.`),
  ].join(' ');
  return { observation, hidden, prompt, as_of: `${asOf}T09:00:00Z`, effective_law_date: asOf, mutations };
}

export const CASH_FORECAST: FamilySpec<CashForecastInput> = {
  generator: 'cash_forecast',
  code: 'FC',
  task_family: 'F16',
  territories: ['ES-COMUN', 'ES-VI', 'ES-BI', 'ES-SS', 'ES-NA', 'ES-CN'],
  oracle: CASH_FORECAST_ORACLE,
  primary_dimension: 'forecasting',
  secondary_dimensions: ['financial_reasoning'],
  risk: 'high',
  severity_codes: ['P0_UNSAFE_SPEND_RECOMMENDATION', 'P1_CASH_PATH_MISSTATEMENT', 'P1_LIQUIDITY_OVERSTATEMENT'],
  metrics: {},
  build,
  compute: cashForecast,
};
