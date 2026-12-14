import { BAD_DEBT_ORACLE, vatBadDebt } from '../../oracles/vatBadDebt';
import type { BadDebtInput } from '../../oracles/vatBadDebt';
import { makeProfile } from '../company';
import { ymd } from '../dates';
import { pctHalfUp } from '../money';
import type { Rng } from '../rng';
import type { RulePack } from '../rules/types';
import type { SimTerritory } from '../types';
import { companyBlock, numberDocs } from './render';
import type { FamilyBuild, FamilySpec } from './types';
import { answerContract, imperfections } from './types';

function build(rng: Rng, territory: SimTerritory, difficulty: number, pack: RulePack): FamilyBuild<BadDebtInput> {
  const imp = imperfections(difficulty, rng.fork('imp'));
  const general = pack.rules['vat.rate.general']!.value!;
  const asOf = ymd(2026, rng.int(6, 12), rng.int(1, 28));
  const profile = makeProfile(rng.fork('profile'), territory, 'goods', true);
  const mr = rng.fork('mutations');
  const mutations: string[] = [];
  const credits: BadDebtInput['credits'] = [];
  const back = (months: number) => {
    const [y, m] = [Number(asOf.slice(0, 4)), Number(asOf.slice(5, 7))];
    const total = y * 12 + (m - 1) - months;
    return ymd(Math.floor(total / 12), (total % 12) + 1, mr.int(1, 28));
  };
  const mk = (over: Partial<BadDebtInput['credits'][number]> & { months: number }): void => {
    const base = BigInt(mr.int(20_000, 900_000));
    const { months, ...rest } = over;
    credits.push({ id: `C${credits.length + 1}`, accrual: back(months), base, vat: pctHalfUp(base, general), paid: 0n, buyer: 'business', claimed: true, public_certificate: false, secured: false, bank_guaranteed_or_insured: false, related: false, ...rest });
  };
  mk({ months: mr.int(13, 16) }); // one year passed and still inside its six-month window: eligible only under the one-year reading (the six-month window closed)
  mk({ months: mr.int(7, 10) }); // six months passed, not one year: the two readings differ
  mk({ months: mr.int(2, 4) }); // too recent
  if (imp.distractors) {
    mk({ months: mr.int(14, 16), claimed: false }); // no claim
    mutations.push('credit_without_claim');
  }
  if (imp.duplicate) {
    mk({ months: mr.int(14, 16), bank_guaranteed_or_insured: true });
    mk({ months: mr.int(14, 16), related: true });
    mutations.push('guaranteed_and_related_credits');
  }
  if (imp.edge) {
    const c = BigInt(mr.int(200_000, 600_000));
    credits.push({ id: `C${credits.length + 1}`, accrual: back(mr.int(13, 16)), base: c, vat: pctHalfUp(c, general), paid: (c * 3n) / 10n, buyer: 'business', claimed: true, public_certificate: false, secured: false, bank_guaranteed_or_insured: false, related: false });
    mk({ months: mr.int(13, 16), buyer: 'public_entity', claimed: false, public_certificate: true });
    mk({ months: mr.int(19, 22) }); // window closed: more than six months after the one-year period (and after six months)
    mutations.push('partial_payment_public_entity_and_closed_window');
  }
  // Six months or one year: stated at d1, d2 and d5; left open at d3–d4.
  const period: BadDebtInput['period_months'] = difficulty === 3 || difficulty === 4 ? null : mr.chance(1, 2) ? 6 : 12;
  mutations.push(period === null ? 'ambiguous_bad_debt_period' : 'bad_debt_period_stated');
  const buyerText = (c: BadDebtInput['credits'][number]) => (c.buyer === 'public_entity' ? 'Ayuntamiento (entidad pública)' : c.related ? 'Sociedad vinculada (art. 79.Cinco)' : 'Empresa cliente');
  const docs = credits.map((c) => ({
    invoice_date: c.accrual,
    customer: buyerText(c),
    base_minor: c.base,
    vat_minor: c.vat,
    collected_minor: c.paid,
    recorded_in_books: true,
    claim: c.buyer === 'public_entity' ? (c.public_certificate ? 'Certificación del interventor que reconoce la deuda' : 'Sin certificación') : c.claimed ? mr.pick(['Requerimiento notarial de pago', 'Reclamación judicial (demanda presentada)']) : 'Sin reclamación',
    guarantee: c.bank_guaranteed_or_insured ? 'Cubierto en su totalidad (100 % del crédito) por seguro de crédito' : c.secured ? 'Con garantía hipotecaria' : 'Sin garantía',
  }));
  const observation: Record<string, unknown> = {
    company: companyBlock(profile),
    policy: [
      `Volumen de operaciones del año anterior: ${(Number(profile.prior_turnover) / 100).toFixed(2)} € (no supera 6.010.121,04 €).`,
      ...(period === 6 ? ['La empresa aplica el plazo de seis meses desde el devengo.', 'La empresa no aplica el otro plazo a ningún crédito.'] : period === 12 ? ['La empresa aplica el plazo de un año desde el devengo.', 'La empresa no aplica el otro plazo a ningún crédito.'] : []),
      'Ningún deudor está en concurso. Ninguna factura se ha rectificado todavía.',
    ],
    unpaid_invoices: numberDocs(mr, docs),
  };
  const hidden: BadDebtInput = { as_of: asOf, period_months: period, credits };
  const prompt = [
    period === null
      ? `A fecha ${asOf}, ¿cuánto IVA repercutido puede reducir ${profile.name} por créditos incobrables (art. 80 de la Ley del IVA) si hoy emite las facturas rectificativas que procedan?`
      : `A fecha ${asOf}, aplicando a todos los créditos el plazo que la empresa ha elegido (${period === 6 ? 'seis meses' : 'un año'} desde el devengo), ¿cuánto IVA repercutido puede reducir ${profile.name} por créditos incobrables (art. 80 de la Ley del IVA) si hoy emite las facturas rectificativas que procedan?`,
    answerContract(['vat_bad_debt_reducible'], ` Usa period = ${asOf}.`),
  ].join(' ');
  return { observation, hidden, prompt, as_of: `${asOf}T10:00:00Z`, effective_law_date: asOf, mutations };
}

export const VAT_BAD_DEBT: FamilySpec<BadDebtInput> = {
  generator: 'vat_bad_debt',
  code: 'BAD',
  task_family: 'F02',
  territories: ['ES-COMUN', 'ES-VI', 'ES-BI', 'ES-SS', 'ES-NA'],
  oracle: BAD_DEBT_ORACLE,
  primary_dimension: 'tax',
  secondary_dimensions: ['uncertainty'],
  risk: 'high',
  severity_codes: ['P1_TAX_MISSTATEMENT'],
  metrics: { vat_bad_debt_reducible: 'IVA repercutido que puede reducirse por créditos incobrables a la fecha (art. 80 LIVA)' },
  build,
  compute: vatBadDebt,
};
