import { CLOSING_ORACLE, closingAccruals } from '../../oracles/closingAccruals';
import type { ClosingInput } from '../../oracles/closingAccruals';
import { makeLoan, makePrepayments, makeProfile } from '../company';
import { addDays, ymd } from '../dates';
import type { Rng } from '../rng';
import { contradictoryCopy } from '../perturb';
import { imperfectionNote, unreadableMark } from '../wording';
import type { Prepayment, SimTerritory } from '../types';
import { companyBlock, numberDocs } from './render';
import type { Contradiction, FamilyBuild, FamilySpec } from './types';
import { answerContract, imperfections } from './types';

function build(rng: Rng, territory: SimTerritory, difficulty: number): FamilyBuild<ClosingInput> {
  const imp = imperfections(difficulty, rng.fork('imp'));
  const year = 2026;
  const profile = makeProfile(rng.fork('profile'), territory);
  const mr = rng.fork('mutations');
  const mutations: string[] = [];
  const loan = makeLoan(rng.fork('loan'), year);
  const prepayments: Prepayment[] = makePrepayments(rng.fork('prepayments'), year);
  if (imp.distractors) {
    const paid = ymd(year, mr.int(2, 8), 1);
    prepayments.push({ id: 'PP3', concept: 'Campaña de publicidad (3 meses)', amount: BigInt(mr.int(50_000, 300_000)), paid, coverage_from: paid, coverage_to: addDays(ymd(year, Number(paid.slice(5, 7)) + 3, 1), -1) });
    mutations.push('prepayment_consumed_within_year');
  }
  if (imp.edge) {
    const paid = ymd(year, mr.int(6, 12), 1);
    prepayments.push({ id: 'PP4', concept: 'Mantenimiento plurianual (24 meses)', amount: BigInt(mr.int(120_000, 600_000)), paid, coverage_from: paid, coverage_to: addDays(ymd(year + 2, Number(paid.slice(5, 7)), 1), -1) });
    mutations.push('multi_year_prepayment');
  }
  let unknown: Prepayment | undefined;
  if (imp.missing) {
    unknown = prepayments.find((p) => p.id !== 'PP1') ?? prepayments[0]!;
    mutations.push('prepayment_coverage_unknown');
  }
  const docs: Array<Record<string, unknown>> = prepayments.map((p) => ({
    type: 'factura_pagada_por_anticipado',
    concept: p.concept,
    paid_on: p.paid,
    amount_minor: p.amount,
    coverage: p === unknown ? `${unreadableMark(mr)} (${imperfectionNote(mr, 'unknown_date', { ref: p.concept })})` : { from: p.coverage_from, to: p.coverage_to },
    accounting: 'Contabilizada íntegramente como gasto en la fecha de pago',
  }));
  if (imp.duplicate) {
    const d = mr.pick(prepayments.filter((p) => p !== unknown));
    docs.push({ type: 'justificante_de_pago', concept: d.concept, paid_on: d.paid, amount_minor: d.amount, note: imperfectionNote(mr, 'duplicate', { ref: `el pago de ${d.concept}` }) });
    mutations.push('payment_receipt_of_same_prepayment');
  }
  const shown = loan.schedule.filter((i) => i.date >= ymd(year - 1, 12, 1) && i.date <= ymd(year + 2, 1, 31));
  const firstShown = shown[0];
  const before = firstShown === undefined ? loan.schedule.filter((i) => i.date < ymd(year - 1, 12, 1)).at(-1)?.outstanding_after ?? loan.principal : loan.schedule.find((i) => i.n === firstShown.n - 1)?.outstanding_after ?? loan.principal;
  const observation: Record<string, unknown> = {
    company: companyBlock(profile),
    policy: [
      'Cierre del ejercicio a 31 de diciembre según el PGC (principio de devengo).',
      'Gastos anticipados: la parte de cada pago que cubre días posteriores al cierre se periodifica a 480, prorrateada por días naturales del período cubierto (ambos extremos incluidos), redondeada al céntimo por documento.',
      'Préstamo: los intereses se devengan día a día sobre el capital pendiente, base 360 (días naturales / 360); el devengo al cierre cubre los días transcurridos desde la última cuota pagada (o desde la formalización si aún no hubo cuota) hasta el 31 de diciembre.',
      'El capital con vencimiento en los doce meses siguientes al cierre se clasifica a corto plazo (520) y el resto a largo plazo (170).',
    ],
    loan_contract: { lender: loan.lender, principal_minor: loan.principal, nominal_annual_rate: `${(loan.rate_bp / 100).toFixed(2)} %`, signed_on: loan.start, instalments: 'mensuales, sistema francés' },
    loan_schedule: { outstanding_before_first_row_minor: before, rows: shown.map((i) => ({ n: i.n, date: i.date, interest_minor: i.interest, principal_minor: i.principal, instalment_minor: i.interest + i.principal, outstanding_after_minor: i.outstanding_after })) },
    documents: numberDocs(mr, docs),
  };
  const hidden: ClosingInput = {
    year,
    prepayments: prepayments.map((p) => ({ id: p.id, amount: p.amount, coverage_from: p.coverage_from, coverage_to: p.coverage_to, coverage_unknown: p === unknown })),
    loan: { principal: loan.principal, rate_bp: loan.rate_bp, start: loan.start, instalments: loan.schedule.map((i) => ({ date: i.date, principal: i.principal })) },
  };
  const prompt = [
    `Prepara los ajustes de cierre a 31 de diciembre de ${year} de ${profile.name}: gastos anticipados (480), intereses devengados y no vencidos del préstamo (527) y la reclasificación del principal pendiente entre corto plazo (520) y largo plazo (170).`,
    answerContract(['prepaid_expenses_480', 'accrued_interest_527', 'loan_short_term_520', 'loan_long_term_170'], ` Usa period = ${year}.`),
  ].join(' ');
  // Robustness: a second copy of a prepaid invoice crossing the year end with another amount: undetermined.
  let contradiction: Contradiction<ClosingInput> | undefined;
  if (imp.contradictory) {
    const pp = prepayments.find((p) => p !== unknown && p.coverage_to > `${year}-12-31`);
    const doc = pp === undefined ? undefined : docs.find((d) => d.concept === pp.concept && d.type === 'factura_pagada_por_anticipado');
    if (pp !== undefined && doc !== undefined) {
      (observation.documents as Array<Record<string, unknown>>).push(contradictoryCopy(doc, mr, pp.concept));
      contradiction = { ref: pp.concept };
      mutations.push('contradictory_copies_of_prepaid_invoice');
    }
  }
  return { observation, hidden, prompt, ...(contradiction !== undefined ? { contradiction } : {}), as_of: `${year + 1}-01-20T10:00:00Z`, effective_law_date: `${year}-12-31`, tax_period: String(year), mutations };
}

export const CLOSING_ACCRUALS: FamilySpec<ClosingInput> = {
  generator: 'closing_accruals',
  code: 'CLO',
  task_family: 'F13',
  territories: ['ES-COMUN', 'ES-VI', 'ES-BI', 'ES-SS', 'ES-NA', 'ES-CN'],
  oracle: CLOSING_ORACLE,
  primary_dimension: 'accounting',
  secondary_dimensions: ['financial_reasoning'],
  risk: 'medium',
  severity_codes: ['P1_JOURNAL_MISSTATEMENT'],
  metrics: {
    prepaid_expenses_480: 'Gastos anticipados al cierre (480)',
    accrued_interest_527: 'Intereses devengados y no vencidos de deudas con entidades de crédito al cierre (527)',
    loan_short_term_520: 'Principal del préstamo con vencimiento en los 12 meses siguientes al cierre (520)',
    loan_long_term_170: 'Principal del préstamo con vencimiento posterior a 12 meses (170)',
  },
  build: (rng, t, d) => build(rng, t, d),
  compute: closingAccruals,
};
