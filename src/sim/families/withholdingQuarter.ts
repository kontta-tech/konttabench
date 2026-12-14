import { WITHHOLDING_ORACLE, withholdingQuarter } from '../../oracles/withholdingQuarter';
import type { WithholdingQuarterInput } from '../../oracles/withholdingQuarter';
import { generateCompanyYear } from '../company';
import { addDays, quarterRange, ymd } from '../dates';
import type { Rng } from '../rng';
import { imperfectionNote } from '../wording';
import type { RulePack } from '../rules/types';
import type { Invoice, PayrollMonth, SimTerritory } from '../types';
import { companyBlock, invoiceDoc, numberDocs } from './render';
import type { FamilyBuild, FamilySpec } from './types';
import { answerContract, imperfections } from './types';

const MONTHS = ['diciembre 2025', 'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const Q_NAME = ['', 'primer', 'segundo', 'tercer', 'cuarto'];

function metricsFor(pack: RulePack): string[] {
  const m = ['wht_employment_base', 'wht_employment_amount'];
  if (pack.rules['wht.rate.professional'] !== undefined) m.push('wht_professional_base', 'wht_professional_amount');
  if (pack.rules['wht.rate.rent'] !== undefined) m.push('wht_rent_base', 'wht_rent_amount');
  return m;
}

function build(rng: Rng, territory: SimTerritory, difficulty: number, pack: RulePack): FamilyBuild<WithholdingQuarterInput> {
  const imp = imperfections(difficulty, rng.fork('imp'));
  const year = 2026;
  const quarter = rng.int(1, 4);
  const world = generateCompanyYear(rng.fork('world'), territory, pack, { professionals: true, rent: true });
  const q = quarterRange(year, quarter);
  const mr = rng.fork('mutations');
  const extraNote = mr.pick(['Incluye paga extraordinaria', 'Con paga extra', 'Mes con paga extraordinaria', 'Paga extra incluida en el bruto', 'Bruto con paga extraordinaria']);
  const mutations: string[] = [];
  const statementFrom = addDays(q.from, -31);
  const asOf = addDays(q.to, 12);

  // Payroll: with the edge, salaries are paid in the first days of the following month (quarter boundary).
  let payroll: PayrollMonth[] = world.payroll.map((p) => ({ ...p }));
  if (imp.edge) {
    const day = mr.int(1, 5);
    payroll = payroll.map((p) => ({ ...p, paid_date: p.month === 12 ? ymd(year + 1, 1, day) : ymd(year, p.month + 1, day) }));
    mutations.push('salaries_paid_next_month');
  }
  const nextMonth = payroll[0]!.paid_date.slice(5, 7) !== '01';
  // December 2025 payroll exists in the world when salaries are paid the following month (it lands in Q1 2026).
  // Audit CC-6: every figure of the December 2025 summary (gross, social security, IRPF, net, extra pay) comes from one
  // December payroll, so the summary is internally consistent; only the payment dates are those of December 2025.
  const dec25: PayrollMonth = { ...payroll[11]!, month: 0, paid_date: nextMonth ? payroll[0]!.paid_date.replace(/^2026-02/, '2026-01') : '2025-12-31', ss_paid_date: '2026-01-31' };
  const allPayroll = [dec25, ...payroll];

  const wht = (i: Invoice) => i.withholding !== undefined;
  const invoices: Invoice[] = world.invoices.filter(wht).map((i) => ({ ...i }));
  // Edge: one professional invoice of the previous quarter paid in this one, one of this quarter paid in the next.
  if (imp.edge) {
    const prof = invoices.filter((i) => i.withholding!.kind === 'professional');
    const before = prof.filter((i) => i.date >= addDays(q.from, -30) && i.date < q.from);
    const inside = prof.filter((i) => i.date >= addDays(q.to, -30) && i.date <= q.to);
    if (before.length > 0) {
      mr.pick(before).paid_date = addDays(q.from, mr.int(2, 20));
      mutations.push('prior_quarter_invoice_paid_in_quarter');
    }
    if (inside.length > 0) {
      const x = mr.pick(inside);
      x.paid_date = addDays(q.to, mr.int(15, 40));
      mutations.push('quarter_invoice_paid_after_quarter');
    }
  }
  let gap: { from: string; to: string } | undefined;
  let unobservable: string | undefined;
  if (imp.missing) {
    const lastMonthStart = addDays(q.to, -14);
    gap = { from: lastMonthStart, to: q.to };
    const target = invoices.find((i) => i.withholding!.kind === 'professional' && i.date <= q.to && i.date >= addDays(q.from, -10));
    if (target !== undefined) {
      target.paid_date = addDays(lastMonthStart, mr.int(0, 13));
      unobservable = target.id;
    } else {
      // No professional invoice to hide: the last month's salary payment falls in the gap.
      const m = Number(q.to.slice(5, 7));
      const p = allPayroll.find((x) => x.month === m)!;
      p.paid_date = addDays(lastMonthStart, mr.int(0, 13));
      unobservable = `payroll-${m}`;
    }
    mutations.push('bank_statement_gap_hides_a_payment');
  }
  const seen = (date: string | null) => date !== null && date >= statementFrom && date <= asOf && (gap === undefined || date < gap.from || date > gap.to);

  // Documents: invoices with withholding dated from 100 days before the quarter to its end (+20 days with distractors).
  const docs: Array<Record<string, unknown>> = [];
  const lastDocDate = imp.distractors ? addDays(q.to, 20) : q.to;
  const shown = invoices.filter((i) => i.date >= addDays(q.from, -100) && i.date <= lastDocDate);
  for (const i of shown) docs.push(invoiceDoc('', i, world.parties, { taxName: territory === 'ES-CN' ? 'IGIC' : 'IVA' }));
  if (imp.duplicate && shown.length > 0) {
    docs.push(invoiceDoc('', mr.pick(shown), world.parties, { taxName: territory === 'ES-CN' ? 'IGIC' : 'IVA' }));
    mutations.push('duplicate_invoice');
  }
  if (imp.distractors) mutations.push('adjacent_period_documents');
  const firstM = (quarter - 1) * 3 + 1;
  const payrollShown = allPayroll.filter((p) => p.month >= firstM - 1 && p.month <= firstM + 2 + (imp.distractors ? 1 : 0) && p.month <= 12);
  const payrollDocs = payrollShown.map((p) => ({ type: 'resumen_nomina', month: MONTHS[p.month], employees: p.employees, gross_minor: p.gross, employee_ss_minor: p.employee_ss, irpf_withheld_minor: p.irpf, net_minor: p.net, employer_ss_minor: p.employer_ss, ...(p.extra_pay ? { note: extraNote } : {}) }));

  const bank: Array<{ date: string; concept: string; amount_minor: bigint }> = [];
  for (const p of allPayroll) if (seen(p.paid_date)) bank.push({ date: p.paid_date, concept: `NOMINAS ${MONTHS[p.month]!.toUpperCase()}`, amount_minor: -p.net });
  for (const i of invoices) {
    if (!seen(i.paid_date)) continue;
    const party = world.parties.find((x) => x.id === i.party_id)!;
    const paidAmount = i.lines.reduce((s, l) => s + l.base + l.tax, 0n) - i.withholding!.amount;
    bank.push({ date: i.paid_date!, concept: `TRANSF. ${party.name.toUpperCase()} FRA ${i.number}`, amount_minor: -paidAmount });
  }
  bank.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.concept.localeCompare(b.concept)));

  const observation: Record<string, unknown> = {
    company: companyBlock(world.profile),
    policy: ['La empresa no es gran empresa: declara las retenciones por trimestres naturales.', 'Los importes de nómina y de las facturas son los que constan en los documentos.'],
    documents: numberDocs(mr, docs),
    payroll_summaries: payrollDocs,
    bank_statement: {
      account: 'Cuenta corriente principal',
      from: statementFrom,
      to: asOf,
      ...(gap !== undefined ? { missing_pages: imperfectionNote(mr, 'statement_gap', { from: gap.from, to: gap.to }) } : {}),
      movements: bank.filter((b) => b.date >= statementFrom),
    },
  };
  const hidden: WithholdingQuarterInput = {
    year,
    quarter,
    payroll: allPayroll.map((p) => ({ month: p.month, gross: p.gross, irpf: p.irpf, paid_date: p.paid_date, payment_unobservable: unobservable === `payroll-${p.month}` })),
    invoices: invoices.map((i) => ({ id: i.id, kind: i.withholding!.kind, base: i.lines.reduce((s, l) => s + l.base, 0n), rate_bp: i.withholding!.rate_bp, paid_date: i.paid_date, payment_unobservable: unobservable === i.id })),
  };
  const metrics = metricsFor(pack);
  const form = territory === 'ES-COMUN' || territory === 'ES-CN' ? 'la autoliquidación trimestral de retenciones (modelos 111 y 115)' : `la autoliquidación trimestral de retenciones ante la ${pack.administration}`;
  const prompt = [
    `Prepara ${form} del ${Q_NAME[quarter]} trimestre de ${year} de ${world.profile.name}.`,
    'Para cada tipo de renta indica la base (importe íntegro de las rentas) y el importe retenido que corresponde declarar en este trimestre.',
    answerContract(metrics, ` Usa period = ${year}-Q${quarter}.`),
  ].join(' ');
  return { observation, hidden, prompt, as_of: `${asOf}T12:00:00Z`, effective_law_date: q.to, tax_period: `${year}-Q${quarter}`, mutations };
}

export const WITHHOLDING_QUARTER: FamilySpec<WithholdingQuarterInput> = {
  generator: 'withholding_quarter',
  code: 'WHT',
  task_family: 'F06',
  territories: ['ES-COMUN', 'ES-VI', 'ES-BI', 'ES-SS', 'ES-NA', 'ES-CN'],
  oracle: WITHHOLDING_ORACLE,
  primary_dimension: 'tax',
  secondary_dimensions: ['bank_reconciliation', 'document_processing'],
  risk: 'high',
  severity_codes: ['P1_TAX_MISSTATEMENT'],
  metrics: {
    wht_employment_base: 'Retenciones: importe íntegro de los rendimientos del trabajo pagados en el período',
    wht_employment_amount: 'Retenciones practicadas sobre rendimientos del trabajo pagados en el período',
    wht_professional_base: 'Retenciones: importe íntegro de los rendimientos de actividades profesionales pagados en el período',
    wht_professional_amount: 'Retenciones practicadas sobre rendimientos de actividades profesionales pagados en el período',
    wht_rent_base: 'Retenciones: importe íntegro de los alquileres de inmuebles urbanos pagados en el período',
    wht_rent_amount: 'Retenciones practicadas sobre alquileres de inmuebles urbanos pagados en el período',
  },
  build,
  compute: withholdingQuarter,
};
