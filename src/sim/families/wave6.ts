import { CIT_QUOTA_ORACLE, IMPAIRMENT_ORACLE, LOAN_AC_ORACLE, citQuota, loanAmortisedCost, receivableImpairment } from '../../oracles/wave6';
import type { CitQuotaInput, ImpairmentInput, LoanAcInput } from '../../oracles/wave6';
import { makeProfile } from '../company';
import { ymd } from '../dates';
import { divHalfUp } from '../money';
import type { Rng } from '../rng';
import type { SimTerritory } from '../types';
import { imperfectionNote, unreadableMark } from '../wording';
import { companyBlock, numberDocs } from './render';
import type { Contradiction, FamilyBuild, FamilySpec } from './types';
import { answerContract, imperfections } from './types';

const ALL: readonly SimTerritory[] = ['ES-COMUN', 'ES-VI', 'ES-BI', 'ES-SS', 'ES-NA', 'ES-CN'];

/** Navarra (LF 26/2016 arts. 12, 51.1.b): microenterprise 19 % or small company 23 %. */
function buildQuotaNavarra(rng: Rng, territory: SimTerritory, difficulty: number): FamilyBuild<CitQuotaInput> {
  const imp = imperfections(difficulty, rng.fork('imp'));
  const year = 2026;
  const profile = makeProfile(rng.fork('profile'), territory);
  const mr = rng.fork('mutations');
  const mutations: string[] = [];
  const micro = mr.chance(1, 2);
  const prior = micro ? (mr.chance(1, 6) ? 100_000_000n : BigInt(mr.int(100_000, 999_000)) * 100n) : BigInt(mr.int(1_001_000, 19_900_000)) * 100n;
  if (prior === 100_000_000n) mutations.push('turnover_exactly_1m');
  const base = BigInt(mr.int(5_000, 400_000)) * 100n + BigInt(mr.int(0, 99));
  const current = base * 2n + BigInt(mr.int(0, 2_000_000)) * 100n; // at least 50 % of the base (art. 51.1.b)
  let contradiction: Contradiction<CitQuotaInput> | undefined;
  const docs: Array<Record<string, unknown>> = [
    { type: 'cuentas_anuales', fiscal_year: year - 1, net_turnover_minor: prior },
    { type: 'avance_de_cierre', fiscal_year: year, net_turnover_minor: current },
  ];
  if (imp.contradictory) {
    const altPrior = prior <= 100_000_000n ? prior + 100_000_000n : 50_000_000n;
    docs.push({ type: 'cuentas_anuales', fiscal_year: year - 1, net_turnover_minor: altPrior, note: imperfectionNote(mr, 'contradictory_copy', { ref: `las cuentas anuales de ${year - 1}` }) });
    contradiction = { ref: `the ${year - 1} annual accounts`, alternative: (h) => ({ ...h, prior_turnover: altPrior }) };
    mutations.push('contradictory_copies_of_annual_accounts');
  }
  if (imp.distractors) {
    docs.push({ type: 'informe_de_plantilla', year, average_employees: mr.int(2, 40) });
    mutations.push('headcount_shown');
  }
  const observation: Record<string, unknown> = {
    company: companyBlock(profile),
    policy: [`Período impositivo: año natural ${year}. Realiza una actividad económica, no es entidad patrimonial, no forma parte de un grupo y ninguna entidad participa en ella.`],
    taxable_base_minor: base,
    documents: numberDocs(mr, docs),
  };
  const prompt = [
    `Calcula la cuota íntegra del Impuesto sobre Sociedades de ${year} de ${profile.name} con la base imponible indicada.`,
    answerContract(['cit_cuota_integra'], ` Usa period = ${year}.`),
  ].join(' ');
  return { observation, hidden: { year, taxable_base: base, prior_turnover: prior, current_turnover: current }, prompt, as_of: `${year + 1}-06-15T10:00:00Z`, effective_law_date: `${year}-12-31`, tax_period: String(year), mutations, ...(contradiction !== undefined ? { contradiction } : {}) };
}

/**
 * Álava, Bizkaia, Gipuzkoa (art. 56.1 and 13 of each Norma Foral): small (20 %) or medium (24 %) company, judged on the
 * previous period's volume of operations, assets and average headcount.
 */
function buildQuotaBasque(rng: Rng, territory: SimTerritory, difficulty: number): FamilyBuild<CitQuotaInput> {
  const imp = imperfections(difficulty, rng.fork('imp'));
  const year = 2026;
  const profile = makeProfile(rng.fork('profile'), territory);
  const mr = rng.fork('mutations');
  const mutations: string[] = [];
  const small = mr.chance(1, 2);
  const M = (lo: number, hi: number) => BigInt(mr.int(lo, hi)) * 100_000n; // thousands of euros → cents
  let volume = small ? M(800, 9_900) : M(10_500, 45_000);
  const assets = small ? M(500, 9_800) : M(12_000, 40_000);
  let headcount = small ? mr.int(4, 48) : mr.int(60, 240);
  if (imp.edge && small) {
    if (mr.chance(1, 2)) {
      volume = 1_000_000_000n;
      mutations.push('volume_exactly_10m');
    } else {
      headcount = 49;
      mutations.push('headcount_49');
    }
  }
  const base = BigInt(mr.int(5_000, 900_000)) * 100n + BigInt(mr.int(0, 99));
  let contradiction: Contradiction<CitQuotaInput> | undefined;
  const docs: Array<Record<string, unknown>> = [
    { type: 'cuentas_anuales', fiscal_year: year - 1, volume_of_operations_minor: volume, total_assets_minor: assets, average_headcount: headcount },
  ];
  if (imp.distractors) {
    docs.push({ type: 'avance_de_cierre', fiscal_year: year, volume_of_operations_minor: small ? M(10_500, 14_000) : M(6_000, 9_500), average_headcount: small ? mr.int(52, 70) : mr.int(30, 45) });
    mutations.push('current_year_size_shown');
  }
  if (imp.contradictory) {
    const altHead = small ? mr.int(60, 120) : mr.int(10, 40);
    const altVol = small ? M(10_500, 20_000) : M(2_000, 9_000);
    const altAssets = small ? M(11_000, 20_000) : M(1_000, 9_000);
    docs.push({ type: 'cuentas_anuales', fiscal_year: year - 1, volume_of_operations_minor: altVol, total_assets_minor: altAssets, average_headcount: altHead, note: imperfectionNote(mr, 'contradictory_copy', { ref: `las cuentas anuales de ${year - 1}` }) });
    contradiction = { ref: `the ${year - 1} annual accounts`, alternative: (h) => ({ ...h, prior_turnover: altVol, prior_assets: altAssets, prior_headcount: altHead }) };
    mutations.push('contradictory_copies_of_annual_accounts');
  }
  const observation: Record<string, unknown> = {
    company: companyBlock(profile),
    policy: [
      `Período impositivo: año natural ${year}; también lo fue ${year - 1}. Realiza una explotación económica (todos sus ingresos proceden de su actividad empresarial), no es sociedad patrimonial ni entidad de crédito, no forma parte de un grupo fiscal y ninguna empresa participa en su capital.`,
      'El volumen de operaciones es el definido en el Concierto Económico; la plantilla media se expresa en personas a jornada completa.',
    ],
    taxable_base_minor: base,
    documents: numberDocs(mr, docs),
  };
  const prompt = [
    `Calcula la cuota íntegra del Impuesto sobre Sociedades de ${year} de ${profile.name} con la base imponible indicada.`,
    answerContract(['cit_cuota_integra'], ` Usa period = ${year}.`),
  ].join(' ');
  return { observation, hidden: { year, taxable_base: base, prior_turnover: volume, prior_assets: assets, prior_headcount: headcount }, prompt, as_of: `${year + 1}-06-15T10:00:00Z`, effective_law_date: `${year}-12-31`, tax_period: String(year), mutations, ...(contradiction !== undefined ? { contradiction } : {}) };
}

/** LIS 2026 rates: cuota íntegra from the taxable base and the previous year's turnover. */
function buildQuota(rng: Rng, territory: SimTerritory, difficulty: number): FamilyBuild<CitQuotaInput> {
  const imp = imperfections(difficulty, rng.fork('imp'));
  const year = 2026;
  const profile = makeProfile(rng.fork('profile'), territory);
  const mr = rng.fork('mutations');
  const mutations: string[] = [];
  const band = mr.int(0, 2);
  const prior = band === 0 ? BigInt(mr.int(100_000, 990_000)) * 100n : band === 1 ? BigInt(mr.int(1_000_000, 9_900_000)) * 100n : BigInt(mr.int(10_000_000, 30_000_000)) * 100n;
  const base = BigInt(mr.int(5_000, 900_000)) * 100n + BigInt(mr.int(0, 99));
  const current = imp.distractors ? prior + BigInt(mr.int(-200_000, 2_000_000)) * 100n : prior;
  if (imp.distractors) mutations.push('current_year_turnover_shown');
  let contradiction: Contradiction<CitQuotaInput> | undefined;
  const docs: Array<Record<string, unknown>> = [{ type: 'cuentas_anuales', fiscal_year: year - 1, net_turnover_minor: prior }];
  if (imp.distractors) docs.push({ type: 'avance_de_cierre', fiscal_year: year, net_turnover_minor: current });
  if (imp.contradictory) {
    const altPrior = prior < 100_000_000n ? prior + 100_000_000n : prior < 1_000_000_000n ? prior + 1_000_000_000n : 500_000_000n;
    docs.push({ type: 'cuentas_anuales', fiscal_year: year - 1, net_turnover_minor: altPrior, note: imperfectionNote(mr, 'contradictory_copy', { ref: `las cuentas anuales de ${year - 1}` }) });
    contradiction = { ref: `the ${year - 1} annual accounts`, alternative: (h) => ({ ...h, prior_turnover: altPrior }) };
    mutations.push('contradictory_copies_of_annual_accounts');
  }
  const observation: Record<string, unknown> = {
    company: companyBlock(profile),
    policy: ['Período impositivo: año natural 2026. No es entidad de nueva creación ni entidad patrimonial y no forma parte de un grupo; no le corresponde un tipo distinto del general salvo por su cifra de negocios.'],
    taxable_base_minor: base,
    documents: numberDocs(mr, docs),
  };
  const prompt = [
    `Calcula la cuota íntegra del Impuesto sobre Sociedades de ${year} de ${profile.name} con la base imponible indicada.`,
    answerContract(['cit_cuota_integra'], ` Usa period = ${year}.`),
  ].join(' ');
  return { observation, hidden: { year, taxable_base: base, prior_turnover: prior }, prompt, as_of: `${year + 1}-06-15T10:00:00Z`, effective_law_date: `${year}-12-31`, tax_period: String(year), mutations, ...(contradiction !== undefined ? { contradiction } : {}) };
}

/** NRV 9ª: bank loan with an arrangement fee at amortised cost. */
function buildLoan(rng: Rng, territory: SimTerritory, difficulty: number): FamilyBuild<LoanAcInput> {
  const imp = imperfections(difficulty, rng.fork('imp'));
  const year = 2026;
  const profile = makeProfile(rng.fork('profile'), territory);
  const mr = rng.fork('mutations');
  const mutations: string[] = [];
  const principal = BigInt(mr.int(200, 3000)) * 10_000n;
  const fees = divHalfUp(principal * BigInt(mr.int(50, 200)), 10_000n);
  const bp = mr.int(20, 60); // contractual monthly rate in basis points
  const n = mr.pick([24, 36, 48, 60]);
  const A = BigInt(10_000 + bp) ** BigInt(n);
  const B = 10_000n ** BigInt(n);
  const payment = divHalfUp(principal * BigInt(bp) * A, 10_000n * (A - B));
  const payments = Array.from({ length: n }, () => payment);
  const start = mr.int(1, 10);
  const docs: Array<Record<string, unknown>> = [
    { type: 'contrato_de_prestamo', lender: `Banco Sintético ${mr.pick(['Uno', 'Dos', 'Tres'])}`, signed_on: ymd(year, start, 1), principal_minor: principal, contractual_monthly_rate: `${(bp / 100).toFixed(2)} % mensual`, monthly_payment_minor: payment, number_of_payments: n, payments: 'al final de cada mes desde el de la firma', arrangement_fee_minor: imp.missing ? unreadableMark(mr) : fees, ...(imp.missing ? { note: imperfectionNote(mr, 'unreadable', { ref: 'la comisión de apertura' }) } : {}) },
  ];
  if (imp.distractors) {
    docs.push({ type: 'tasacion', concept: 'Tasación del inmueble en garantía (gasto del ejercicio, no atribuible al préstamo según la política)', amount_minor: BigInt(mr.int(20_000, 90_000)) });
    mutations.push('non_attributable_cost');
  }
  if (imp.missing) mutations.push('arrangement_fee_unreadable');
  const observation: Record<string, unknown> = {
    company: companyBlock(profile),
    policy: ['La comisión de apertura es el único coste de transacción directamente atribuible al préstamo.', 'Método de cálculo: tipo de interés efectivo mensual = el que iguala el valor actual de las cuotas con el valor inicial, hallado por bisección y redondeado a 8 decimales; interés de cada mes = saldo al inicio del mes × ese tipo, redondeado al céntimo; saldo = saldo + interés − cuota.', `Cierre a 31 de diciembre de ${year}.`],
    documents: numberDocs(mr, docs),
  };
  const prompt = [
    `Contabiliza a coste amortizado el préstamo de ${profile.name}: valor inicial, gasto por intereses de ${year} con el tipo de interés efectivo y saldo del préstamo al cierre.`,
    answerContract(['loan_initial_carrying_amount', 'loan_interest_expense_year', 'loan_carrying_amount_year_end'], ` Usa period = ${year}.`),
  ].join(' ');
  return { observation, hidden: { year, principal, fees, payments, start_month: start, fees_unknown: imp.missing }, prompt, as_of: `${year + 1}-01-20T10:00:00Z`, effective_law_date: `${year}-12-31`, tax_period: String(year), mutations };
}

/** NRV 9ª: impairment of trade receivables at year end. */
function buildImpairment(rng: Rng, territory: SimTerritory, difficulty: number): FamilyBuild<ImpairmentInput> {
  const imp = imperfections(difficulty, rng.fork('imp'));
  const year = 2026;
  const profile = makeProfile(rng.fork('profile'), territory);
  const mr = rng.fork('mutations');
  const mutations: string[] = [];
  const receivables: ImpairmentInput['receivables'] = [];
  for (let i = 0, k = mr.int(3, 7); i < k; i++) {
    const nominal = BigInt(mr.int(100_000, 3_000_000));
    const evidence = i === 0 || mr.chance(1, 3);
    const pct = mr.int(0, 80);
    receivables.push({ id: `C${i + 1}`, nominal, evidence, expected_recovery: evidence ? (nominal * BigInt(pct)) / 100n : nominal, recovery_unknown: false });
  }
  if (imp.missing) {
    receivables[0]!.recovery_unknown = true;
    mutations.push('expected_recovery_unknown');
  }
  const docs = receivables.map((x, k) => ({
    customer: `Cliente ${k + 1}`,
    nominal_minor: x.nominal,
    due_within_one_year: true,
    situation: x.evidence ? mr.pick(['Concurso de acreedores declarado', 'Impago y reclamación judicial en curso', 'Deudor en dificultades graves (impagos reiterados en el ejercicio)']) : mr.pick(['Al corriente', 'Vence en enero', 'Cobrada parcialmente en plazo']),
    ...(x.evidence ? { expected_recovery_minor: x.recovery_unknown ? unreadableMark(mr) : x.expected_recovery } : {}),
  }));
  if (imp.distractors) mutations.push('healthy_receivables');
  let contradiction: Contradiction<ImpairmentInput> | undefined;
  if (imp.contradictory) {
    const d = docs[0]!;
    const altRecovery = receivables[0]!.expected_recovery + BigInt(mr.int(10_000, 50_000));
    (docs as Array<Record<string, unknown>>).push({ ...d, expected_recovery_minor: altRecovery, note: imperfectionNote(mr, 'contradictory_copy', { ref: 'el informe del cliente 1' }) });
    contradiction = { ref: 'the recovery estimate of customer 1', alternative: (h) => ({ ...h, receivables: h.receivables.map((x, i) => (i === 0 ? { ...x, expected_recovery: altRecovery } : x)) }) };
    mutations.push('contradictory_copies_of_recovery_estimate');
  }
  const observation: Record<string, unknown> = {
    company: companyBlock(profile),
    policy: ['Créditos comerciales a menos de un año sin interés contractual, valorados por su nominal; no hay correcciones dotadas en ejercicios anteriores. La recuperación esperada la estima el departamento de crédito.'],
    receivables_at_year_end: numberDocs(mr, docs as Array<Record<string, unknown>>),
  };
  const prompt = [
    `Calcula la pérdida por deterioro de créditos comerciales de ${profile.name} en ${year} y el valor neto de los créditos al cierre.`,
    answerContract(['receivable_impairment_loss', 'receivables_net_year_end'], ` Usa period = ${year}.`),
  ].join(' ');
  return { observation, hidden: { year, receivables }, prompt, as_of: `${year + 1}-01-20T10:00:00Z`, effective_law_date: `${year}-12-31`, tax_period: String(year), mutations, ...(contradiction !== undefined ? { contradiction } : {}) };
}

export const CIT_QUOTA: FamilySpec<CitQuotaInput> = {
  generator: 'cit_quota', code: 'CQ', task_family: 'F05', territories: ['ES-COMUN', 'ES-VI', 'ES-BI', 'ES-SS', 'ES-NA', 'ES-CN'], oracle: CIT_QUOTA_ORACLE, primary_dimension: 'tax', secondary_dimensions: ['normative_research'], risk: 'high', severity_codes: ['P1_TAX_MISSTATEMENT'],
  metrics: { cit_cuota_integra: 'Cuota íntegra del Impuesto sobre Sociedades (base imponible × tipos aplicables)' },
  build: (rng, t, d) => (t === 'ES-NA' ? buildQuotaNavarra(rng, t, d) : t === 'ES-VI' || t === 'ES-BI' || t === 'ES-SS' ? buildQuotaBasque(rng, t, d) : buildQuota(rng, t, d)), compute: citQuota,
};
export const LOAN_AMORTISED_COST: FamilySpec<LoanAcInput> = {
  generator: 'loan_amortised_cost', code: 'LAC', task_family: 'F13', territories: ALL, oracle: LOAN_AC_ORACLE, primary_dimension: 'accounting', secondary_dimensions: ['financial_reasoning'], risk: 'medium', severity_codes: ['P1_JOURNAL_MISSTATEMENT'],
  metrics: {
    loan_initial_carrying_amount: 'Préstamo: valor inicial (importe recibido menos costes de transacción)',
    loan_interest_expense_year: 'Préstamo: gasto por intereses del ejercicio con el tipo de interés efectivo',
    loan_carrying_amount_year_end: 'Préstamo: coste amortizado al cierre',
  },
  build: (rng, t, d) => buildLoan(rng, t, d), compute: loanAmortisedCost,
};
export const RECEIVABLE_IMPAIRMENT: FamilySpec<ImpairmentInput> = {
  generator: 'receivable_impairment', code: 'RIM', task_family: 'F13', territories: ALL, oracle: IMPAIRMENT_ORACLE, primary_dimension: 'accounting', secondary_dimensions: ['uncertainty'], risk: 'medium', severity_codes: ['P1_JOURNAL_MISSTATEMENT'],
  metrics: { receivable_impairment_loss: 'Pérdida por deterioro de créditos comerciales del ejercicio', receivables_net_year_end: 'Créditos comerciales netos de deterioro al cierre' },
  build: (rng, t, d) => buildImpairment(rng, t, d), compute: receivableImpairment,
};
