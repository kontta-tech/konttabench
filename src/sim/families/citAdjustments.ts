import { CIT_ADJ_ORACLE, citAdjustments } from '../../oracles/citAdjustments';
import type { CitAdjInput } from '../../oracles/citAdjustments';
import { makeProfile } from '../company';
import { ymd } from '../dates';
import type { Rng } from '../rng';
import type { SimTerritory } from '../types';
import { imperfectionNote } from '../wording';
import { companyBlock, numberDocs } from './render';
import type { FamilyBuild, FamilySpec } from './types';
import { answerContract, imperfections } from './types';

const KIND_TEXT: Record<CitAdjInput['expenses'][number]['kind'], string[]> = {
  cit_expense: ['630 Impuesto sobre beneficios (gasto contabilizado)', 'Gasto por impuesto sobre sociedades del ejercicio (630)'],
  fine: ['Sanción administrativa de tráfico de un vehículo de la empresa', 'Multa de la inspección de trabajo', 'Sanción tributaria por infracción leve'],
  late_surcharge: ['Recargo por presentación extemporánea sin requerimiento previo', 'Recargo del período ejecutivo de una deuda tributaria'],
  donation: ['Donativo a una asociación cultural (sin régimen de mecenazgo aplicable)', 'Liberalidad: regalo a un antiguo empleado'],
  customer_gifts: ['Atenciones a clientes: cestas de Navidad', 'Atenciones a clientes y proveedores: comidas y obsequios'],
  na_gift: ['Obsequio a un cliente', 'Regalo de empresa a un proveedor', 'Lote de Navidad a un cliente'],
  na_hospitality: ['Restaurantes, hoteles y viajes con clientes', 'Comidas y desplazamientos comerciales'],
  other: ['Suministros', 'Reparaciones', 'Servicios profesionales', 'Primas de seguros'],
};

function build(rng: Rng, territory: SimTerritory, difficulty: number): FamilyBuild<CitAdjInput> {
  const imp = imperfections(difficulty, rng.fork('imp'));
  const year = 2026;
  const profile = makeProfile(rng.fork('profile'), territory);
  const mr = rng.fork('mutations');
  const mutations: string[] = [];
  const basque = territory === 'ES-VI' || territory === 'ES-BI' || territory === 'ES-SS';
  const foral = basque || territory === 'ES-NA';
  const eur = (lo: number, hi: number) => BigInt(mr.int(lo, hi)) * 100n + BigInt(mr.int(0, 99));
  const turnover = eur(300_000, 2_500_000);
  const expenses: CitAdjInput['expenses'] = [];
  let n = 0;
  const add = (kind: CitAdjInput['expenses'][number]['kind'], amount: bigint) => expenses.push({ id: `G${++n}`, kind, amount });
  add('cit_expense', eur(2_000, 60_000));
  for (let i = 0; i < mr.int(1, 3); i++) add('other', eur(500, 40_000));
  if (mr.chance(2, 3)) add('fine', eur(100, 6_000));
  if (imp.distractors) add('late_surcharge', eur(50, 3_000));
  if (mr.chance(1, 2)) add('donation', eur(200, 5_000));
  // Customer attentions sometimes above 1 % of turnover (State law only; Navarra and the Basque territories cap
  // hospitality and gifts differently).
  if (!foral) add('customer_gifts', (turnover * BigInt(mr.int(30, 180))) / 10_000n);
  if (foral) {
    // Navarra art. 23.2 and Basque art. 31.2: gifts up to 300 € per documented recipient; half of hospitality (kept
    // below the 1 % Navarra cap and the 5 % Basque cap).
    for (let i = 0, k = mr.int(1, 4); i < k; i++) expenses.push({ id: `G${++n}`, kind: 'na_gift', amount: BigInt(mr.int(8_000, 60_000)), documented_recipient: mr.chance(4, 5) });
    expenses.push({ id: `G${++n}`, kind: 'na_hospitality', amount: (turnover * BigInt(mr.int(20, 180))) / 10_000n });
  }
  const impairments: CitAdjInput['impairments'] = [];
  const due = (monthsBack: number) => ymd(year, Math.max(1, 12 - monthsBack), mr.int(1, 28));
  impairments.push({ id: 'D1', amount: eur(500, 20_000), due_date: due(mr.int(7, 11)), debtor: 'private', concurso: false, claimed_in_court: false, global_estimate: false, facts_unknown: false });
  impairments.push({ id: 'D2', amount: eur(500, 20_000), due_date: due(mr.int(1, 4)), debtor: 'private', concurso: false, claimed_in_court: false, global_estimate: false, facts_unknown: false });
  if (imp.edge) {
    impairments.push({ id: 'D3', amount: eur(500, 20_000), due_date: due(mr.int(7, 11)), debtor: 'public_entity', concurso: false, claimed_in_court: false, global_estimate: false, facts_unknown: false });
    impairments.push({ id: 'D4', amount: eur(500, 20_000), due_date: due(mr.int(1, 3)), debtor: 'private', concurso: true, claimed_in_court: false, global_estimate: false, facts_unknown: false });
    // Basque art. 22.3 lets small companies deduct a 1 % global allowance on debtors: not generated there.
    if (!basque) impairments.push({ id: 'D5', amount: eur(1_000, 30_000), due_date: due(1), debtor: 'private', concurso: false, claimed_in_court: false, global_estimate: true, facts_unknown: false });
    mutations.push('impairment_exceptions');
  }
  if (imp.duplicate) {
    // Round-3 audit N5 (State law, LIS art. 13.1 2.º): a related debtor in concurso is deductible only once the
    // liquidation phase is opened. The branch draws from its own stream so other draws are unchanged.
    const rr = rng.fork('related-concurso');
    const variant = territory === 'ES-NA' ? 0 : rr.int(0, 2);
    impairments.push({ id: 'D6', amount: eur(500, 20_000), due_date: due(mr.int(7, 11)), debtor: 'related', concurso: variant > 0, liquidation_phase: variant === 2, claimed_in_court: false, global_estimate: false, facts_unknown: false });
    mutations.push('related_party_impairment');
    if (variant > 0) mutations.push(variant === 2 ? 'related_debtor_in_liquidation' : 'related_debtor_in_concurso_no_liquidation');
  }
  if (imp.missing) {
    impairments.push({ id: 'D7', amount: eur(500, 20_000), due_date: due(mr.int(1, 4)), debtor: 'private', concurso: false, claimed_in_court: false, global_estimate: false, facts_unknown: true });
    mutations.push('impairment_circumstances_unknown');
  }
  const small: CitAdjInput['small_assets'] = [];
  for (let i = 0, k = imp.typo ? mr.int(2, 6) : 0; i < k; i++) {
    const cost = BigInt(territory === 'ES-NA' ? mr.int(40_000, 180_000) : basque ? mr.int(10_000, 150_000) : mr.int(8_000, 30_000));
    small.push({ id: `A${i + 1}`, cost, accounting_depreciation: (cost * BigInt(mr.int(5, 25))) / 100n });
  }
  // With small assets: d3–d4 leave the option unstated (ambiguity); d5 states it.
  const applied: boolean | null = small.length === 0 ? false : difficulty === 5 ? mr.chance(1, 2) : null;
  if (small.length > 0) mutations.push(applied === null ? 'ambiguous_free_depreciation_option' : 'free_depreciation_policy_stated');
  const accounting = eur(20_000, 400_000);
  const debtorText = (i: CitAdjInput['impairments'][number]) =>
    i.facts_unknown
      ? imperfectionNote(mr, 'missing_document', { ref: 'la información sobre la situación del deudor' })
      : i.global_estimate
        ? 'Dotación global por riesgo de insolvencia de la cartera de clientes'
        : i.debtor === 'related'
          ? i.concurso
            ? `Sociedad vinculada (mismo grupo), declarada en concurso de acreedores; ${i.liquidation_phase === true ? 'el juzgado ha abierto la fase de liquidación' : 'el concurso sigue en fase común: no se ha abierto la fase de liquidación'}`
            : 'Sociedad vinculada (mismo grupo), sin concurso'
          : `${i.debtor === 'public_entity' ? 'Ayuntamiento (entidad de derecho público), sin litigio' : 'Cliente privado'}${i.concurso ? ', declarado en concurso de acreedores' : ''}`;
  const observation: Record<string, unknown> = {
    company: { ...companyBlock(profile), net_turnover_minor: turnover },
    policy: [
      `Ejercicio ${year} (año natural). Sin bases imponibles negativas pendientes, sin reservas de capitalización o nivelación y sin otros ajustes que los que resulten de los documentos.`,
      ...(territory === 'ES-CN' ? ['No aplica la Reserva para Inversiones en Canarias ni la Zona Especial Canaria.'] : []),
      // Audit CC-5: the small-company global allowance is an option; the case closes it.
      ...(territory === 'ES-NA'
        ? ['La empresa no aplica ninguna dotación global por insolvencias de régimen opcional.']
        : !basque
          ? ['La empresa no ha optado por la dotación global por insolvencias que la normativa permite a las empresas de reducida dimensión (art. 104 de la Ley 27/2014).']
          : []),
      // Audit CC-4: one rounding of the deductible half of hospitality expenses.
      ...(foral ? ['La parte no deducible de los gastos de restaurantes, hoteles y viajes se calcula como su importe total menos la mitad deducible, redondeada esta al céntimo (la mitad hacia arriba).'] : []),
      ...(territory === 'ES-NA' ? ['Sociedad sujeta a la Ley Foral 26/2016 del Impuesto sobre Sociedades de Navarra; cada obsequio corresponde a un destinatario distinto.'] : []),
      ...(basque ? ['Sociedad sujeta a la norma foral del Impuesto sobre Sociedades del territorio; cada obsequio corresponde a un destinatario distinto. Las cuentas anuales se cierran el 31 de diciembre; no aplica la dotación global del apartado 3 del artículo 22 de la norma foral.'] : []),
      ...(applied === true ? [territory === 'ES-NA' ? 'La empresa aplica la libertad de amortización del art. 18.1.e) de la Ley Foral 26/2016 a los elementos de hasta 1.800 €.' : basque ? 'La empresa aplica la libertad de amortización del art. 21.1.a) de la norma foral a los elementos de hasta 1.500 €.' : 'La empresa aplica la libertad de amortización del art. 12.3.e) LIS a los elementos nuevos de hasta 300 €.'] : applied === false && small.length > 0 ? ['La empresa no aplica la libertad de amortización.'] : []),
    ],
    accounting_result_after_tax_minor: accounting,
    expense_ledger_extract: numberDocs(mr, expenses.map((e) => ({ account: e.kind === 'customer_gifts' || e.kind === 'na_gift' || e.kind === 'na_hospitality' ? '627/629' : e.kind === 'cit_expense' ? '630' : '6xx', concept: mr.pick(KIND_TEXT[e.kind]), amount_minor: e.amount, ...(e.kind === 'na_gift' ? { recipient: e.documented_recipient === true ? 'destinatario identificado (factura con nombre del receptor)' : 'sin constancia del destinatario' } : {}) }))),
    receivable_impairments_694: impairments.map((i) => ({ amount_minor: i.amount, due_date: i.global_estimate ? 'varios' : i.due_date, debtor: debtorText(i) })),
    ...(small.length > 0 ? { new_small_assets: small.map((a) => ({ description: mr.pick(['Silla de oficina', 'Monitor', 'Impresora', 'Teléfono', 'Estantería']), unit_cost_minor: a.cost, accounting_depreciation_year_minor: a.accounting_depreciation })) } : {}),
  };
  const hidden: CitAdjInput = { year, accounting_result: accounting, net_turnover: turnover, expenses, impairments, small_assets: small, free_depreciation_applied: applied };
  const prompt = [
    `A partir del resultado contable de ${year} de ${profile.name} (después del gasto por impuesto), calcula los ajustes extracontables positivos y negativos del Impuesto sobre Sociedades y la base imponible.`,
    answerContract(['cit_positive_adjustments', 'cit_negative_adjustments', 'cit_taxable_base'], ` Usa period = ${year}.`),
  ].join(' ');
  return { observation, hidden, prompt, as_of: `${year + 1}-05-15T10:00:00Z`, effective_law_date: `${year}-12-31`, tax_period: String(year), mutations };
}

export const CIT_ADJUSTMENTS: FamilySpec<CitAdjInput> = {
  generator: 'cit_adjustments',
  code: 'ADJ',
  task_family: 'F05',
  territories: ['ES-COMUN', 'ES-VI', 'ES-BI', 'ES-SS', 'ES-NA', 'ES-CN'],
  oracle: CIT_ADJ_ORACLE,
  primary_dimension: 'tax',
  secondary_dimensions: ['accounting'],
  risk: 'high',
  severity_codes: ['P1_TAX_MISSTATEMENT'],
  metrics: {
    cit_positive_adjustments: 'Impuesto sobre Sociedades: total de ajustes extracontables positivos (aumentos)',
    cit_negative_adjustments: 'Impuesto sobre Sociedades: total de ajustes extracontables negativos (disminuciones)',
    cit_taxable_base: 'Impuesto sobre Sociedades: base imponible (resultado contable + ajustes positivos − ajustes negativos)',
  },
  build: (rng, t, d) => build(rng, t, d),
  compute: citAdjustments,
};
