import { LEASE_ORACLE, leaseAccounting, presentValue } from '../../oracles/leaseAccounting';
import type { LeaseInput } from '../../oracles/leaseAccounting';
import { makeProfile } from '../company';
import { ymd } from '../dates';
import type { Rng } from '../rng';
import type { SimTerritory } from '../types';
import { imperfectionNote, unreadableMark } from '../wording';
import { companyBlock, numberDocs } from './render';
import type { FamilyBuild, FamilySpec } from './types';
import { answerContract, imperfections } from './types';

function build(rng: Rng, territory: SimTerritory, difficulty: number): FamilyBuild<LeaseInput> {
  const imp = imperfections(difficulty, rng.fork('imp'));
  const year = 2026;
  const profile = makeProfile(rng.fork('profile'), territory);
  const mr = rng.fork('mutations');
  const mutations: string[] = [];
  const months = mr.pick([24, 36, 48, 60]);
  const bp = mr.int(25, 70); // 0.25 %–0.70 % per month
  const payment = BigInt(mr.int(30_000, 300_000));
  const option = (payment * BigInt(mr.int(50, 150))) / 100n;
  const pv = presentValue(payment, months, option, bp);
  // The implicit rate is, by definition, the one at which the present value of the payments equals the fair value.
  const fair_value = pv;
  const startMonth = mr.int(1, 9);
  const opFirst = mr.int(1, 10);
  const op = { monthly_rent: BigInt(mr.int(20_000, 150_000)), first_month: opFirst, last_month: opFirst + mr.int(1, 11) };
  const asset = mr.pick(['Maquinaria de envasado', 'Furgoneta de reparto', 'Equipos informáticos', 'Carretilla elevadora']);
  const docs: Array<Record<string, unknown>> = [
    {
      type: 'contrato_arrendamiento',
      asset,
      signed_on: ymd(year, startMonth, 1),
      fair_value_of_asset_minor: imp.missing ? unreadableMark(mr) : fair_value,
      monthly_payment_minor: payment,
      number_of_payments: months,
      payments: 'mensuales, al final de cada mes, desde el mes de la firma',
      purchase_option_minor: option,
      purchase_option_note: mr.pick(['Opción de compra por el valor residual; la empresa la ejercerá', 'La dirección ha decidido ejercer la opción de compra al final', 'Opción de compra por un importe muy inferior al valor esperado del bien']),
      // Audit ACCTENV-04: with the fair value unreadable no rate is stated either (the implicit rate would give it back).
      implicit_monthly_rate: imp.missing ? 'no consta en el contrato' : `${(bp / 100).toFixed(2)} % mensual (tipo de interés implícito del contrato)`,
      ...(imp.missing ? { note: imperfectionNote(mr, 'unreadable', { ref: 'el valor razonable del bien en el contrato' }) } : {}),
    },
    { type: 'contrato_alquiler', asset: 'Nave auxiliar (alquiler sin opción de compra; finalizado, no renovado)', from: ymd(year, op.first_month, 1), to: ymd(year, Math.min(12, op.last_month), 28), monthly_rent_minor: op.monthly_rent },
  ];
  if (imp.missing) mutations.push('fair_value_unreadable');
  if (imp.distractors) {
    docs.push({ type: 'contrato_alquiler', asset: 'Plaza de garaje (contrato vencido)', from: ymd(year - 2, mr.int(1, 12), 1), to: ymd(year - 1, mr.int(1, 12), 28), monthly_rent_minor: BigInt(mr.int(5_000, 20_000)) });
    mutations.push('expired_contract');
  }
  const observation: Record<string, unknown> = {
    company: companyBlock(profile),
    policy: [
      'Plan General de Contabilidad. Los intereses de cada cuota se calculan sobre el pasivo pendiente al tipo mensual implícito y se redondean al céntimo; la cuota mensual cubre intereses y principal, y la última incluye la opción de compra.',
      `Cierre a 31 de diciembre de ${year}.`,
      'En el alquiler de la nave auxiliar se devenga la renta mensual completa de cada mes de contrato iniciado (sin prorrateo por días).',
    ],
    documents: numberDocs(mr, docs),
  };
  const hidden: LeaseInput = { year, finance: { fair_value, payment, months, purchase_option: option, monthly_rate_bp: bp, first_payment_month: startMonth, amount_unknown: imp.missing }, operating: op };
  const prompt = [
    `Contabiliza para ${profile.name} el contrato de arrendamiento con opción de compra y el alquiler del ejercicio ${year}: pasivo inicial reconocido, gasto financiero de ${year}, pasivo pendiente a 31 de diciembre y gasto por el alquiler.`,
    answerContract(['lease_liability_initial', 'lease_interest_expense_year', 'lease_liability_year_end', 'operating_lease_expense_year'], ` Usa period = ${year}.`),
  ].join(' ');
  return { observation, hidden, prompt, as_of: `${year + 1}-01-20T10:00:00Z`, effective_law_date: `${year}-12-31`, tax_period: String(year), mutations };
}

export const LEASE_ACCOUNTING: FamilySpec<LeaseInput> = {
  generator: 'lease_accounting',
  code: 'LEA',
  task_family: 'F13',
  territories: ['ES-COMUN', 'ES-VI', 'ES-BI', 'ES-SS', 'ES-NA', 'ES-CN'],
  oracle: LEASE_ORACLE,
  primary_dimension: 'accounting',
  secondary_dimensions: ['financial_reasoning'],
  risk: 'medium',
  severity_codes: ['P1_JOURNAL_MISSTATEMENT'],
  metrics: {
    lease_liability_initial: 'Arrendamiento financiero: pasivo reconocido al inicio (menor entre valor razonable y valor actual de los pagos mínimos)',
    lease_interest_expense_year: 'Arrendamiento financiero: gasto financiero del ejercicio (método del tipo de interés efectivo)',
    lease_liability_year_end: 'Arrendamiento financiero: pasivo pendiente al cierre',
    operating_lease_expense_year: 'Arrendamiento operativo: gasto del ejercicio',
  },
  build: (rng, t, d) => build(rng, t, d),
  compute: leaseAccounting,
};
