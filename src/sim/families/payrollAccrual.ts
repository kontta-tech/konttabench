import { PAYROLL_ORACLE, payrollAccrual } from '../../oracles/payrollAccrual';
import type { PayrollAccrualInput } from '../../oracles/payrollAccrual';
import { makePayroll, makeProfile } from '../company';
import { daysInMonth, ymd } from '../dates';
import type { Rng } from '../rng';
import { imperfectionNote } from '../wording';
import type { SimTerritory } from '../types';
import { companyBlock } from './render';
import type { Contradiction, FamilyBuild, FamilySpec } from './types';
import { answerContract, imperfections } from './types';

const MONTH = ['', 'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

function build(rng: Rng, territory: SimTerritory, difficulty: number): FamilyBuild<PayrollAccrualInput> {
  const imp = imperfections(difficulty, rng.fork('imp'));
  const year = 2026;
  const month = rng.int(2, 12);
  const profile = makeProfile(rng.fork('profile'), territory);
  const mr = rng.fork('mutations');
  const extraNote = mr.pick(['Incluye paga extraordinaria', 'Con paga extra', 'Mes con paga extraordinaria', 'Paga extra incluida en el bruto', 'Bruto con paga extraordinaria']);
  const mutations: string[] = [];
  let payroll = makePayroll(rng.fork('payroll'), year, profile.employees);
  if (imp.edge) {
    const day = mr.int(1, 5);
    payroll = payroll.map((p) => ({ ...p, paid_date: p.month === 12 ? ymd(year + 1, 1, day) : ymd(year, p.month + 1, day) }));
    mutations.push('salaries_paid_next_month');
  }
  const irpfPaid = (m: number) => {
    const q = Math.ceil(m / 3);
    return q === 4 ? ymd(year + 1, 1, 20) : ymd(year, q * 3 + 1, 20);
  };
  const months: PayrollAccrualInput['months'] = payroll.map((p) => ({ month: p.month, gross: p.gross, employee_ss: p.employee_ss, irpf: p.irpf, employer_ss: p.employer_ss, net_paid: p.paid_date, ss_paid: p.ss_paid_date, irpf_paid: irpfPaid(p.month), summary_observable: !(imp.missing && p.month === month) }));
  if (imp.missing) mutations.push('current_month_payroll_summary_missing');

  const firstShown = imp.distractors ? Math.max(1, month - 2) : month - 1;
  const quarterStart = (Math.ceil(month / 3) - 1) * 3 + 1;
  const shownFrom = Math.min(firstShown, quarterStart);
  const summaries = payroll
    .filter((p) => p.month >= shownFrom && p.month <= month && !(imp.missing && p.month === month))
    .map((p) => ({ type: 'resumen_nomina', month: MONTH[p.month], employees: p.employees, gross_minor: p.gross, employee_ss_minor: p.employee_ss, irpf_withheld_minor: p.irpf, net_minor: p.net, employer_ss_minor: p.employer_ss, ...(p.extra_pay ? { note: extraNote } : {}) }));
  if (imp.duplicate && summaries.length > 1) {
    summaries.push({ ...summaries[0]!, note: imperfectionNote(mr, 'duplicate', { ref: `el resumen de nómina de ${summaries[0]!.month}` }) } as (typeof summaries)[number]);
    mutations.push('duplicate_payroll_summary');
  }
  const stFrom = ymd(year, month - 1, 1);
  const stTo = ymd(year, month, daysInMonth(year, month));
  const inSt = (d: string) => d >= stFrom && d <= stTo;
  const bank: Array<{ date: string; concept: string; amount_minor: bigint }> = [];
  for (const p of payroll) {
    if (inSt(p.paid_date)) bank.push({ date: p.paid_date, concept: `NOMINAS ${MONTH[p.month]!.toUpperCase()}`, amount_minor: -p.net });
    if (inSt(p.ss_paid_date)) bank.push({ date: p.ss_paid_date, concept: `SEGURIDAD SOCIAL ${MONTH[p.month]!.toUpperCase()}`, amount_minor: -(p.employee_ss + p.employer_ss) });
  }
  for (let q = 1; q <= 4; q++) {
    const d = irpfPaid(q * 3);
    if (inSt(d)) bank.push({ date: d, concept: `RETENCIONES IRPF TRIMESTRE ${q}`, amount_minor: -payroll.filter((p) => Math.ceil(p.month / 3) === q).reduce((s, p) => s + p.irpf, 0n) });
  }
  bank.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.concept.localeCompare(b.concept)));
  const observation: Record<string, unknown> = {
    company: companyBlock(profile),
    policy: [
      'Contabilidad PGC. Cada nómina se devenga el último día de su mes: 640 (bruto), 642 (Seguridad Social a cargo de la empresa), 476 (cuotas del trabajador y de la empresa), 4751 (IRPF retenido) y 465 (líquido).',
      'Las retenciones de nómina se ingresan trimestralmente; la Seguridad Social de cada mes se paga el último día del mes siguiente.',
      'Las pagas extraordinarias se registran íntegramente en el mes en que se abonan (sin periodificación mensual).',
      `Saldos de 465, 476 y 4751 a 1 de enero de ${year}: los de diciembre de ${year - 1}, liquidados en enero (ver extractos si procede).`,
    ],
    payroll_summaries: summaries,
    bank_statement: { from: stFrom, to: stTo, movements: bank },
    ...(imp.missing ? { note: imperfectionNote(mr, 'missing_document', { ref: `el resumen de nómina de ${MONTH[month]}` }) } : {}),
  };
  const hidden: PayrollAccrualInput = { year, month, months };
  const p = `${year}-${String(month).padStart(2, '0')}`;
  const prompt = [
    `Contabiliza la nómina de ${MONTH[month]} de ${year} de ${profile.name} y da el gasto del mes en 640 y 642 y los saldos acreedores a ${stTo} de 465 (remuneraciones pendientes de pago), 476 (Organismos de la Seguridad Social, acreedores) y 4751 (solo la parte de retenciones de nómina).`,
    answerContract(['payroll_expense_640', 'payroll_expense_642', 'balance_465', 'balance_476', 'balance_4751_payroll'], ` Usa period = ${p}.`),
  ].join(' ');
  // Robustness: two versions of the month's payroll summary with different gross pay: undetermined.
  let contradiction: Contradiction<PayrollAccrualInput> | undefined;
  if (imp.contradictory) {
    const cur = summaries.find((x) => x.month === MONTH[month]);
    if (cur !== undefined) {
      const delta = BigInt(mr.int(10_000, 200_000));
      summaries.push({ ...cur, gross_minor: cur.gross_minor + delta, net_minor: cur.net_minor + delta, note: imperfectionNote(mr, 'contradictory_copy', { ref: `el resumen de nómina de ${MONTH[month]}` }) } as (typeof summaries)[number]);
      contradiction = { ref: `the payroll summary of month ${month}` };
      mutations.push('contradictory_copies_of_payroll_summary');
    }
  }
  return { observation, hidden, prompt, ...(contradiction !== undefined ? { contradiction } : {}), as_of: `${stTo}T20:00:00Z`, effective_law_date: stTo, tax_period: p, mutations };
}

export const PAYROLL_ACCRUAL: FamilySpec<PayrollAccrualInput> = {
  generator: 'payroll_accrual',
  code: 'PAY',
  task_family: 'F12',
  territories: ['ES-COMUN', 'ES-VI', 'ES-BI', 'ES-SS', 'ES-NA', 'ES-CN'],
  oracle: PAYROLL_ORACLE,
  primary_dimension: 'accounting',
  secondary_dimensions: ['bank_reconciliation'],
  risk: 'medium',
  severity_codes: ['P1_JOURNAL_MISSTATEMENT'],
  metrics: {
    payroll_expense_640: 'Gasto del mes en sueldos y salarios (640)',
    payroll_expense_642: 'Gasto del mes en Seguridad Social a cargo de la empresa (642)',
    balance_465: 'Saldo acreedor de remuneraciones pendientes de pago (465) al cierre del período',
    balance_476: 'Saldo acreedor de Organismos de la Seguridad Social, acreedores (476) al cierre del período',
    balance_4751_payroll: 'Saldo acreedor de 4751 por retenciones de nómina al cierre del período',
  },
  build: (rng, t, d) => build(rng, t, d),
  compute: payrollAccrual,
};
