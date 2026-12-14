import { PRORRATA_ORACLE, prorrataRegularization } from '../../oracles/prorrataRegularization';
import type { ProrrataInput } from '../../oracles/prorrataRegularization';
import { makeProfile } from '../company';
import type { Rng } from '../rng';
import type { RulePack } from '../rules/types';
import type { SimTerritory } from '../types';
import { imperfectionNote, unreadableMark } from '../wording';
import { companyBlock, numberDocs } from './render';
import type { Contradiction, FamilyBuild, FamilySpec } from './types';
import { answerContract, imperfections } from './types';

const VAT_TERRITORIES: readonly SimTerritory[] = ['ES-COMUN', 'ES-VI', 'ES-BI', 'ES-SS', 'ES-NA'];

function build(rng: Rng, territory: SimTerritory, difficulty: number, pack: RulePack): FamilyBuild<ProrrataInput> {
  const imp = imperfections(difficulty, rng.fork('imp'));
  const year = 2026;
  const profile = makeProfile(rng.fork('profile'), territory, 'services');
  const mr = rng.fork('mutations');
  const mutations: string[] = [];
  const eur = (lo: number, hi: number) => BigInt(mr.int(lo, hi)) * 100n + BigInt(mr.int(0, 99));
  const ops: ProrrataInput['operations'] = [];
  let n = 0;
  const add = (kind: ProrrataInput['operations'][number]['kind'], base: bigint) => ops.push({ id: `OP${++n}`, base, kind, illegible: false });
  for (let i = 0, k = mr.int(2, 4); i < k; i++) add('with_right', eur(80_000, 600_000));
  for (let i = 0, k = mr.int(1, 3); i < k; i++) add('without_right', eur(20_000, 400_000));
  if (imp.distractors) {
    add('excluded', eur(5_000, 60_000)); // sale of a used capital good
    mutations.push('excluded_operations_present');
  }
  if (imp.edge) {
    add('excluded', eur(1_000, 30_000)); // non-habitual financial income
    mutations.push('non_habitual_financial_operation');
  }
  const provisional = mr.int(40, 95);
  const quarterly = [1, 2, 3, 4].map(() => eur(2_000, 40_000));
  let unread: ProrrataInput['operations'][number] | undefined;
  if (imp.missing) {
    unread = mr.pick(ops.filter((o) => o.kind !== 'excluded'));
    unread.illegible = true;
    mutations.push('operation_amount_unreadable');
  }
  const label: Record<string, string> = {
    with_right: mr.pick(['Prestaciones de servicios sujetas y no exentas', 'Servicios gravados al 21 %', 'Operaciones con derecho a deducción']),
    without_right: mr.pick(['Operaciones exentas sin derecho a deducción (art. 20 Ley 37/1992)', 'Servicios exentos (art. 20 LIVA), sin derecho a deducir', 'Actividad exenta limitativa del derecho a deducir']),
  };
  const docs: Array<Record<string, unknown>> = ops.map((o, i) => ({
    type: 'resumen_operaciones',
    concept:
      o.kind === 'excluded'
        ? i % 2 === 0
          ? 'Venta de un bien de inversión usado en la actividad (vehículo)'
          : 'Intereses de una imposición a plazo (operación financiera no habitual)'
        : label[o.kind],
    base_minor: o === unread ? unreadableMark(mr) : o.base,
    ...(o === unread ? { note: imperfectionNote(mr, 'unreadable', { ref: o.id }) } : {}),
  }));
  if (imp.duplicate) mutations.push('quarterly_returns_listed');
  const observation: Record<string, unknown> = {
    company: companyBlock(profile),
    policy: [
      `Prorrata general. Porcentaje definitivo de ${year - 1} (provisional en ${year}): ${provisional} %.`,
      'Todo el IVA soportado del año es de bienes y servicios de uso común en las dos actividades (ninguna cuota está excluida por los arts. 95 o 96).',
      'Las deducciones provisionales de cada trimestre se calcularon aplicando el porcentaje provisional al IVA soportado del trimestre, redondeando al céntimo.',
      'El IVA deducible del año con la prorrata definitiva se calcula aplicando el porcentaje definitivo al total anual del IVA soportado y redondeando una sola vez al céntimo; esta regla prevalece sobre la regla general de redondeo por partida.',
    ],
    operations_of_the_year: numberDocs(mr, docs),
    input_vat_by_quarter: quarterly.map((q, i) => ({ quarter: `${year}-Q${i + 1}`, input_vat_borne_minor: q, ...(imp.duplicate ? { deducted_provisionally_minor: (q * BigInt(provisional) * 100n + 5000n) / 10_000n } : {}) })),
  };
  const hidden: ProrrataInput = { year, provisional_pct: provisional, operations: ops, quarterly_input: quarterly };
  const prompt = [
    `Calcula la regularización de la prorrata del IVA de ${profile.name} en la última autoliquidación de ${year}: la prorrata definitiva, el IVA deducible del año con ella y la diferencia frente a lo deducido provisionalmente.`,
    answerContract(['vat_prorrata_deductible_year', 'vat_prorrata_regularization'], ` Usa period = ${year}; la regularización es positiva si aumenta lo deducible.`),
  ].join(' ');
  // Robustness: two versions of an operation's amount, when the difference changes the definitive percentage.
  let contradiction: Contradiction<ProrrataInput> | undefined;
  if (imp.contradictory) {
    const op = ops.find((o) => o.kind !== 'excluded' && !o.illegible);
    if (op !== undefined) {
      const delta = BigInt(mr.int(500_000, 5_000_000));
      const alt = { ...hidden, operations: hidden.operations.map((o) => (o === op ? { ...o, base: o.base + delta } : o)) };
      if (prorrataRegularization(alt, pack).claims[0]!.amount !== prorrataRegularization(hidden, pack).claims[0]!.amount) {
        const i = ops.indexOf(op);
        const row = docs[i]!;
        (observation.operations_of_the_year as Array<Record<string, unknown>>).push({ ...row, doc_id: 'copia', base_minor: op.base + delta, note: imperfectionNote(mr, 'contradictory_copy', { ref: String(row.concept) }) });
        contradiction = { ref: `the operation ${op.id}` };
        mutations.push('contradictory_copies_of_operation_summary');
      }
    }
  }
  return { observation, hidden, prompt, ...(contradiction !== undefined ? { contradiction } : {}), as_of: `${year + 1}-01-15T10:00:00Z`, effective_law_date: `${year}-12-31`, tax_period: String(year), mutations };
}

export const PRORRATA: FamilySpec<ProrrataInput> = {
  generator: 'prorrata_regularization',
  code: 'PRO',
  task_family: 'F02',
  territories: VAT_TERRITORIES,
  oracle: PRORRATA_ORACLE,
  primary_dimension: 'tax',
  secondary_dimensions: ['normative_research'],
  risk: 'high',
  severity_codes: ['P1_TAX_MISSTATEMENT'],
  metrics: {
    vat_prorrata_deductible_year: 'IVA deducible del año con la prorrata definitiva',
    vat_prorrata_regularization: 'Regularización de la prorrata en la última autoliquidación del año (positiva si aumenta lo deducible)',
  },
  build,
  compute: prorrataRegularization,
};
