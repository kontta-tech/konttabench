import { CAP_RESERVE_ORACLE, FX_ORACLE, GRANTS_ORACLE, IMPORT_ORACLE, PROVISIONS_ORACLE, capitalGrants, capitalisationReserve, fxRevaluation, importVat, presentValueYears, provisions, toEur } from '../../oracles/wave5';
import type { CapReserveInput, FxInput, GrantInput, ImportInput, ProvisionInput } from '../../oracles/wave5';
import { makeProfile } from '../company';
import { addDays, ymd } from '../dates';
import { divHalfUp } from '../money';
import { contradictoryCopy } from '../perturb';
import type { Rng } from '../rng';
import type { RulePack } from '../rules/types';
import type { SimTerritory } from '../types';
import { imperfectionNote, unreadableMark } from '../wording';
import { companyBlock, numberDocs } from './render';
import type { Contradiction, FamilyBuild, FamilySpec } from './types';
import { answerContract, imperfections } from './types';

const ALL: readonly SimTerritory[] = ['ES-COMUN', 'ES-VI', 'ES-BI', 'ES-SS', 'ES-NA', 'ES-CN'];
const rate = (r: number) => (r / 10_000).toFixed(4);
/** Audit W56-3: the reduction never exceeds the percentage or the legal limit, so both are truncated to the cent. */
const CAP_ROUNDING = 'Los importes se redondean al céntimo por defecto, sin superar el porcentaje ni el límite legal; esta regla prevalece sobre la regla general de redondeo.';

/** NRV 11ª: foreign-currency receivables and payables, settled or open at year end. */
function buildFx(rng: Rng, territory: SimTerritory, difficulty: number): FamilyBuild<FxInput> {
  const imp = imperfections(difficulty, rng.fork('imp'));
  const year = 2026;
  const profile = makeProfile(rng.fork('profile'), territory);
  const mr = rng.fork('mutations');
  const mutations: string[] = [];
  const cur = mr.pick(['USD', 'GBP', 'CHF']);
  const center = cur === 'USD' ? 9_200 : cur === 'GBP' ? 11_700 : 10_500;
  const r = () => center + mr.int(-400, 400);
  const items: FxInput['items'] = [];
  for (let i = 0, k = mr.int(2, 5); i < k; i++) items.push({ id: `I${i + 1}`, side: mr.chance(1, 2) ? 'receivable' : 'payable', amount_fc: BigInt(mr.int(100_000, 3_000_000)), initial_rate_e4: r(), settled_rate_e4: mr.chance(1, 2) ? r() : null });
  const closing = r();
  const docs = items.map((it) => ({
    type: it.side === 'receivable' ? 'factura_emitida' : 'factura_recibida',
    date: ymd(year, mr.int(1, 11), mr.int(1, 28)),
    amount_foreign_minor: it.amount_fc,
    currency: cur,
    spot_rate_eur_per_unit: rate(it.initial_rate_e4),
    status: it.settled_rate_e4 === null ? 'pendiente al cierre' : `cobrada/pagada al tipo ${rate(it.settled_rate_e4)} EUR por ${cur}`,
  }));
  if (imp.distractors) mutations.push('average_rate_distractor');
  let contradiction: Contradiction<FxInput> | undefined;
  if (imp.contradictory) {
    const open = docs.findIndex((_, k) => items[k]!.settled_rate_e4 === null);
    if (open >= 0) {
      const altAmount = items[open]!.amount_fc + BigInt(mr.int(10_000, 200_000));
      docs.push({ ...docs[open]!, amount_foreign_minor: altAmount, note: imperfectionNote(mr, 'contradictory_copy', { ref: `la factura en ${cur} del ${docs[open]!.date}` }) } as never);
      // Audit W56-10: metrics the other copy does not move (e.g. the payables when the open item is a receivable) stay determinable.
      contradiction = { ref: 'an open foreign-currency invoice', alternative: (h) => ({ ...h, items: h.items.map((x, k) => (k === open ? { ...x, amount_fc: altAmount } : x)) }) };
      mutations.push('contradictory_copies_of_invoice');
    }
  }
  const observation: Record<string, unknown> = {
    company: companyBlock(profile),
    policy: [`Moneda funcional: euro. Tipos expresados en euros por unidad de ${cur}; conversión de cada partida redondeada al céntimo.`],
    exchange_rates: { [`closing_${year}_12_31`]: rate(closing), ...(imp.distractors ? { average_of_year: rate(r()) } : {}) },
    documents: numberDocs(mr, docs as Array<Record<string, unknown>>),
  };
  const hidden: FxInput = { year, closing_rate_e4: closing, items };
  const prompt = [
    `Valora al cierre de ${year} las partidas en ${cur} de ${profile.name} y calcula las diferencias de cambio del ejercicio (positivas si son ganancia), el saldo en euros de los créditos y el de las deudas en moneda extranjera pendientes al cierre.`,
    answerContract(['fx_differences_net', 'fx_receivables_year_end', 'fx_payables_year_end'], ` Usa period = ${year}.`),
  ].join(' ');
  return { observation, hidden, prompt, as_of: `${year + 1}-01-15T10:00:00Z`, effective_law_date: `${year}-12-31`, tax_period: String(year), mutations, ...(contradiction !== undefined ? { contradiction } : {}) };
}

/** NRV 15ª: provisions at present value with unwinding. */
function buildProvisions(rng: Rng, territory: SimTerritory, difficulty: number): FamilyBuild<ProvisionInput> {
  const imp = imperfections(difficulty, rng.fork('imp'));
  const year = 2026;
  const profile = makeProfile(rng.fork('profile'), territory);
  const mr = rng.fork('mutations');
  const mutations: string[] = [];
  const rate_bp = mr.int(200, 600);
  const list: ProvisionInput['provisions'] = [];
  list.push({ id: 'P1', estimate: BigInt(mr.int(1_000_000, 9_000_000)), years_left_end: mr.int(2, 4), recognised_prior_year: true, discount: true });
  if (mr.chance(1, 2)) list.push({ id: 'P2', estimate: BigInt(mr.int(500_000, 5_000_000)), years_left_end: mr.int(2, 3), recognised_prior_year: false, discount: true });
  if (imp.distractors) {
    list.push({ id: 'P3', estimate: BigInt(mr.int(100_000, 900_000)), years_left_end: 0, recognised_prior_year: false, discount: false });
    mutations.push('short_term_provision_not_discounted');
  }
  const docs = list.map((p) => ({
    type: 'informe_de_abogados',
    matter: mr.pick(['Reclamación laboral', 'Litigio con un proveedor', 'Garantía de una obra entregada', 'Desmantelamiento de una instalación']),
    best_estimate_of_payment_minor: p.estimate,
    expected_payment: p.years_left_end === 0 ? `en ${year + 1} (efecto financiero no significativo)` : `31 de diciembre de ${year + p.years_left_end}`,
    recognised_since: p.recognised_prior_year ? `31 de diciembre de ${year - 1}, con la misma estimación` : `31 de diciembre de ${year}`,
  }));
  let contradiction: Contradiction<ProvisionInput> | undefined;
  if (imp.contradictory) {
    const copy = contradictoryCopy(docs[0]! as unknown as Record<string, unknown>, mr, String(docs[0]!.matter));
    docs.push(copy as never);
    const altEstimate = copy.best_estimate_of_payment_minor as bigint;
    contradiction = { ref: 'the lawyers report of the first provision', alternative: (h) => ({ ...h, provisions: h.provisions.map((x, k) => (k === 0 ? { ...x, estimate: altEstimate } : x)) }) };
    mutations.push('contradictory_copies_of_lawyers_report');
  }
  const observation: Record<string, unknown> = {
    company: companyBlock(profile),
    policy: [
      `Tipo de descuento antes de impuestos aplicable: ${(rate_bp / 100).toFixed(2)} % anual, capitalización anual por años completos; cada valor actual se redondea al céntimo. El tipo de descuento no ha variado desde el cierre de ${year - 1}.`,
      // Audit W56-2: one unwinding method (difference of the rounded present values), not opening balance × rate.
      `El gasto financiero de cada provisión ya reconocida al 31 de diciembre de ${year - 1} es la diferencia entre su valor actual redondeado al 31 de diciembre de ${year} y su valor actual redondeado al 31 de diciembre de ${year - 1}; las reconocidas en ${year} no generan gasto financiero en el ejercicio.`,
      ...(imp.distractors ? ['Las provisiones con vencimiento en el ejercicio siguiente no se descuentan.'] : []),
    ],
    documents: numberDocs(mr, docs as Array<Record<string, unknown>>),
  };
  const hidden: ProvisionInput = { year, rate_bp, provisions: list };
  const prompt = [
    `Calcula el saldo de las provisiones de ${profile.name} a 31 de diciembre de ${year} y el gasto financiero del ejercicio por su actualización.`,
    answerContract(['provisions_year_end', 'provisions_financial_expense_year'], ` Usa period = ${year}.`),
  ].join(' ');
  return { observation, hidden, prompt, as_of: `${year + 1}-01-20T10:00:00Z`, effective_law_date: `${year}-12-31`, tax_period: String(year), mutations, ...(contradiction !== undefined ? { contradiction } : {}) };
}

/** NRV 18ª: capital grants transferred to income in proportion to depreciation. */
function buildGrants(rng: Rng, territory: SimTerritory, difficulty: number): FamilyBuild<GrantInput> {
  const imp = imperfections(difficulty, rng.fork('imp'));
  const year = 2026;
  const profile = makeProfile(rng.fork('profile'), territory);
  const mr = rng.fork('mutations');
  const mutations: string[] = [];
  const grants: GrantInput['grants'] = [];
  const docs: Array<Record<string, unknown>> = [];
  for (let i = 0, k = mr.int(1, 3); i < k; i++) {
    const cost = BigInt(mr.int(2_000_000, 30_000_000));
    const life = mr.pick([5, 8, 10]);
    const months = mr.int(1, 12);
    const dep = divHalfUp(cost * BigInt(months), BigInt(life * 12));
    const grant = (cost * BigInt(mr.int(20, 60))) / 100n;
    grants.push({ id: `G${i + 1}`, grant, depreciable: cost, depreciation_year: dep });
    docs.push({ type: 'resolucion_de_subvencion', concept: mr.pick(['Maquinaria', 'Instalación fotovoltaica', 'Equipos de laboratorio']), non_reimbursable: true, grant_minor: grant, asset_cost_minor: cost, useful_life_years: life, depreciation_charged_in_year_minor: dep });
  }
  if (imp.distractors) {
    docs.push({ type: 'subvencion_de_explotacion', concept: 'Ayuda a la contratación (de explotación, ya imputada a resultados)', amount_minor: BigInt(mr.int(100_000, 900_000)) });
    mutations.push('operating_grant_distractor');
  }
  let contradiction: Contradiction<GrantInput> | undefined;
  if (imp.contradictory) {
    const altGrant = grants[0]!.grant + BigInt(mr.int(50_000, 500_000));
    docs.push({ ...docs[0]!, grant_minor: altGrant, note: imperfectionNote(mr, 'contradictory_copy', { ref: 'la resolución de la subvención' }) });
    contradiction = { ref: 'the first grant resolution', alternative: (h) => ({ ...h, grants: h.grants.map((x, k) => (k === 0 ? { ...x, grant: altGrant } : x)) }) };
    mutations.push('contradictory_copies_of_grant_resolution');
  }
  const observation: Record<string, unknown> = { company: companyBlock(profile), policy: ['Subvenciones de capital no reintegrables, ya cobradas. El importe imputado a resultados de cada una se redondea al céntimo.'], documents: numberDocs(mr, docs) };
  const prompt = [
    `Calcula el ingreso por subvenciones de capital que ${profile.name} imputa a la cuenta de pérdidas y ganancias de ${year}.`,
    answerContract(['grant_income_year'], ` Usa period = ${year}.`),
  ].join(' ');
  return { observation, hidden: { year, grants }, prompt, as_of: `${year + 1}-01-20T10:00:00Z`, effective_law_date: `${year}-12-31`, tax_period: String(year), mutations, ...(contradiction !== undefined ? { contradiction } : {}) };
}

/** LIVA art. 83: import VAT base from the customs declaration and transport documents. */
function buildImport(rng: Rng, territory: SimTerritory, difficulty: number, pack: RulePack): FamilyBuild<ImportInput> {
  const imp = imperfections(difficulty, rng.fork('imp'));
  const profile = makeProfile(rng.fork('profile'), territory, 'goods', true);
  const mr = rng.fork('mutations');
  const mutations: string[] = [];
  const month = mr.int(1, 12);
  const date = ymd(2026, month, mr.int(1, 28));
  const qEndMonth = Math.ceil(month / 3) * 3;
  const quarterEnd = ymd(2026, qEndMonth, [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][qEndMonth - 1]!);
  // The liquidation document usually arrives with the customs clearance; with the edge it arrives after the quarter.
  const received = imp.edge && mr.chance(1, 2) ? null : date;
  const customs = BigInt(mr.int(500_000, 9_000_000));
  const duties = (customs * BigInt(mr.int(0, 80))) / 1000n;
  const toFirst = BigInt(mr.int(20_000, 400_000));
  const after = imp.edge ? BigInt(mr.int(10_000, 200_000)) : 0n;
  const city = mr.pick(['Bilbao', 'Valencia', 'Barcelona', 'Algeciras']);
  const docs: Array<Record<string, unknown>> = [
    { type: 'declaracion_aduanera', date, customs_value_minor: customs, import_duties_minor: duties, origin: mr.pick(['China', 'Estados Unidos', 'Turquía', 'India']), goods: 'Maquinaria industrial', liquidation_document: received === null ? `pendiente de recibir al cierre del trimestre (${quarterEnd})` : `recibido el ${received}` },
    { type: 'carta_de_porte', destination: `Almacén del importador en ${city}`, freight_and_insurance_to_destination_minor: imp.missing ? unreadableMark(mr) : toFirst, ...(imp.missing ? { note: imperfectionNote(mr, 'unreadable', { ref: 'la carta de porte' }) } : {}) },
  ];
  if (imp.edge) {
    docs.push({ type: 'factura_transporte', concept: `Reexpedición desde el almacén de ${city} al cliente final`, amount_minor: after });
    mutations.push('transport_after_first_destination');
  }
  if (imp.distractors) {
    docs.push({ type: 'factura_proveedor_extranjero', amount_minor: customs + BigInt(mr.int(-50_000, 50_000)), note: `${mr.pick(['Factura comercial', 'Proforma definitiva', 'Commercial invoice'])} nº ${mr.int(1000, 99999)} del proveedor; ${mr.pick(['importe convertido por el banco', 'contravalor en euros según el banco', 'conversión a euros de la entidad financiera'])}` });
    mutations.push('commercial_invoice_distractor');
  }
  if (imp.missing) mutations.push('transport_cost_unreadable');
  const observation: Record<string, unknown> = {
    company: companyBlock(profile),
    policy: [
      'La maquinaria tributa al tipo general del IVA. El primer lugar de destino en la Comunidad es el que figura en la carta de porte.',
      'El valor en aduana incluye el transporte y el seguro hasta la entrada en la Comunidad; la carta de porte recoge solo el transporte y el seguro desde el punto de entrada hasta el almacén del importador, no incluidos en el valor en aduana.',
      ...(imp.edge ? ['El cliente final y su dirección no se conocían en la fecha de la importación; la reexpedición se contrató después del despacho.'] : []),
      'La empresa deduce el IVA de importación en la autoliquidación del trimestre en que recibe el documento de liquidación de la Administración; tiene derecho a deducir el 100 %.',
    ],
    documents: numberDocs(mr, docs),
  };
  const hidden: ImportInput = { customs_value: customs, duties, costs_to_first_destination: toFirst, costs_after_first_destination: after, rate_bp: pack.rules['vat.rate.general']!.value!, date, document_received: received, quarter_end: quarterEnd, ...(imp.missing ? { costs_to_first_destination_unknown: true } : {}) };
  if (received === null) mutations.push('liquidation_document_after_quarter');
  const prompt = [
    `Calcula la base imponible y la cuota del IVA de la importación de ${profile.name} del ${date}, y la cuota que deduce en la autoliquidación del trimestre que termina el ${quarterEnd}.`,
    answerContract(['import_vat_base', 'import_vat_amount', 'import_vat_deductible_quarter'], ` Usa period = ${date} para base y cuota y period = ${quarterEnd} para la deducción.`),
  ].join(' ');
  // Audit W56-9: the case states facts at the quarter end, so its reference date is the day after it.
  return { observation, hidden, prompt, as_of: `${addDays(quarterEnd, 1)}T10:00:00Z`, effective_law_date: date, mutations };
}

/**
 * Álava, Bizkaia, Gipuzkoa (art. 51): 15 % (20 % micro and small) of the increase of own funds including each year's
 * result; Álava and Gipuzkoa leave partner contributions out, Bizkaia does not.
 */
function buildCapBasque(rng: Rng, territory: SimTerritory, difficulty: number): FamilyBuild<CapReserveInput> {
  const imp = imperfections(difficulty, rng.fork('imp'));
  const year = 2026;
  const profile = makeProfile(rng.fork('profile'), territory);
  const mr = rng.fork('mutations');
  const mutations: string[] = [];
  const eur = (lo: number, hi: number) => BigInt(mr.int(lo, hi)) * 100n;
  const small = mr.chance(1, 2);
  const capital = eur(3_000, 300_000);
  const legal = eur(0, 60_000);
  const vol = eur(0, 500_000);
  const prior = eur(10_000, 300_000);
  const dividends = imp.distractors ? (prior * BigInt(mr.int(20, 90))) / 100n : 0n;
  const contributions = imp.edge ? eur(10_000, 100_000) : 0n;
  const result = eur(-40_000, 400_000);
  const start = { capital, legal_reserve: legal, voluntary_reserves: vol, prior_result: prior };
  const end = { capital: capital + contributions, legal_reserve: legal, voluntary_reserves: vol + prior - dividends, result };
  const tight = imp.typo && result > 0n;
  const base = tight ? BigInt(mr.int(1_000, 8_000)) * 100n : result > 0n ? (result * BigInt(mr.int(80, 130))) / 100n : eur(5_000, 60_000);
  if (imp.edge) mutations.push('partner_contribution_in_year');
  if (imp.distractors) mutations.push('dividend_paid_from_prior_result');
  if (tight) mutations.push('base_limit_binds');
  if (result < 0n) mutations.push('loss_in_year');
  const size = small
    ? { volume: eur(300_000, 9_800_000), assets: eur(200_000, 9_500_000), headcount: mr.int(3, 45) }
    : { volume: eur(11_000_000, 45_000_000), assets: eur(12_000_000, 40_000_000), headcount: mr.int(60, 240) };
  const observation: Record<string, unknown> = {
    company: companyBlock(profile),
    policy: [
      `Datos de ${year - 1}: volumen de operaciones ${(Number(size.volume) / 100).toFixed(2)} €, activo ${(Number(size.assets) / 100).toFixed(2)} €, plantilla media ${size.headcount} personas; realiza una explotación económica y ninguna empresa participa en su capital. Tributa a uno de los tipos del artículo 56.1 de la norma foral (no a un tipo especial) y no forma parte de un grupo fiscal.`,
      CAP_ROUNDING,
      'La empresa dotará una reserva indisponible por el importe del incremento y mantendrá el patrimonio neto cinco años. En el ejercicio no se dota ninguna reserva obligatoria; no tiene participaciones en otras entidades, préstamos participativos, establecimientos en el extranjero ni elementos no afectos a su actividad; no hay cantidades pendientes de ejercicios anteriores y no ha aplicado el apartado 4 del artículo 32 de la norma foral.',
    ],
    own_funds: {
      [`at_${year - 1}_12_31`]: { capital_minor: start.capital, legal_reserve_minor: start.legal_reserve, voluntary_reserves_minor: start.voluntary_reserves, result_of_year_minor: start.prior_result },
      [`at_${year}_12_31`]: { capital_minor: end.capital, legal_reserve_minor: end.legal_reserve, voluntary_reserves_minor: end.voluntary_reserves, result_of_year_minor: end.result },
    },
    ...(contributions > 0n ? { capital_increase_in_year: { kind: 'aportación dineraria de los socios', amount_minor: contributions } } : {}),
    ...(dividends > 0n ? { dividends_paid_in_year: { from: `resultado de ${year - 1}`, amount_minor: dividends } } : {}),
    taxable_base_before_reduction_minor: base,
  };
  const prompt = [
    `Calcula la reducción de la base imponible de ${year} de ${profile.name} por la compensación para fomentar la capitalización empresarial de la norma foral del Impuesto sobre Sociedades del territorio.`,
    answerContract(['cit_capitalisation_reduction'], ` Usa period = ${year}.`),
  ].join(' ');
  return { observation, hidden: { year, base_before: base, small_turnover: false, basque_small: small, start, end, contributions_in_year: contributions }, prompt, as_of: `${year + 1}-06-10T10:00:00Z`, effective_law_date: `${year}-12-31`, tax_period: String(year), mutations };
}

/** LIS art. 25: capitalisation reserve. */
function buildCap(rng: Rng, territory: SimTerritory, difficulty: number): FamilyBuild<CapReserveInput> {
  const imp = imperfections(difficulty, rng.fork('imp'));
  const year = 2026;
  const profile = makeProfile(rng.fork('profile'), territory);
  const mr = rng.fork('mutations');
  const mutations: string[] = [];
  const eur = (lo: number, hi: number) => BigInt(mr.int(lo, hi)) * 100n;
  const capital = eur(3_000, 300_000);
  const legal = eur(0, 60_000);
  const vol = eur(0, 500_000);
  const prior = eur(10_000, 300_000);
  const toLegal = (prior * BigInt(mr.int(0, 10))) / 100n;
  const contributions = imp.edge ? eur(10_000, 100_000) : 0n;
  const start = { capital, legal_reserve: legal, voluntary_reserves: vol, prior_result: prior };
  const end = { capital: capital + contributions, legal_reserve: legal + toLegal, voluntary_reserves: vol + prior - toLegal - (imp.distractors ? eur(0, 5_000) : 0n), result: eur(20_000, 400_000) };
  const base = (end.result * BigInt(mr.int(80, 130))) / 100n;
  const small = mr.chance(1, 2);
  if (imp.edge) mutations.push('partner_contribution_in_year');
  if (imp.distractors) mutations.push('dividend_from_reserves');
  const observation: Record<string, unknown> = {
    company: { ...companyBlock(profile), net_turnover_previous_12_months: small ? 'inferior a 1.000.000 €' : 'superior a 1.000.000 €' },
    policy: [
      'Tributa al tipo general del art. 29.1 LIS; la plantilla media no ha variado; no hay reducciones pendientes de años anteriores.',
      'La empresa dotará la reserva de capitalización y mantendrá el incremento de fondos propios tres años.',
      CAP_ROUNDING,
    ],
    own_funds: {
      [`at_${year - 1}_12_31`]: { capital_minor: start.capital, legal_reserve_minor: start.legal_reserve, voluntary_reserves_minor: start.voluntary_reserves, result_of_year_minor: start.prior_result },
      [`at_${year}_12_31`]: { capital_minor: end.capital, legal_reserve_minor: end.legal_reserve, voluntary_reserves_minor: end.voluntary_reserves, result_of_year_minor: end.result },
    },
    ...(contributions > 0n ? { capital_increase_in_year: { kind: 'aportación dineraria de los socios', amount_minor: contributions } } : {}),
    taxable_base_before_reduction_minor: base,
  };
  const prompt = [
    `Calcula la reducción por reserva de capitalización (art. 25 LIS) de ${profile.name} en ${year}.`,
    answerContract(['cit_capitalisation_reduction'], ` Usa period = ${year}.`),
  ].join(' ');
  return { observation, hidden: { year, base_before: base, small_turnover: small, start, end, contributions_in_year: contributions }, prompt, as_of: `${year + 1}-06-10T10:00:00Z`, effective_law_date: `${year}-12-31`, tax_period: String(year), mutations };
}

const acct = (generator: string, code: string, oracle: { id: string; version: number }, metrics: Record<string, string>) => ({
  generator, code, task_family: 'F13', territories: ALL, oracle, primary_dimension: 'accounting', secondary_dimensions: ['financial_reasoning'], risk: 'medium' as const, severity_codes: ['P1_JOURNAL_MISSTATEMENT'], metrics,
});

export const FX_REVALUATION: FamilySpec<FxInput> = { ...acct('fx_revaluation', 'FX', FX_ORACLE, {
  fx_differences_net: 'Diferencias de cambio netas del ejercicio (positivas si son ganancia)',
  fx_receivables_year_end: 'Créditos en moneda extranjera pendientes al cierre, en euros al tipo de cierre',
  fx_payables_year_end: 'Deudas en moneda extranjera pendientes al cierre, en euros al tipo de cierre',
}), build: (rng, t, d) => buildFx(rng, t, d), compute: fxRevaluation };

export const PROVISIONS: FamilySpec<ProvisionInput> = { ...acct('provisions', 'PRV', PROVISIONS_ORACLE, {
  provisions_year_end: 'Saldo de las provisiones al cierre (valor actual de la mejor estimación)',
  provisions_financial_expense_year: 'Gasto financiero del ejercicio por la actualización de las provisiones',
}), build: (rng, t, d) => buildProvisions(rng, t, d), compute: provisions };

export const CAPITAL_GRANTS: FamilySpec<GrantInput> = { ...acct('capital_grants', 'GRA', GRANTS_ORACLE, {
  grant_income_year: 'Subvenciones de capital imputadas a resultados en el ejercicio',
}), build: (rng, t, d) => buildGrants(rng, t, d), compute: capitalGrants };

export const IMPORT_VAT: FamilySpec<ImportInput> = {
  generator: 'import_vat', code: 'IMP', task_family: 'F02', territories: ['ES-COMUN', 'ES-VI', 'ES-BI', 'ES-SS', 'ES-NA'], oracle: IMPORT_ORACLE, primary_dimension: 'tax', secondary_dimensions: ['document_processing'], risk: 'high', severity_codes: ['P1_TAX_MISSTATEMENT'],
  metrics: { import_vat_base: 'Base imponible del IVA a la importación', import_vat_amount: 'Cuota del IVA a la importación', import_vat_deductible_quarter: 'IVA a la importación deducible en la autoliquidación del trimestre' },
  build: buildImport, compute: importVat,
};

export const CAPITALISATION_RESERVE: FamilySpec<CapReserveInput> = {
  generator: 'capitalisation_reserve', code: 'CAP', task_family: 'F05', territories: ['ES-COMUN', 'ES-VI', 'ES-BI', 'ES-SS', 'ES-CN'], oracle: CAP_RESERVE_ORACLE, primary_dimension: 'tax', secondary_dimensions: ['accounting'], risk: 'high', severity_codes: ['P1_TAX_MISSTATEMENT'],
  metrics: { cit_capitalisation_reduction: 'Reducción de la base imponible por reserva de capitalización (art. 25 LIS; en los territorios forales vascos, compensación del art. 51 de su norma foral)' },
  build: (rng, t, d) => (t === 'ES-VI' || t === 'ES-BI' || t === 'ES-SS' ? buildCapBasque(rng, t, d) : buildCap(rng, t, d)), compute: capitalisationReserve,
};

export { presentValueYears, toEur };
