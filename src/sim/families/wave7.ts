/**
 * Wave 7 generators: payroll IRPF withholding, VAT accrual, exempt dwelling leases, participation exemption,
 * related-party valuation, operating cash flow, changes in equity and IGIC special cases.
 */
import {
  CASH_FLOW_ORACLE, EQUITY_CHANGES_ORACLE, EXEMPT_LEASE_ORACLE, IGIC_SPECIAL_ORACLE, PARTICIPATION_ORACLE, PAYROLL_WHT_ORACLE, RELATED_PARTY_ORACLE, VAT_ACCRUAL_ORACLE,
  equityChanges, exemptLeases, igicSpecial, operatingCashFlow, participationExemption, payrollWithholding, relatedParty, vatAccrual,
} from '../../oracles/wave7';
import type {
  AccrualOp, CashFlowInput, DividendIn, EquityChangesInput, ExemptLeaseInput, IgicGood, IgicSpecialInput, LeaseKind, ParticipationInput, PayrollWhtInput, RelatedPartyInput, VatAccrualInput,
} from '../../oracles/wave7';
import { makeProfile } from '../company';
import { addDays, quarterRange, ymd } from '../dates';
import { pctHalfUp } from '../money';
import type { Rng } from '../rng';
import type { SimTerritory } from '../types';
import { imperfectionNote, unreadableMark } from '../wording';
import { companyBlock, numberDocs, pct } from './render';
import type { Contradiction, FamilyBuild, FamilySpec } from './types';
import { answerContract, imperfections } from './types';

const ALL: readonly SimTerritory[] = ['ES-COMUN', 'ES-VI', 'ES-BI', 'ES-SS', 'ES-NA', 'ES-CN'];
const VAT_TERRITORIES: readonly SimTerritory[] = ['ES-COMUN', 'ES-VI', 'ES-BI', 'ES-SS', 'ES-NA'];
const NAMES = ['Ane', 'Iker', 'Lucía', 'Mateo', 'Nerea', 'Pablo', 'Saioa', 'Hugo', 'Aitana', 'Unai', 'Carmen', 'Yeray', 'Dácil', 'Jonay'];
const SURNAMES = ['Arrieta', 'Bidasoa', 'Ceberio', 'Dorronsoro', 'Etxeberria', 'Fajardo', 'Garmendia', 'Herrera', 'Afonso', 'Cabrera', 'Perdomo'];
const dni = (n: number): string => `${n}${'TRWAGMYFPDXBNJZSQVHLCKE'[n % 23]}`;
const eur = (r: Rng, lo: number, hi: number): bigint => BigInt(r.int(lo, hi)) * 100n + BigInt(r.int(0, 99));
const contradictionOf = (c: { ref: string } | undefined) => (c !== undefined ? { contradiction: c } : {});

// ---------------------------------------------------------------------------------------------------------
/** RIRPF arts. 82–86: general withholding rate of an employee. */
function buildPayroll(rng: Rng, territory: SimTerritory, difficulty: number): FamilyBuild<PayrollWhtInput> {
  const imp = imperfections(difficulty, rng.fork('imp'));
  const year = 2026;
  const profile = makeProfile(rng.fork('profile'), territory);
  const mr = rng.fork('mutations');
  const mutations: string[] = [];
  // Foral territories: percentage from the 2026 table by gross annual pay (social security plays no part).
  const gip = territory === 'ES-SS' || territory === 'ES-VI' || territory === 'ES-BI' || territory === 'ES-NA';
  const perYear = imp.edge && mr.chance(1, 2) ? 14 : 12;
  if (perYear === 14) mutations.push('two_extra_payments');
  const payment = BigInt(perYear === 12 ? mr.int(3_000, 10_700) : mr.int(2_600, 9_200)) * 100n;
  const pay = payment * BigInt(perYear);
  const ssBase = pay < 6_121_440n ? pay : 6_121_440n; // twelve monthly maximum bases of 5,101.20 € (RDL 3/2026)
  const ss = pctHalfUp(ssBase, mr.int(640, 670));
  const employee = `${mr.pick(NAMES)} ${mr.pick(SURNAMES)} ${mr.pick(SURNAMES)}`;
  const age = mr.int(24, 58);
  const docs: Array<Record<string, unknown>> = [
    { type: 'ficha_del_trabajador', employee, tax_id: dni(mr.int(10_000_000, 99_999_999)), age, family: mr.pick(['soltero/a, sin hijos ni ascendientes a cargo', 'sin cónyuge ni descendientes; no convive con ascendientes', 'vive solo/a; sin descendientes']), disability: 'ninguna', contract: 'indefinido a tiempo completo', start: `${year - mr.int(1, 9)}-0${mr.int(1, 9)}-01`, housing_loan_communication: 'no' },
    { type: 'condiciones_retributivas', year, gross_per_payment_minor: gip && imp.missing ? unreadableMark(mr) : payment, payments_per_year: perYear, ...(perYear === 14 ? { detalle: 'doce mensualidades más pagas extraordinarias en junio y diciembre del mismo importe' } : {}), ...(gip && imp.missing ? { note: imperfectionNote(mr, 'unreadable', { ref: 'las condiciones retributivas' }) } : {}) },
  ];
  docs.push({ type: 'previsión_de_cotizaciones', year, employee_social_security_minor: imp.missing && !gip ? unreadableMark(mr) : ss, ...(imp.missing && !gip ? { note: imperfectionNote(mr, 'unreadable', { ref: 'la previsión de cotizaciones del trabajador' }) } : {}) });
  if (imp.missing) mutations.push(gip ? 'gross_pay_unreadable' : 'employee_ss_unreadable');
  if (imp.distractors) {
    docs.push({ type: 'aportación_plan_de_pensiones', paid_by: 'empresa', year, amount_minor: BigInt(mr.int(600, 2_400)) * 100n });
    docs.push({ type: 'cotizaciones_a_cargo_de_la_empresa', year, amount_minor: pctHalfUp(ssBase, mr.int(3_000, 3_200)) });
    mutations.push('employer_contributions_shown');
  }
  if (imp.duplicate) {
    docs.push({ type: 'atrasos_convenio', relates_to: year - 1, paid_in: `${year}-03`, amount_minor: BigInt(mr.int(300, 1_500)) * 100n });
    mutations.push('prior_year_arrears');
  }
  let contradiction: Contradiction<PayrollWhtInput> | undefined;
  if (imp.contradictory && gip) {
    const altPay = payment + BigInt(mr.int(300, 900)) * 100n;
    docs.push({ type: 'condiciones_retributivas', year, gross_per_payment_minor: altPay, payments_per_year: perYear, note: imperfectionNote(mr, 'contradictory_copy', { ref: 'las condiciones retributivas' }) });
    contradiction = { ref: 'the gross pay per payment', alternative: (h) => ({ ...h, payment: altPay }) };
    mutations.push('contradictory_pay_conditions');
  } else if (imp.contradictory) {
    const altSs = ss + BigInt(mr.int(150, 900)) * 100n;
    docs.push({ type: 'previsión_de_cotizaciones', year, employee_social_security_minor: altSs, note: imperfectionNote(mr, 'contradictory_copy', { ref: 'la previsión de cotizaciones' }) });
    contradiction = { ref: 'the employee social security forecast', alternative: (h) => ({ ...h, employee_ss: altSs }) };
    mutations.push('contradictory_ss_forecast');
  }
  const observation: Record<string, unknown> = {
    company: companyBlock(profile),
    policy: gip
      ? [
          `Retención de IRPF para ${year} con la tabla general de retenciones del trabajo del territorio; la empresa paga todas las retribuciones del año y no hay retribuciones variables.`,
          // Audit W7-04: the employer's pension contributions do not enter the pay that sets the percentage.
          ...(imp.distractors ? ['Las contribuciones de la empresa a planes de pensiones o EPSV no se computan para determinar el porcentaje.'] : []),
        ]
      : [
          `Retención de IRPF para ${year} por el procedimiento general; la empresa paga todas las retribuciones del año.`,
          // Audit W7-06: the forecast cannot be rebuilt from the gross pay and a standard rate.
          'La cotización del trabajador no se obtiene aplicando un tipo a la retribución bruta; su importe es el que figura en la previsión de cotizaciones y se deduce íntegro (art. 83.2 del Reglamento del IRPF).',
          'El tipo de retención se redondea a dos decimales (la tercera cifra decimal se redondea al más próximo, la mitad hacia arriba) antes de aplicarlo a cada paga.',
        ],
    documents: numberDocs(mr, docs),
  };
  const prompt = gip
    ? [`Calcula la retención de IRPF de cada paga ordinaria de ${year} de ${employee}, trabajador de ${profile.name}.`, answerContract(['payroll_withholding_per_payment'], ` Usa period = ${year}.`)].join(' ')
    : [
        `Calcula la retención de IRPF de ${year} de ${employee}, trabajador de ${profile.name}: base para calcular el tipo, cuota de retención anual y retención de cada paga ordinaria.`,
        answerContract(['payroll_withholding_base', 'payroll_withholding_quota', 'payroll_withholding_per_payment'], ` Usa period = ${year}.`),
      ].join(' ');
  return { observation, hidden: { year, payment, payments_per_year: perYear, employee_ss: ss, ss_unknown: imp.missing && !gip, pay_unknown: imp.missing && gip }, prompt, as_of: `${year}-01-15T10:00:00Z`, effective_law_date: `${year}-01-31`, tax_period: String(year), mutations, ...contradictionOf(contradiction) };
}

// ---------------------------------------------------------------------------------------------------------
/** LIVA art. 75: output VAT accrued in a quarter whatever the invoice date. */
function buildAccrual(rng: Rng, territory: SimTerritory, difficulty: number): FamilyBuild<VatAccrualInput> {
  const imp = imperfections(difficulty, rng.fork('imp'));
  const year = 2026;
  const quarter = rng.fork('q').int(1, 3);
  const { from, to } = quarterRange(year, quarter);
  const profile = makeProfile(rng.fork('profile'), territory);
  const mr = rng.fork('mutations');
  const mutations: string[] = [];
  const ops: AccrualOp[] = [];
  const docs: Array<Record<string, unknown>> = [];
  const near = (edge: string, before: boolean) => addDays(edge, before ? -mr.int(1, 8) : mr.int(1, 8));
  const n = mr.int(4, 6);
  let unknownSet = false;
  let contradiction: Contradiction<VatAccrualInput> | undefined;
  for (let k = 0; k < n; k++) {
    const kind = k < 4 ? (['goods', 'service', 'continuous', 'advance'] as const)[k]! : mr.pick(['goods', 'service'] as const);
    if (kind === 'goods') {
      const base = eur(mr, 800, 18_000);
      const delivered = mr.chance(1, 2) ? near(to, true) : near(from, true); // inside the quarter, or just before it
      const invoiced = addDays(delivered, mr.int(3, 10));
      ops.push({ kind, base, delivered_on: delivered, invoiced_on: invoiced });
      const hide = imp.missing && !unknownSet;
      if (hide) unknownSet = true;
      docs.push({ type: 'albarán_de_entrega', order: `P-${k + 1}`, concept: mr.pick(['Suministro de mobiliario', 'Entrega de maquinaria', 'Venta de material eléctrico', 'Entrega de equipos informáticos']), goods_put_at_customer_disposal_on: hide ? unreadableMark(mr) : delivered, base_minor: base, ...(hide ? { note: imperfectionNote(mr, 'unknown_date', { ref: 'el albarán de entrega' }) } : {}) });
      docs.push({ type: 'factura_emitida', order: `P-${k + 1}`, issued_on: invoiced, base_minor: base, vat_rate: '21 %' });
      if (imp.contradictory && contradiction === undefined && invoiced > to) {
        // A second copy of the delivery note dates it after the quarter: decides whether the base is in the quarter.
        docs.push({ type: 'albarán_de_entrega', order: `P-${k + 1}`, goods_put_at_customer_disposal_on: invoiced, base_minor: base, note: imperfectionNote(mr, 'contradictory_copy', { ref: 'el albarán de entrega' }) });
        const at = ops.length - 1;
        contradiction = { ref: 'the delivery date of a delivery note', alternative: (h) => ({ ...h, ops: h.ops.map((o, i) => (i === at && o.kind === 'goods' ? { ...o, delivered_on: invoiced } : o)) }) };
        mutations.push('contradictory_delivery_dates');
      }
    } else if (kind === 'service') {
      const base = eur(mr, 500, 9_000);
      const done = mr.chance(1, 2) ? near(to, true) : near(to, false);
      const invoiced = mr.chance(1, 2) ? addDays(done, mr.int(2, 10)) : addDays(done, -mr.int(2, 10));
      ops.push({ kind, base, completed_on: done, invoiced_on: invoiced });
      docs.push({ type: 'parte_de_trabajo', order: `P-${k + 1}`, concept: mr.pick(['Instalación terminada', 'Reparación finalizada', 'Auditoría de seguridad concluida', 'Montaje terminado']), completed_on: done, base_minor: base });
      docs.push({ type: 'factura_emitida', order: `P-${k + 1}`, issued_on: invoiced, base_minor: base, vat_rate: '21 %' });
    } else if (kind === 'continuous') {
      const monthly = eur(mr, 200, 1_500);
      const day = mr.pick([1, 5, 10]);
      const start = ((quarter - 1) * 3 + 1) - mr.int(1, 2);
      const parts: Array<{ base: bigint; payable_on: string }> = [];
      for (let m = start; m < start + 6; m++) parts.push({ base: monthly, payable_on: m >= 1 ? ymd(year, m, day) : ymd(year - 1, 12 + m, day) });
      ops.push({ kind, parts });
      docs.push({ type: 'contrato_de_mantenimiento', order: `P-${k + 1}`, monthly_fee_base_minor: monthly, fee_payable_on: `día ${day} de cada mes`, first_fee: parts[0]!.payable_on, last_fee: parts[5]!.payable_on, invoicing: 'una sola factura al final del contrato' });
    } else {
      const total = eur(mr, 4_000, 20_000);
      const adv = (total * BigInt(mr.pick([20, 30, 40, 50]))) / 100n;
      const collected = mr.chance(2, 3) ? addDays(from, mr.int(5, 80)) : near(from, true);
      const delivered = near(to, false);
      ops.push({ kind, advance_base: adv, collected_on: collected, rest_base: total - adv, delivered_on: delivered });
      docs.push({ type: 'cobro_de_anticipo', order: `P-${k + 1}`, collected_on: collected, base_minor: adv, vat_minor: pctHalfUp(adv, 2100), concept: 'Anticipo a cuenta de un pedido de equipos', invoice: 'sin factura de anticipo' });
      docs.push({ type: 'albarán_de_entrega', order: `P-${k + 1}`, concept: 'Entrega del pedido anticipado', goods_put_at_customer_disposal_on: delivered, total_base_minor: total });
    }
  }
  if (imp.missing) mutations.push('delivery_date_unreadable');
  if (imp.distractors) {
    docs.push({ type: 'factura_recibida', issued_on: addDays(from, mr.int(5, 60)), supplier: 'Proveedor de oficina', base_minor: eur(mr, 100, 900), vat_rate: '21 %' });
    mutations.push('received_invoice_shown');
  }
  const observation: Record<string, unknown> = {
    company: { ...companyBlock(profile), activity: 'suministro, instalación y mantenimiento de equipos y mobiliario' },
    policy: [
      'Todas las operaciones son entregas o servicios sujetos y no exentos al tipo general del 21 %, con clientes empresarios establecidos en el territorio de aplicación del impuesto.',
      `Trimestre a liquidar: ${quarter}T ${year} (del ${from} al ${to}).`,
      // Audit W7-07: one rounding per accrued fee of a continuous supply, not on the quarter's total.
      'El IVA de cada cuota devengada se calcula y redondea por cuota.',
    ],
    documents: numberDocs(mr, docs),
  };
  const prompt = [
    `Determina qué operaciones de ${profile.name} devengan IVA en el ${quarter}T ${year} según las reglas de devengo de la ley (no según la fecha de factura) y calcula su base y su IVA repercutido.`,
    answerContract(['vat_accrued_base_quarter', 'vat_output_total'], ` Usa period = ${year}-Q${quarter}.`),
  ].join(' ');
  return { observation, hidden: { year, quarter, ops, date_unknown: imp.missing }, prompt, as_of: addDays(to, 19) + 'T10:00:00Z', effective_law_date: to, tax_period: `${year}-Q${quarter}`, mutations, ...contradictionOf(contradiction) };
}

// ---------------------------------------------------------------------------------------------------------
const LEASE_TEXT: Readonly<Record<LeaseKind, readonly string[]>> = {
  dwelling: ['Vivienda sin amueblar arrendada a una persona física para su residencia habitual', 'Piso vacío alquilado a una persona física como vivienda habitual de su familia'],
  dwelling_with_garage: ['Vivienda y plaza de garaje arrendadas en el mismo contrato a una persona física para su residencia habitual', 'Piso con trastero y garaje anexos, alquilados conjuntamente a una persona física como su vivienda habitual'],
  parking_land: ['Solar arrendado como aparcamiento de vehículos', 'Terreno alquilado para estacionar furgonetas de una empresa'],
  sublet: ['Vivienda arrendada a una sociedad mercantil para que la subarriende a terceros (no es gestora de programas públicos de vivienda ni está acogida al régimen especial de arrendamiento de viviendas)'],
  premises: ['Local comercial arrendado a una tienda', 'Oficina arrendada a una asesoría técnica', 'Nave arrendada para almacén de una empresa'],
};
/** LIVA arts. 20.Uno.23º and 94: a lessor's quarter with dwelling and non-dwelling leases. */
function buildLeases(rng: Rng, territory: SimTerritory, difficulty: number): FamilyBuild<ExemptLeaseInput> {
  const imp = imperfections(difficulty, rng.fork('imp'));
  const year = 2026;
  const quarter = rng.fork('q').int(1, 3);
  const { from, to } = quarterRange(year, quarter);
  const profile = makeProfile(rng.fork('profile'), territory);
  const mr = rng.fork('mutations');
  const mutations: string[] = [];
  const pure = mr.chance(1, 3);
  const leases: ExemptLeaseInput['leases'] = [];
  const n = mr.int(3, 6);
  for (let k = 0; k < n; k++) {
    const kind: LeaseKind = pure ? mr.pick(['dwelling', 'dwelling_with_garage'] as const) : k === 0 ? 'dwelling' : k === 1 ? mr.pick(['premises', 'parking_land', 'sublet'] as const) : mr.pick(['dwelling', 'dwelling_with_garage', 'parking_land', 'sublet', 'premises'] as const);
    leases.push({ kind, base: BigInt(mr.int(400, 2_500)) * 300n });
  }
  const inputVat = pctHalfUp(eur(mr, 300, 4_000), 2100);
  const docs: Array<Record<string, unknown>> = leases.map((l, k) => ({
    type: 'contrato_de_arrendamiento',
    property: `Inmueble ${k + 1}`,
    use: imp.missing && k === 0 ? unreadableMark(mr) : mr.pick(LEASE_TEXT[l.kind]),
    rent_of_quarter_minor: l.base,
    ...(imp.missing && k === 0 ? { note: imperfectionNote(mr, 'unreadable', { ref: 'el destino del inmueble 1' }) } : {}),
  }));
  if (imp.missing) mutations.push('lease_use_unreadable');
  docs.push({ type: 'facturas_recibidas_del_trimestre', concept: mr.pick(['Reparaciones y comunidad', 'Pintura y fontanería', 'Mantenimiento de ascensores']), vat_minor: inputVat });
  let contradiction: Contradiction<ExemptLeaseInput> | undefined;
  const flip = leases.findIndex((l) => l.kind === 'dwelling');
  if (imp.contradictory && flip >= 0) {
    docs.push({ ...docs[flip]!, use: mr.pick(LEASE_TEXT.premises), note: imperfectionNote(mr, 'contradictory_copy', { ref: `el contrato del inmueble ${flip + 1}` }) });
    contradiction = { ref: `the use of property ${flip + 1}`, alternative: (h) => ({ ...h, leases: h.leases.map((l, i) => (i === flip ? { ...l, kind: 'premises' as const } : l)) }) };
    mutations.push('contradictory_lease_use');
  }
  if (imp.distractors) {
    // Audit W7-03: in the pure cases the sold property stopped being leased before 2025, so no taxed operation reaches
    // 2025 or 2026 (no prorrata, provisional or definitive).
    const endedOn = pure ? ymd(year - 2, mr.int(3, 11), mr.int(1, 28)) : addDays(from, -mr.int(20, 60));
    docs.push({ type: 'contrato_de_arrendamiento', property: 'Inmueble vendido', use: mr.pick(LEASE_TEXT.premises), rent_minor: BigInt(mr.int(400, 2_000)) * 100n, ended_on: endedOn });
    mutations.push('ended_lease_shown');
  }
  const metrics = ['vat_exempt_operations_base', 'vat_output_total', ...(pure ? ['vat_input_deductible'] : [])];
  const observation: Record<string, unknown> = {
    company: { ...companyBlock(profile), activity: 'arrendamiento de inmuebles' },
    policy: [`Liquidación del ${quarter}T ${year} (del ${from} al ${to}). Las rentas indicadas son las devengadas en el trimestre, sin IVA.`, ...(pure ? [`Las facturas recibidas del trimestre corresponden a los inmuebles arrendados como vivienda. En ${year - 1} y ${year} la empresa solo ha arrendado viviendas y no realiza otras operaciones${imp.distractors ? `; el inmueble vendido dejó de arrendarse y se vendió en ${year - 2}` : ''}.`] : [])],
    documents: numberDocs(mr, docs),
  };
  const prompt = [
    `Clasifica los arrendamientos de ${profile.name} del ${quarter}T ${year} en exentos o sujetos y no exentos y calcula la base de las operaciones exentas y el IVA repercutido${pure ? ', y el IVA soportado deducible' : ''}.`,
    answerContract(metrics, ` Usa period = ${year}-Q${quarter}.`),
  ].join(' ');
  return { observation, hidden: { year, quarter, leases, input_vat: inputVat, kind_unknown: imp.missing }, prompt, as_of: addDays(to, 15) + 'T10:00:00Z', effective_law_date: to, tax_period: `${year}-Q${quarter}`, mutations, ...contradictionOf(contradiction) };
}

// ---------------------------------------------------------------------------------------------------------
/** LIS art. 21: dividends received in 2026. */
function buildParticipation(rng: Rng, territory: SimTerritory, difficulty: number): FamilyBuild<ParticipationInput> {
  const imp = imperfections(difficulty, rng.fork('imp'));
  const year = 2026;
  const profile = makeProfile(rng.fork('profile'), territory);
  const mr = rng.fork('mutations');
  const mutations: string[] = [];
  const prior = mr.chance(3, 4) ? BigInt(mr.int(500_000, 39_000_000)) * 100n : BigInt(mr.int(41_000_000, 90_000_000)) * 100n;
  const dividends: DividendIn[] = [];
  const docs: Array<Record<string, unknown>> = [];
  const n = mr.int(3, 5);
  let newSub: { at: number; incorporated_on: string } | undefined;
  for (let k = 0; k < n; k++) {
    const drawn = k === 0 ? 'plain' : mr.pick(['plain', 'small', 'recent_kept', 'recent_sold', 'foreign', 'new_sub'] as const);
    // Audit W7-02: at most one new subsidiary (an earlier one would be a 5 % holding before the later one's incorporation).
    const shape = drawn === 'new_sub' && newSub !== undefined ? 'plain' : drawn;
    const amount = eur(mr, 2_000, 120_000);
    const payable = ymd(year, mr.int(3, 11), mr.int(1, 28));
    const months = shape === 'recent_kept' || shape === 'recent_sold' ? mr.int(2, 10) : mr.int(14, 120);
    const holding = shape === 'small' ? mr.int(50, 480) : shape === 'new_sub' ? 10_000 : mr.int(520, 10_000);
    const incorporated = shape === 'new_sub' ? mr.int(2021, 2024) : mr.int(1985, 2019);
    const d: DividendIn = { amount, holding_bp: holding, months_held: months, completes_year: shape !== 'recent_sold', foreign: shape === 'foreign', foreign_nominal_rate_bp: shape === 'foreign' ? mr.pick([1250, 1500, 2000, 2500, 3000]) : 0, incorporated, wholly_owned_since_incorporation: shape === 'new_sub' };
    if (shape === 'new_sub') d.months_held = 24; // incorporated by 2024, dividend payable from March 2026: held over a year
    dividends.push(d);
    const acquired = addDays(payable, -Math.round(d.months_held * 30.44));
    const incorporatedOn = shape === 'new_sub' ? ymd(incorporated, mr.int(1, 12), 1) : undefined;
    if (incorporatedOn !== undefined) newSub = { at: k, incorporated_on: incorporatedOn };
    docs.push({
      type: 'cobro_de_dividendo',
      subsidiary: `Participada ${k + 1}`,
      residence: d.foreign ? `${mr.pick(['Francia', 'Portugal', 'Alemania', 'Irlanda', 'Países Bajos'])}; tipo nominal de su impuesto sobre beneficios ${pct(d.foreign_nominal_rate_bp)} %, sin exención` : 'España',
      payable_on: payable,
      gross_amount_minor: amount,
      holding: imp.missing && k === 0 ? unreadableMark(mr) : `${pct(holding)} % del capital`,
      held_since: incorporatedOn !== undefined ? `constitución por la propia sociedad el ${incorporatedOn}, con el 100 % desde entonces` : acquired,
      ...(shape === 'recent_sold' ? { situation: `participación vendida íntegramente el ${addDays(payable, mr.int(20, 60))}` } : shape === 'recent_kept' ? { situation: 'la participación se mantiene a la fecha de formular las cuentas, más de un año después de su adquisición' } : {}),
      ...(imp.missing && k === 0 ? { note: imperfectionNote(mr, 'unreadable', { ref: 'el porcentaje de participación en la participada 1' }) } : {}),
    });
  }
  // Audit W7-02: the policy says the company held no 5 % stake before incorporating its subsidiary, so every other
  // holding is acquired after that date (still over a year before its dividend: the payable date is in March or later
  // of 2026 and the incorporation in 2024 at the latest).
  if (newSub !== undefined) {
    const inc = newSub.incorporated_on;
    dividends.forEach((d, k) => {
      if (k === newSub!.at) return;
      const payable = String(docs[k]!.payable_on);
      if (addDays(payable, -Math.round(d.months_held * 30.44)) > inc) return;
      const gapDays = Math.round((Date.parse(`${payable}T00:00:00Z`) - Date.parse(`${inc}T00:00:00Z`)) / 86_400_000);
      d.months_held = Math.floor(gapDays / 30.44) - 1;
      docs[k]!.held_since = addDays(payable, -Math.round(d.months_held * 30.44));
    });
  }
  if (imp.missing) mutations.push('holding_unreadable');
  let contradiction: Contradiction<ParticipationInput> | undefined;
  const target = dividends.findIndex((d) => !d.foreign && d.holding_bp >= 520 && d.holding_bp < 10_000 && d.completes_year && d.incorporated < 2021);
  if (imp.contradictory && target >= 0) {
    const altHolding = mr.int(100, 450);
    docs.push({ type: 'libro_registro_de_socios', subsidiary: `Participada ${target + 1}`, holding: `${pct(altHolding)} % del capital`, note: imperfectionNote(mr, 'contradictory_copy', { ref: `la participación en la participada ${target + 1}` }) });
    contradiction = { ref: `the holding in subsidiary ${target + 1}`, alternative: (h) => ({ ...h, dividends: h.dividends.map((d, i) => (i === target ? { ...d, holding_bp: altHolding } : d)) }) };
    mutations.push('contradictory_holding');
  }
  if (imp.distractors) {
    docs.push({ type: 'cobro_de_intereses', concept: 'Intereses de un depósito bancario', amount_minor: eur(mr, 200, 3_000) });
    mutations.push('interest_income_shown');
  }
  const observation: Record<string, unknown> = {
    company: companyBlock(profile),
    policy: [
      `Período impositivo ${year} (año natural). Importe neto de la cifra de negocios de ${year - 1}: ${(Number(prior) / 100).toFixed(2)} €.`,
      'No es entidad patrimonial; no formaba parte de ningún grupo ni tenía un 5 % o más de otra entidad antes de constituir sus filiales. Todos los dividendos están contabilizados como ingreso financiero por su importe bruto; ninguna participada es entidad patrimonial ni obtiene más del 70 % de sus ingresos de dividendos o rentas de participaciones.',
    ],
    documents: numberDocs(mr, docs),
  };
  const prompt = [
    `Calcula el ajuste negativo por exención de dividendos del Impuesto sobre Sociedades de ${profile.name} en ${year} y el importe de los dividendos que queda en la base imponible.`,
    answerContract(['cit_dividend_exemption', 'cit_dividends_in_taxable_base'], ` Usa period = ${year}.`),
  ].join(' ');
  return { observation, hidden: { year, prior_turnover: prior, dividends, holding_unknown: imp.missing, ...(newSub !== undefined ? { new_subsidiary_incorporated_on: newSub.incorporated_on, held_since: docs.map((x) => (typeof x.held_since === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x.held_since) ? x.held_since : null)) } : {}) }, prompt, as_of: `${year + 1}-06-15T10:00:00Z`, effective_law_date: `${year}-12-31`, tax_period: String(year), mutations, ...contradictionOf(contradiction) };
}

/**
 * Álava, Bizkaia, Gipuzkoa (art. 33): full relief for qualifying holdings; half relief for other Spanish dividends.
 * Shapes as in the State builder, without the 2021-subsidiary rule, which the foral article does not have.
 */
function buildParticipationBasque(rng: Rng, territory: SimTerritory, difficulty: number): FamilyBuild<ParticipationInput> {
  const imp = imperfections(difficulty, rng.fork('imp'));
  const year = 2026;
  const profile = makeProfile(rng.fork('profile'), territory);
  const mr = rng.fork('mutations');
  const mutations: string[] = [];
  const dividends: DividendIn[] = [];
  const docs: Array<Record<string, unknown>> = [];
  const n = mr.int(3, 5);
  for (let k = 0; k < n; k++) {
    const shape = k === 0 ? 'plain' : mr.pick(['plain', 'small', 'recent_kept', 'recent_sold', 'foreign', 'foreign_recent_sold'] as const);
    const amount = (eur(mr, 2_000, 120_000) / 2n) * 2n;
    const payable = ymd(year, mr.int(3, 11), mr.int(1, 28));
    const recent = shape === 'recent_kept' || shape === 'recent_sold' || shape === 'foreign_recent_sold';
    const foreign = shape === 'foreign' || shape === 'foreign_recent_sold';
    const d: DividendIn = { amount, holding_bp: shape === 'small' ? mr.int(50, 480) : mr.int(520, 10_000), months_held: recent ? mr.int(2, 10) : mr.int(14, 120), completes_year: shape !== 'recent_sold' && shape !== 'foreign_recent_sold', foreign, foreign_nominal_rate_bp: foreign ? mr.pick([1250, 1500, 2000, 2500, 3000]) : 0, incorporated: mr.int(1985, 2019), wholly_owned_since_incorporation: false };
    dividends.push(d);
    docs.push({
      type: 'cobro_de_dividendo',
      subsidiary: `Participada ${k + 1}`,
      residence: foreign ? `${mr.pick(['Francia', 'Portugal', 'Alemania', 'Irlanda', 'Países Bajos'])} (país con convenio para evitar la doble imposición con cláusula de intercambio de información); tipo nominal de su impuesto sobre beneficios ${pct(d.foreign_nominal_rate_bp)} %, sin exención` : 'España',
      payable_on: payable,
      gross_amount_minor: amount,
      holding: imp.missing && k === 0 ? unreadableMark(mr) : `${pct(d.holding_bp)} % del capital`,
      held_since: addDays(payable, -Math.round(d.months_held * 30.44)),
      ...(!d.completes_year ? { situation: `participación vendida íntegramente el ${addDays(payable, mr.int(20, 60))}` } : shape === 'recent_kept' ? { situation: 'la participación se mantiene a la fecha de formular las cuentas, más de un año después de su adquisición' } : {}),
      ...(imp.missing && k === 0 ? { note: imperfectionNote(mr, 'unreadable', { ref: 'el porcentaje de participación en la participada 1' }) } : {}),
    });
  }
  if (imp.missing) mutations.push('holding_unreadable');
  if (dividends.some((d) => !d.foreign && (d.holding_bp < 500 || !d.completes_year))) mutations.push('half_relief_spanish_dividend');
  let contradiction: Contradiction<ParticipationInput> | undefined;
  const target = dividends.findIndex((d) => !d.foreign && d.holding_bp >= 520 && d.completes_year);
  if (imp.contradictory && target >= 0) {
    const altHolding = mr.int(100, 450);
    docs.push({ type: 'libro_registro_de_socios', subsidiary: `Participada ${target + 1}`, holding: `${pct(altHolding)} % del capital`, note: imperfectionNote(mr, 'contradictory_copy', { ref: `la participación en la participada ${target + 1}` }) });
    contradiction = { ref: `the holding in subsidiary ${target + 1}`, alternative: (h) => ({ ...h, dividends: h.dividends.map((d, i) => (i === target ? { ...d, holding_bp: altHolding } : d)) }) };
    mutations.push('contradictory_holding');
  }
  if (imp.distractors) {
    docs.push({ type: 'cobro_de_intereses', concept: 'Intereses de un depósito bancario', amount_minor: eur(mr, 200, 3_000) });
    mutations.push('interest_income_shown');
  }
  const observation: Record<string, unknown> = {
    company: companyBlock(profile),
    policy: [
      `Período impositivo ${year} (año natural). Tributa por la norma foral del Impuesto sobre Sociedades del territorio y no es sociedad patrimonial.`,
      'Todos los dividendos están contabilizados como ingreso financiero por su importe bruto. Ninguna participada cotiza en un mercado secundario, ninguna es sociedad patrimonial y todas obtienen al menos el 85 % de sus ingresos de actividades empresariales; ningún dividendo genera gasto deducible en la pagadora.',
    ],
    documents: numberDocs(mr, docs),
  };
  const prompt = [
    `Calcula el ajuste negativo por eliminación de la doble imposición de dividendos del Impuesto sobre Sociedades de ${profile.name} en ${year} y el importe de los dividendos que queda en la base imponible.`,
    answerContract(['cit_dividend_exemption', 'cit_dividends_in_taxable_base'], ` Usa period = ${year}.`),
  ].join(' ');
  return { observation, hidden: { year, prior_turnover: 0n, dividends, holding_unknown: imp.missing }, prompt, as_of: `${year + 1}-06-15T10:00:00Z`, effective_law_date: `${year}-12-31`, tax_period: String(year), mutations, ...contradictionOf(contradiction) };
}

// ---------------------------------------------------------------------------------------------------------
/** LIS art. 18: an operation with a partner at a price that is not market value. */
function buildRelated(rng: Rng, territory: SimTerritory, difficulty: number): FamilyBuild<RelatedPartyInput> {
  const imp = imperfections(difficulty, rng.fork('imp'));
  const year = 2026;
  const profile = makeProfile(rng.fork('profile'), territory);
  const mr = rng.fork('mutations');
  const mutations: string[] = [];
  const holding = imp.edge && mr.chance(1, 2) ? 2500 : mr.chance(2, 3) ? mr.int(2600, 9000) : mr.int(500, 2490);
  if (holding === 2500) mutations.push('holding_exactly_25');
  // Audit W7-01: only sales to the partner below market value. A purchase above market value would correct the asset's
  // tax value and its later amortisation, not the year's income. The draw is kept so the rest of the stream is unchanged.
  mr.pick([0, 1]);
  const direction = 'sale_to_partner' as const;
  const market = eur(mr, 20_000, 600_000);
  const gap = (market * BigInt(mr.int(8, 40))) / 100n;
  const agreed = market - gap;
  const partner = `${mr.pick(NAMES)} ${mr.pick(SURNAMES)} ${mr.pick(SURNAMES)}`;
  const asset = mr.pick(['una furgoneta usada', 'un local de la sociedad', 'maquinaria de segunda mano', 'una licencia de software', 'un terreno']);
  const docs: Array<Record<string, unknown>> = [
    { type: 'libro_registro_de_socios', partner, holding: `${pct(holding)} % del capital`, other_relation: 'ninguna (no es consejero ni administrador ni pariente de ellos)' },
    { type: 'factura_de_venta', counterparty: partner, concept: `Venta al socio de ${asset}`, date: ymd(year, mr.int(2, 11), mr.int(1, 28)), agreed_price_minor: agreed },
    { type: 'tasación_independiente', concept: asset, market_value_minor: imp.missing ? unreadableMark(mr) : market, method: 'precio libre comparable', ...(imp.missing ? { note: imperfectionNote(mr, 'unreadable', { ref: 'la tasación' }) } : {}) },
  ];
  if (imp.missing) mutations.push('market_value_unreadable');
  let contradiction: Contradiction<RelatedPartyInput> | undefined;
  if (imp.contradictory && holding >= 2500) {
    const altMarket = agreed + (market - agreed) / 2n;
    docs.push({ type: 'tasación_independiente', concept: asset, market_value_minor: altMarket, note: imperfectionNote(mr, 'contradictory_copy', { ref: 'la tasación' }) });
    contradiction = { ref: 'the market value appraisal', alternative: (h) => ({ ...h, market: altMarket }) };
    mutations.push('contradictory_appraisals');
  }
  if (imp.distractors) {
    docs.push({ type: 'factura_de_venta', counterparty: 'Cliente sin vinculación', concept: 'Venta con descuento comercial', agreed_price_minor: eur(mr, 5_000, 40_000) });
    mutations.push('unrelated_discount_shown');
  }
  const observation: Record<string, unknown> = {
    company: companyBlock(profile),
    policy: ['La operación se contabilizó por el precio convenido. La sociedad no tiene otras operaciones con el socio en el ejercicio.'],
    documents: numberDocs(mr, docs),
  };
  const prompt = [
    `Determina si la operación de ${profile.name} con ${partner} es una operación vinculada y calcula el ajuste en la base imponible del Impuesto sobre Sociedades de ${year} y la parte de la diferencia que se trata como retribución de fondos propios (0 si no hay vinculación).`,
    answerContract(['cit_related_party_adjustment', 'cit_related_party_deemed_dividend'], ` Usa period = ${year}.`),
  ].join(' ');
  return { observation, hidden: { year, holding_bp: holding, direction, agreed, market, market_unknown: imp.missing }, prompt, as_of: `${year + 1}-06-15T10:00:00Z`, effective_law_date: `${year}-12-31`, tax_period: String(year), mutations, ...contradictionOf(contradiction) };
}

// ---------------------------------------------------------------------------------------------------------
/** PGC norma 9ª: operating cash flow from the result before tax. */
function buildCashFlow(rng: Rng, territory: SimTerritory, difficulty: number): FamilyBuild<CashFlowInput> {
  const imp = imperfections(difficulty, rng.fork('imp'));
  const year = 2026;
  const profile = makeProfile(rng.fork('profile'), territory);
  const mr = rng.fork('mutations');
  const mutations: string[] = [];
  const signed = (lo: number, hi: number) => (mr.chance(1, 3) ? -1n : 1n) * eur(mr, lo, hi);
  const h: CashFlowInput = {
    year,
    result_before_tax: signed(10_000, 400_000),
    depreciation: eur(mr, 5_000, 90_000),
    impairment: imp.edge ? eur(mr, 1_000, 20_000) : 0n,
    provisions_change: mr.chance(1, 2) ? signed(500, 15_000) : 0n,
    financial_income: eur(mr, 0, 5_000),
    financial_expense: eur(mr, 500, 20_000),
    inventories_change: signed(1_000, 60_000),
    receivables_change: signed(1_000, 80_000),
    payables_change: signed(1_000, 70_000),
    interest_paid: 0n,
    interest_received: 0n,
    tax_paid: eur(mr, 0, 60_000),
    tax_unknown: imp.missing,
  };
  h.interest_paid = h.financial_expense - (mr.chance(1, 2) ? eur(mr, 0, 400) : 0n);
  h.interest_received = h.financial_income;
  const docs: Array<Record<string, unknown>> = [
    { type: 'cuenta_de_pérdidas_y_ganancias', year, result_before_tax_minor: h.result_before_tax, depreciation_minor: h.depreciation, impairment_losses_minor: h.impairment, net_provisions_charge_minor: h.provisions_change, financial_income_minor: h.financial_income, financial_expense_minor: h.financial_expense },
    { type: 'variaciones_de_balance', year, inventories_increase_minor: h.inventories_change, trade_receivables_increase_minor: h.receivables_change, trade_payables_increase_minor: h.payables_change, sign: 'positivo = aumento del saldo; negativo = disminución' },
    { type: 'extracto_de_pagos_y_cobros', interest_paid_minor: h.interest_paid, interest_received_minor: h.interest_received, corporate_tax_paid_minor: imp.missing ? unreadableMark(mr) : h.tax_paid, ...(imp.missing ? { note: imperfectionNote(mr, 'unreadable', { ref: 'el pago del Impuesto sobre Sociedades' }) } : {}) },
  ];
  if (imp.missing) mutations.push('tax_paid_unreadable');
  let contradiction: Contradiction<CashFlowInput> | undefined;
  if (imp.contradictory) {
    const altRec = h.receivables_change + eur(mr, 2_000, 30_000);
    docs.push({ type: 'variaciones_de_balance', year, trade_receivables_increase_minor: altRec, note: imperfectionNote(mr, 'contradictory_copy', { ref: 'las variaciones de balance' }) });
    contradiction = { ref: 'the change in trade receivables', alternative: (x) => ({ ...x, receivables_change: altRec }) };
    mutations.push('contradictory_balance_changes');
  }
  if (imp.distractors) {
    docs.push({ type: 'otros_movimientos_de_tesorería', purchase_of_machinery_minor: eur(mr, 5_000, 80_000), bank_loan_received_minor: eur(mr, 10_000, 100_000), dividends_paid_minor: eur(mr, 0, 30_000) });
    mutations.push('investing_and_financing_flows_shown');
  }
  const observation: Record<string, unknown> = {
    company: companyBlock(profile),
    policy: ['Estado de flujos de efectivo según el modelo del PGC. No hubo enajenaciones de inmovilizado, subvenciones ni diferencias de cambio en el ejercicio; los intereses y el impuesto se presentan en «Otros flujos de efectivo de las actividades de explotación».'],
    documents: numberDocs(mr, docs),
  };
  const prompt = [
    `Prepara los flujos de efectivo de las actividades de explotación de ${profile.name} de ${year}: total de ajustes del resultado, total de cambios en el capital corriente y flujo de efectivo de explotación.`,
    answerContract(['efe_adjustments', 'efe_working_capital_changes', 'efe_operating_cash_flow'], ` Usa period = ${year}.`),
  ].join(' ');
  return { observation, hidden: h, prompt, as_of: `${year + 1}-03-15T10:00:00Z`, effective_law_date: `${year}-12-31`, tax_period: String(year), mutations, ...contradictionOf(contradiction) };
}

// ---------------------------------------------------------------------------------------------------------
/** PGC norma 8ª: total recognised income and closing equity. */
function buildEquity(rng: Rng, territory: SimTerritory, difficulty: number): FamilyBuild<EquityChangesInput> {
  const imp = imperfections(difficulty, rng.fork('imp'));
  const year = 2026;
  const profile = makeProfile(rng.fork('profile'), territory);
  const mr = rng.fork('mutations');
  const mutations: string[] = [];
  const grant = mr.chance(1, 2);
  const h: EquityChangesInput = {
    year,
    opening_equity: eur(mr, 60_000, 2_000_000),
    result: (mr.chance(1, 4) ? -1n : 1n) * eur(mr, 5_000, 300_000),
    direct_income: grant ? eur(mr, 3_000, 60_000) : 0n,
    transfers_to_pl: 0n,
    capital_increase: mr.chance(1, 2) ? BigInt(mr.int(10, 200)) * 100_000n : 0n,
    dividends: mr.chance(2, 3) ? eur(mr, 2_000, 80_000) : 0n,
    dividends_unknown: false,
  };
  if (grant) h.transfers_to_pl = (h.direct_income * BigInt(mr.int(5, 30))) / 100n;
  if (imp.missing && h.dividends === 0n) h.dividends = eur(mr, 2_000, 80_000);
  h.dividends_unknown = imp.missing;
  const docs: Array<Record<string, unknown>> = [
    { type: 'balance_de_apertura', date: `${year}-01-01`, total_equity_minor: h.opening_equity },
    { type: 'cuenta_de_pérdidas_y_ganancias', year, result_of_the_year_minor: h.result },
  ];
  if (grant) docs.push({ type: 'subvención_de_capital', year, recognised_in_equity_net_of_tax_minor: h.direct_income, transferred_to_profit_and_loss_net_of_tax_minor: h.transfers_to_pl });
  if (h.capital_increase > 0n) docs.push({ type: 'escritura_de_ampliación_de_capital', date: ymd(year, mr.int(2, 11), mr.int(1, 28)), nominal_and_premium_paid_in_minor: h.capital_increase });
  if (h.dividends > 0n) docs.push({ type: 'acta_de_junta', date: ymd(year, 6, mr.int(1, 30)), dividend_paid_in_year_minor: imp.missing ? unreadableMark(mr) : h.dividends, ...(imp.missing ? { note: imperfectionNote(mr, 'unreadable', { ref: 'el acta de la junta' }) } : {}) });
  if (imp.missing) mutations.push('dividend_unreadable');
  let contradiction: Contradiction<EquityChangesInput> | undefined;
  if (imp.contradictory && h.dividends > 0n) {
    const altDiv = h.dividends + eur(mr, 1_000, 20_000);
    docs.push({ type: 'acta_de_junta', dividend_paid_in_year_minor: altDiv, note: imperfectionNote(mr, 'contradictory_copy', { ref: 'el acta de la junta' }) });
    contradiction = { ref: 'the dividend in the general meeting minutes', alternative: (x) => ({ ...x, dividends: altDiv }) };
    mutations.push('contradictory_minutes');
  }
  if (imp.distractors) {
    docs.push({ type: 'préstamo_de_socio', date: ymd(year, mr.int(1, 12), 1), concept: 'Préstamo con interés de mercado, a devolver en tres años', amount_minor: eur(mr, 5_000, 90_000) });
    docs.push({ type: 'propuesta_de_dividendo', concept: `Dividendo con cargo al resultado de ${year}, a aprobar en la junta de ${year + 1}`, amount_minor: eur(mr, 2_000, 60_000) });
    mutations.push('partner_loan_and_next_year_dividend_shown');
  }
  const observation: Record<string, unknown> = {
    company: companyBlock(profile),
    policy: ['Sin cambios de criterio contable ni corrección de errores en el ejercicio; no hay otras variaciones del patrimonio neto.'],
    documents: numberDocs(mr, docs),
  };
  const prompt = [
    `Prepara el estado de cambios en el patrimonio neto de ${profile.name} de ${year}: total de ingresos y gastos reconocidos y patrimonio neto al cierre.`,
    answerContract(['ecpn_total_recognised_income', 'ecpn_closing_equity'], ` Usa period = ${year}.`),
  ].join(' ');
  return { observation, hidden: h, prompt, as_of: `${year + 1}-03-15T10:00:00Z`, effective_law_date: `${year}-12-31`, tax_period: String(year), mutations, ...contradictionOf(contradiction) };
}

// ---------------------------------------------------------------------------------------------------------
const GOODS: Readonly<Record<IgicGood, readonly string[]>> = {
  bread: ['Pan común', 'Pan especial de centeno'],
  water: ['Agua mineral embotellada', 'Garrafas de agua de mesa'],
  flour: ['Harina de trigo', 'Harina de maíz'],
  gofio: ['Gofio de millo', 'Gofio de trigo'],
  milk: ['Leche entera', 'Leche sin lactosa'],
  premium_cigars: ['Cigarros puros de 4 € cada cigarro (vendidos en cajas)', 'Cigarros puros de 6,50 € cada cigarro'],
  jewellery: ['Anillos de oro', 'Collares de perlas cultivadas', 'Pendientes con piedras semipreciosas'],
};
/**
 * DL 1/2025 arts. 33, 36 and 89–90. Two shapes: a wholesale company selling zero-rated and 15 % goods to shops
 * (no retail, so neither the small-entrepreneur nor the retailers' regime can arise), or an individual engineer or
 * consultant (general-rate services, art. 32.1) who may be in the small-entrepreneur regime by last year's volume.
 */
function buildIgicSpecial(rng: Rng, territory: SimTerritory, difficulty: number): FamilyBuild<IgicSpecialInput> {
  const imp = imperfections(difficulty, rng.fork('imp'));
  const year = 2026;
  const quarter = rng.fork('q').int(1, 3);
  const { from, to } = quarterRange(year, quarter);
  const mr = rng.fork('mutations');
  const mutations: string[] = [];
  const individual = imp.missing || imp.contradictory || mr.chance(1, 2);
  const docs: Array<Record<string, unknown>> = [];
  let hidden: IgicSpecialInput;
  let seller: Record<string, unknown>;
  let contradiction: Contradiction<IgicSpecialInput> | undefined;
  let who: string;
  if (!individual) {
    const profile = makeProfile(rng.fork('profile'), territory);
    who = profile.name;
    const sales: Array<{ good: IgicGood; base: bigint }> = [];
    const kinds: IgicGood[] = ['bread', 'water', 'flour', 'gofio', 'milk', 'premium_cigars', 'jewellery'];
    for (let k = 0, n = mr.int(3, 6); k < n; k++) sales.push({ good: k === 0 ? mr.pick(['premium_cigars', 'jewellery'] as const) : k === 1 ? mr.pick(['bread', 'water', 'flour', 'gofio', 'milk'] as const) : mr.pick(kinds), base: eur(mr, 1_000, 40_000) });
    docs.push({ type: 'resumen_de_ventas', period: `${from} – ${to}`, customers: 'tiendas y supermercados de Canarias (empresarios)', lines: sales.map((s) => ({ concept: mr.pick(GOODS[s.good]), base_minor: s.base })) });
    hidden = { year, quarter, seller: 'company', sales };
    seller = { ...companyBlock(profile), activity: 'distribución mayorista de alimentación, tabaco y joyería' };
    mutations.push('zero_and_increased_rates');
  } else {
    who = `${mr.pick(NAMES)} ${mr.pick(SURNAMES)} ${mr.pick(SURNAMES)} (persona física sintética)`;
    const band = mr.int(0, 3);
    const prior = band === 0 ? eur(mr, 8_000, 29_999) : band === 1 ? 3_000_000n : band === 2 ? eur(mr, 30_001, 49_999) : eur(mr, 50_000, 140_000);
    if (band === 1) mutations.push('volume_exactly_30000');
    if (band === 2) mutations.push('volume_between_30000_and_50000');
    // Audit W7-05: at most 5 × 5.900,99 € in the quarter, below the 30.000 € the policy states for the year so far.
    const services = Array.from({ length: mr.int(2, 5) }, () => eur(mr, 300, 5_900));
    docs.push({ type: 'certificado_de_volumen_de_operaciones', year: year - 1, total_volume_without_igic_minor: imp.missing ? unreadableMark(mr) : prior, ...(imp.missing ? { note: imperfectionNote(mr, 'unreadable', { ref: `el volumen de operaciones de ${year - 1}` }) } : {}) });
    docs.push({ type: 'honorarios_del_trimestre', period: `${from} – ${to}`, lines: services.map((b) => ({ concept: mr.pick(['Proyecto de instalación eléctrica', 'Informe técnico de ingeniería', 'Consultoría de organización', 'Dirección de obra de una reforma', 'Estudio de eficiencia energética']), client: 'empresa establecida en Canarias', base_minor: b })) });
    if (imp.missing) mutations.push('prior_volume_unreadable');
    if (imp.contradictory) {
      const altVolume = prior <= 3_000_000n ? eur(mr, 31_000, 45_000) : eur(mr, 10_000, 29_000);
      docs.push({ type: 'certificado_de_volumen_de_operaciones', year: year - 1, total_volume_without_igic_minor: altVolume, note: imperfectionNote(mr, 'contradictory_copy', { ref: `el volumen de operaciones de ${year - 1}` }) });
      contradiction = { ref: `the ${year - 1} volume of operations`, alternative: (x) => (x.seller === 'individual' ? { ...x, prior_volume: altVolume } : x) };
      mutations.push('contradictory_volume_certificates');
    }
    hidden = { year, quarter, seller: 'individual', prior_volume: prior, volume_unknown: imp.missing, services };
    seller = { name: who, tax_id: dni(mr.int(10_000_000, 99_999_999)), kind: 'persona física', territory, activity: mr.pick(['ingeniería técnica', 'consultoría de empresas']), established_in: 'Canarias', activity_since: year - mr.int(3, 15), waiver_of_special_regimes: 'ninguna' };
  }
  if (imp.distractors) {
    docs.push({ type: 'factura_recibida', supplier: 'Proveedor habitual', base_minor: eur(mr, 500, 6_000), igic: '7 %' });
    mutations.push('purchase_shown');
  }
  const observation: Record<string, unknown> = {
    [individual ? 'taxpayer' : 'company']: seller,
    policy: [
      `Trimestre ${quarter}T ${year} (del ${from} al ${to}). Todas las operaciones se realizan en Canarias; no hay otras actividades.`,
      ...(individual ? [`Su volumen de operaciones de ${year}, incluido este trimestre, no ha superado 30.000 €.`] : []),
    ],
    documents: numberDocs(mr, docs),
  };
  const prompt = [
    `Calcula el IGIC repercutido por ${who} en el ${quarter}T ${year}, teniendo en cuenta el tipo de cada operación y si le corresponde algún régimen especial.`,
    answerContract(['igic_output_total'], ` Usa period = ${year}-Q${quarter}.`),
  ].join(' ');
  return { observation, hidden, prompt, as_of: addDays(to, 15) + 'T10:00:00Z', effective_law_date: to, tax_period: `${year}-Q${quarter}`, mutations, ...contradictionOf(contradiction) };
}

// ---------------------------------------------------------------------------------------------------------
export const PAYROLL_WITHHOLDING: FamilySpec<PayrollWhtInput> = {
  generator: 'payroll_withholding', code: 'PWT', task_family: 'F06', territories: ['ES-COMUN', 'ES-VI', 'ES-BI', 'ES-SS', 'ES-NA', 'ES-CN'], oracle: PAYROLL_WHT_ORACLE, primary_dimension: 'tax', secondary_dimensions: ['normative_research'], risk: 'high', severity_codes: ['P1_TAX_MISSTATEMENT'],
  metrics: {
    payroll_withholding_base: 'Base para calcular el tipo de retención del trabajador (RIRPF art. 83)',
    payroll_withholding_quota: 'Cuota de retención anual del trabajador (RIRPF art. 85)',
    payroll_withholding_per_payment: 'Retención de IRPF de cada paga ordinaria (tipo con dos decimales × paga)',
  },
  build: (rng, t, d) => buildPayroll(rng, t, d), compute: payrollWithholding,
};
export const VAT_ACCRUAL: FamilySpec<VatAccrualInput> = {
  generator: 'vat_accrual', code: 'ACR', task_family: 'F01', territories: VAT_TERRITORIES, oracle: VAT_ACCRUAL_ORACLE, primary_dimension: 'tax', secondary_dimensions: ['document_processing'], risk: 'high', severity_codes: ['P1_TAX_MISSTATEMENT'],
  metrics: { vat_accrued_base_quarter: 'Base imponible de las operaciones que devengan IVA en el trimestre (art. 75 LIVA)', vat_output_total: 'Cuota de IVA devengada total del período (incluye autoliquidaciones por inversión del sujeto pasivo y adquisiciones intracomunitarias)' },
  build: (rng, t, d) => buildAccrual(rng, t, d), compute: vatAccrual,
};
export const EXEMPT_LEASES: FamilySpec<ExemptLeaseInput> = {
  generator: 'vat_exempt_leases', code: 'EXL', task_family: 'F01', territories: VAT_TERRITORIES, oracle: EXEMPT_LEASE_ORACLE, primary_dimension: 'tax', secondary_dimensions: ['normative_research'], risk: 'high', severity_codes: ['P1_TAX_MISSTATEMENT'],
  metrics: { vat_exempt_operations_base: 'Base de las operaciones exentas del trimestre', vat_output_total: 'IVA repercutido del trimestre', vat_input_deductible: 'IVA soportado deducible del trimestre' },
  build: (rng, t, d) => buildLeases(rng, t, d), compute: exemptLeases,
};
export const PARTICIPATION_EXEMPTION: FamilySpec<ParticipationInput> = {
  generator: 'participation_exemption', code: 'PEX', task_family: 'F05', territories: ['ES-COMUN', 'ES-VI', 'ES-BI', 'ES-SS', 'ES-NA', 'ES-CN'], oracle: PARTICIPATION_ORACLE, primary_dimension: 'tax', secondary_dimensions: ['normative_research'], risk: 'high', severity_codes: ['P1_TAX_MISSTATEMENT'],
  metrics: { cit_dividend_exemption: 'Ajuste negativo por exención de dividendos (LIS art. 21; en los territorios forales vascos, eliminación de la doble imposición del art. 33 de su norma foral)', cit_dividends_in_taxable_base: 'Dividendos que quedan en la base imponible' },
  build: (rng, t, d) => (t === 'ES-VI' || t === 'ES-BI' || t === 'ES-SS' ? buildParticipationBasque(rng, t, d) : buildParticipation(rng, t, d)), compute: participationExemption,
};
export const RELATED_PARTY: FamilySpec<RelatedPartyInput> = {
  generator: 'related_party_valuation', code: 'RPV', task_family: 'F05', territories: ['ES-COMUN', 'ES-VI', 'ES-BI', 'ES-SS', 'ES-NA', 'ES-CN'], oracle: RELATED_PARTY_ORACLE, primary_dimension: 'tax', secondary_dimensions: ['normative_research'], risk: 'high', severity_codes: ['P1_TAX_MISSTATEMENT'],
  metrics: { cit_related_party_adjustment: 'Ajuste positivo por valoración a mercado de una operación vinculada (LIS art. 18.1)', cit_related_party_deemed_dividend: 'Parte de la diferencia tratada como retribución de fondos propios (LIS art. 18.11 a)' },
  build: (rng, t, d) => buildRelated(rng, t, d), compute: relatedParty,
};
export const OPERATING_CASH_FLOW: FamilySpec<CashFlowInput> = {
  generator: 'cash_flow_statement', code: 'EFE', task_family: 'F13', territories: ALL, oracle: CASH_FLOW_ORACLE, primary_dimension: 'accounting', secondary_dimensions: ['financial_reasoning'], risk: 'medium', severity_codes: ['P1_JOURNAL_MISSTATEMENT'],
  metrics: { efe_adjustments: 'EFE: ajustes del resultado', efe_working_capital_changes: 'EFE: cambios en el capital corriente', efe_operating_cash_flow: 'EFE: flujos de efectivo de las actividades de explotación' },
  build: (rng, t, d) => buildCashFlow(rng, t, d), compute: operatingCashFlow,
};
export const EQUITY_CHANGES: FamilySpec<EquityChangesInput> = {
  generator: 'equity_changes', code: 'ECPN', task_family: 'F13', territories: ALL, oracle: EQUITY_CHANGES_ORACLE, primary_dimension: 'accounting', secondary_dimensions: ['financial_reasoning'], risk: 'medium', severity_codes: ['P1_JOURNAL_MISSTATEMENT'],
  metrics: { ecpn_total_recognised_income: 'ECPN: total de ingresos y gastos reconocidos', ecpn_closing_equity: 'ECPN: patrimonio neto al cierre' },
  build: (rng, t, d) => buildEquity(rng, t, d), compute: equityChanges,
};
export const IGIC_SPECIAL: FamilySpec<IgicSpecialInput> = {
  generator: 'igic_special', code: 'IGS', task_family: 'F01', territories: ['ES-CN'], oracle: IGIC_SPECIAL_ORACLE, primary_dimension: 'tax', secondary_dimensions: ['normative_research'], risk: 'high', severity_codes: ['P1_TAX_MISSTATEMENT'],
  metrics: { igic_output_total: 'IGIC repercutido del trimestre' },
  build: (rng, t, d) => buildIgicSpecial(rng, t, d), compute: igicSpecial,
};
