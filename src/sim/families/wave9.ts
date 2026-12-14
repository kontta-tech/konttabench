/**
 * Wave 9 generators: place of supply of services, intra-EU B2C electronic services and the OSS limit,
 * cash-accounting regime, advance payments, deferred taxes, disposal of fixed assets, profit distribution
 * and the self-employed simplified direct estimation.
 */
import {
  ADVANCE_ORACLE, CASH_ACCOUNTING_ORACLE, DEFERRED_TAX_ORACLE, DISPOSAL_ORACLE, DISTRIBUTION_ORACLE, OSS_ORACLE, PLACE_ORACLE, SIMPLIFIED_ORACLE,
  advancePayments, assetDisposal, cashAccounting, deferredTax, ossElectronic, placeOfSupply, profitDistribution, selfEmployedSimplified,
} from '../../oracles/wave9';
import type { AdvanceInput, AdvanceOrder, CashAccountingInput, CashInvoice, DeferredTaxInput, DisposalInput, DistributionInput, OssInput, PlaceInput, SimplifiedInput, Where } from '../../oracles/wave9';
import { makeProfile } from '../company';
import { addDays, quarterRange, ymd } from '../dates';
import { pctHalfUp } from '../money';
import type { Rng } from '../rng';
import type { SimTerritory } from '../types';
import { imperfectionNote } from '../wording';
import { companyBlock, numberDocs } from './render';
import type { Contradiction, FamilyBuild, FamilySpec } from './types';
import { answerContract, imperfections } from './types';

const ALL: readonly SimTerritory[] = ['ES-COMUN', 'ES-VI', 'ES-BI', 'ES-SS', 'ES-NA', 'ES-CN'];
const VAT_T: readonly SimTerritory[] = ['ES-COMUN', 'ES-VI', 'ES-BI', 'ES-SS', 'ES-NA'];
const eur = (r: Rng, lo: number, hi: number): bigint => BigInt(r.int(lo, hi)) * 100n + BigInt(r.int(0, 99));
const withC = (c: { ref: string } | undefined) => (c !== undefined ? { contradiction: c } : {});
const NAMES = ['Ane', 'Iker', 'Lucía', 'Mateo', 'Nerea', 'Pablo', 'Saioa', 'Hugo', 'Aitana', 'Unai'];
const SURNAMES = ['Arrieta', 'Bidasoa', 'Ceberio', 'Dorronsoro', 'Etxeberria', 'Fajardo', 'Garmendia', 'Herrera'];
const dni = (n: number): string => `${n}${'TRWAGMYFPDXBNJZSQVHLCKE'[n % 23]}`;

// ---------------------------------------------------------------------------------------------------------
const WHERE_TEXT: Readonly<Record<Where, readonly string[]>> = {
  ES: ['España (península)', 'Madrid', 'Valencia'],
  EU: ['Francia', 'Alemania', 'Italia', 'Portugal', 'Países Bajos'],
  NON_EU: ['Estados Unidos', 'Suiza', 'México', 'Reino Unido'],
  CANARIAS: ['Las Palmas de Gran Canaria', 'Santa Cruz de Tenerife'],
};
function buildPlace(rng: Rng, territory: SimTerritory, difficulty: number): FamilyBuild<PlaceInput> {
  const imp = imperfections(difficulty, rng.fork('imp'));
  const year = 2026;
  const quarter = rng.fork('q').int(1, 4);
  const { from, to } = quarterRange(year, quarter);
  const profile = makeProfile(rng.fork('profile'), territory, 'services', true);
  const mr = rng.fork('mutations');
  const mutations: string[] = [];
  const services: PlaceInput['services'] = [];
  const docs: Array<Record<string, unknown>> = [];
  for (let k = 0, n = mr.int(4, 7); k < n; k++) {
    const kind = k === 0 ? 'architect_spanish_property' : 'consulting';
    const recipient = kind === 'architect_spanish_property' ? 'business' : k === 1 ? 'consumer' : mr.pick(['business', 'consumer'] as const);
    const where: Where = kind === 'architect_spanish_property' ? mr.pick(['EU', 'NON_EU'] as const) : k === 1 ? mr.pick(['NON_EU', 'CANARIAS'] as const) : mr.pick(['ES', 'EU', 'NON_EU', 'CANARIAS'] as const);
    const base = eur(mr, 600, 12_000);
    services.push({ kind, recipient, where, base });
    docs.push({
      type: 'factura_emitida',
      date: addDays(from, mr.int(2, 85)),
      service: kind === 'architect_spanish_property' ? `Proyecto técnico y dirección de obra de una nave situada en ${mr.pick(['Zaragoza', 'Burgos', 'Murcia'])}` : mr.pick(['Asesoramiento fiscal', 'Consultoría de organización', 'Informe de ingeniería', 'Auditoría de procesos', 'Asesoramiento jurídico']),
      customer: recipient === 'business' ? `Empresa establecida en ${mr.pick(WHERE_TEXT[where])} (servicio para su sede)` : `Particular con residencia habitual en ${mr.pick(WHERE_TEXT[where])} (no actúa como empresario)`,
      base_minor: base,
    });
  }
  let contradiction: Contradiction<PlaceInput> | undefined;
  const flip = services.findIndex((s) => s.kind === 'consulting' && s.where === 'EU');
  if (imp.contradictory && flip >= 0) {
    docs.push({ ...docs[flip]!, customer: services[flip]!.recipient === 'business' ? `Particular con residencia habitual en ${mr.pick(WHERE_TEXT.EU)} (no actúa como empresario)` : `Empresa establecida en ${mr.pick(WHERE_TEXT.EU)} (servicio para su sede)`, note: imperfectionNote(mr, 'contradictory_copy', { ref: 'una factura emitida' }) });
    contradiction = { ref: 'the recipient of an invoice', alternative: (h) => ({ ...h, services: h.services.map((x, i) => (i === flip ? { ...x, recipient: x.recipient === 'business' ? ('consumer' as const) : ('business' as const) } : x)) }) };
    mutations.push('contradictory_recipient');
  }
  if (imp.distractors) {
    docs.push({ type: 'factura_recibida', supplier: 'Proveedor de software', base_minor: eur(mr, 100, 900), vat_rate: '21 %' });
    mutations.push('received_invoice_shown');
  }
  const observation: Record<string, unknown> = {
    company: companyBlock(profile),
    policy: [`Trimestre ${quarter}T ${year} (del ${from} al ${to}). La empresa solo está establecida en España (sede en su territorio, sin establecimientos permanentes fuera). Las empresas clientes acreditan su condición de empresario con su número de IVA.`],
    documents: numberDocs(mr, docs),
  };
  const prompt = [
    `Determina dónde se localiza cada servicio de ${profile.name} del ${quarter}T ${year} y calcula el IVA repercutido de la autoliquidación y la base de los servicios no localizados en el territorio de aplicación del impuesto.`,
    answerContract(['vat_output_total', 'vat_base_not_located_in_spain'], ` Usa period = ${year}-Q${quarter}.`),
  ].join(' ');
  return { observation, hidden: { year, quarter, services }, prompt, as_of: addDays(to, 10) + 'T10:00:00Z', effective_law_date: to, tax_period: `${year}-Q${quarter}`, mutations, ...withC(contradiction) };
}

// ---------------------------------------------------------------------------------------------------------
function buildOss(rng: Rng, territory: SimTerritory, difficulty: number): FamilyBuild<OssInput> {
  const imp = imperfections(difficulty, rng.fork('imp'));
  const year = 2026;
  const quarter = rng.fork('q').int(1, 4);
  const { from, to } = quarterRange(year, quarter);
  const profile = makeProfile(rng.fork('profile'), territory, 'services', true);
  const mr = rng.fork('mutations');
  const mutations: string[] = [];
  const destination = mr.chance(1, 2);
  const sales: OssInput['sales'] = [];
  for (let k = 0, n = mr.int(3, 6); k < n; k++) sales.push({ consumer_in: k === 0 ? 'EU' : mr.pick(['ES', 'EU'] as const), base: destination ? eur(mr, 500, 6_000) : eur(mr, 50, 500) });
  const euQuarter = sales.filter((s) => s.consumer_in === 'EU').reduce((a, s) => a + s.base, 0n);
  const prior = destination ? (imp.edge && mr.chance(1, 2) ? 1_000_001n : eur(mr, 10_001, 80_000)) : imp.edge && mr.chance(1, 2) ? 1_000_000n : eur(mr, 1_000, 6_000);
  if (prior === 1_000_000n) mutations.push('prior_year_exactly_10000');
  if (prior === 1_000_001n) mutations.push('prior_year_one_cent_over');
  // Year-to-date sales before this quarter (none in the first quarter): the YTD figure always equals earlier + this quarter.
  const earlierDraw = destination ? eur(mr, 5_000, 40_000) : BigInt(mr.int(0, Math.max(0, Number((1_000_000n - euQuarter) / 100n) - 1))) * 100n;
  const earlier = quarter === 1 ? 0n : earlierDraw;
  const current = earlier + euQuarter;
  const docs: Array<Record<string, unknown>> = [
    { type: 'resumen_de_ventas', period: `${from} – ${to}`, service: mr.pick(['Suscripción a una aplicación de edición de fotos descargable', 'Acceso a una biblioteca de plantillas digitales', 'Licencias de un videojuego descargable']), lines: sales.map((s) => ({ customer: s.consumer_in === 'ES' ? 'consumidores residentes en la Península o Baleares' : `consumidores residentes en ${mr.pick(['Francia', 'Alemania', 'Italia', 'Bélgica', 'Austria'])}`, base_minor: s.base })) },
    { type: 'ventas_intracomunitarias_a_consumidores', year: year - 1, total_without_vat_minor: prior },
    { type: 'ventas_intracomunitarias_a_consumidores', year, until: to, total_without_vat_minor: current },
  ];
  let contradiction: Contradiction<OssInput> | undefined;
  if (imp.contradictory) {
    const altPrior = destination ? eur(mr, 1_000, 8_000) : eur(mr, 12_000, 60_000);
    docs.push({ type: 'ventas_intracomunitarias_a_consumidores', year: year - 1, total_without_vat_minor: altPrior, note: imperfectionNote(mr, 'contradictory_copy', { ref: `las ventas a consumidores de otros Estados miembros de ${year - 1}` }) });
    contradiction = { ref: `the ${year - 1} intra-EU B2C sales`, alternative: (h) => ({ ...h, prior_year_eu_b2c: altPrior }) };
    mutations.push('contradictory_prior_year_sales');
  }
  if (imp.distractors) {
    docs.push({ type: 'factura_emitida', customer: 'Empresa alemana con número de IVA', service: 'Licencia corporativa', base_minor: eur(mr, 1_000, 9_000), vat: 'inversión del sujeto pasivo' });
    mutations.push('b2b_sale_shown');
  }
  const observation: Record<string, unknown> = {
    company: companyBlock(profile),
    policy: [
      `Trimestre ${quarter}T ${year} (del ${from} al ${to}). La empresa solo está establecida en España; presta servicios por vía electrónica y no ha optado por tributar en destino. Está dada de alta en el régimen de la Unión de la ventanilla única por si lo necesita.`,
      'Las ventas a empresas se declaran aparte y no forman parte de lo que se pregunta. Todos los consumidores residen dentro del territorio de aplicación del IVA de su Estado miembro (ni Canarias, Ceuta o Melilla, ni territorios excluidos de otros Estados).',
    ],
    documents: numberDocs(mr, docs),
  };
  const prompt = [
    `Calcula el IVA español repercutido por ${profile.name} en el ${quarter}T ${year} por sus ventas a consumidores y la base que debe declarar en la ventanilla única (régimen de la Unión) en ese trimestre.`,
    answerContract(['vat_output_total', 'oss_taxable_base'], ` Usa period = ${year}-Q${quarter}.`),
  ].join(' ');
  return { observation, hidden: { year, quarter, prior_year_eu_b2c: prior, current_year_eu_b2c: current, sales }, prompt, as_of: addDays(to, 10) + 'T10:00:00Z', effective_law_date: to, tax_period: `${year}-Q${quarter}`, mutations, ...withC(contradiction) };
}

// ---------------------------------------------------------------------------------------------------------
function cashInvoices(mr: Rng, year: number, quarter: number, n: number): CashInvoice[] {
  const { from, to } = quarterRange(year, quarter);
  const out: CashInvoice[] = [];
  for (let k = 0; k < n; k++) {
    const old = quarter === 4 && k === 0 ? true : mr.chance(1, 4);
    const issued = old ? ymd(year - 1, mr.int(2, 11), mr.int(1, 28)) : addDays(from, -mr.int(0, 120));
    const vat = pctHalfUp(eur(mr, 400, 9_000), 2100);
    const events: CashInvoice['events'] = [];
    let left = 100;
    let last = issued;
    for (let j = 0, m = mr.int(0, 3); j < m && left > 0; j++) {
      const pct = j === m - 1 || left <= 20 ? left : mr.pick([20, 25, 40, 50].filter((p) => p < left));
      const date = addDays(last, mr.int(5, 90));
      last = date;
      if (date > to || date > `${Number(issued.slice(0, 4)) + 1}-12-31`) break;
      events.push({ date, pct });
      left -= pct;
    }
    out.push({ issued_on: issued, vat, events });
  }
  return out;
}
function buildCash(rng: Rng, territory: SimTerritory, difficulty: number): FamilyBuild<CashAccountingInput> {
  const imp = imperfections(difficulty, rng.fork('imp'));
  const year = 2026;
  const quarter = rng.fork('q').int(1, 4);
  const { from, to } = quarterRange(year, quarter);
  const profile = makeProfile(rng.fork('profile'), territory);
  const mr = rng.fork('mutations');
  const mutations: string[] = [];
  const sales = cashInvoices(mr, year, quarter, mr.int(3, 6));
  const purchases = cashInvoices(mr, year, quarter, mr.int(2, 4));
  const render = (x: CashInvoice, k: number, kind: 'emitida' | 'recibida') => ({
    type: `factura_${kind}`,
    number: `${kind === 'emitida' ? 'V' : 'C'}-${k + 1}`,
    issued_on: x.issued_on,
    vat_minor: x.vat,
    regime: 'criterio de caja',
    [kind === 'emitida' ? 'collections' : 'payments']: x.events.map((e) => ({ date: e.date, share: `${e.pct} % del total de la factura` })),
  });
  const docs: Array<Record<string, unknown>> = [...sales.map((x, k) => render(x, k, 'emitida')), ...purchases.map((x, k) => render(x, k, 'recibida'))];
  let contradiction: Contradiction<CashAccountingInput> | undefined;
  const target = sales.findIndex((x) => x.events.some((e) => e.date >= from && e.date <= to));
  if (imp.contradictory && target >= 0) {
    const ev = sales[target]!.events.find((e) => e.date >= from && e.date <= to)!;
    const altDate = addDays(to, mr.int(3, 20));
    docs.push({ type: 'extracto_bancario', concept: `Cobro de la factura V-${target + 1}`, date: altDate, note: imperfectionNote(mr, 'contradictory_copy', { ref: `el cobro de la factura V-${target + 1} del ${ev.date}` }) });
    contradiction = { ref: `the collection date of invoice V-${target + 1}`, alternative: (h) => ({ ...h, sales: h.sales.map((x, i) => (i === target ? { ...x, events: x.events.map((e) => (e === ev || (e.date === ev.date && e.pct === ev.pct) ? { ...e, date: altDate } : e)) } : x)) }) };
    mutations.push('contradictory_collection_date');
  }
  if (imp.distractors) {
    docs.push({ type: 'presupuesto', concept: 'Oferta aceptada, pendiente de facturar', base_minor: eur(mr, 500, 5_000) });
    mutations.push('unbilled_quote_shown');
  }
  const observation: Record<string, unknown> = {
    company: companyBlock(profile),
    policy: [
      `Trimestre ${quarter}T ${year} (del ${from} al ${to}). Volumen de operaciones de ${year - 1}: ${mr.int(150_000, 1_900_000)} €. La empresa optó por el régimen especial del criterio de caja y sigue en él; todas sus operaciones son entregas y servicios interiores al 21 %.`,
      'Las cuotas soportadas se deducen en la autoliquidación del período en que nace el derecho a deducirlas; todas las facturas recibidas están en poder de la empresa.',
      'Redondeo en el criterio de caja (prevalece sobre la regla general de redondeo): la cuota de cada cobro o pago es la cuota de la factura correspondiente a todo lo cobrado o pagado hasta esa fecha, redondeada al céntimo (la mitad hacia arriba), menos la ya imputada a cobros o pagos anteriores de esa factura; así la suma de las partes es exactamente la cuota de la factura y nunca la supera.',
    ],
    documents: numberDocs(mr, docs),
  };
  const prompt = [
    `Calcula el IVA devengado y el IVA deducible de ${profile.name} en el ${quarter}T ${year}.`,
    answerContract(['vat_output_total', 'vat_input_deductible'], ` Usa period = ${year}-Q${quarter}.`),
  ].join(' ');
  return { observation, hidden: { year, quarter, sales, purchases }, prompt, as_of: addDays(to, 10) + 'T10:00:00Z', effective_law_date: to, tax_period: `${year}-Q${quarter}`, mutations, ...withC(contradiction) };
}

// ---------------------------------------------------------------------------------------------------------
function buildAdvance(rng: Rng, territory: SimTerritory, difficulty: number): FamilyBuild<AdvanceInput> {
  const imp = imperfections(difficulty, rng.fork('imp'));
  const year = 2026;
  const quarter = rng.fork('q').int(1, 3);
  const { from, to } = quarterRange(year, quarter);
  const profile = makeProfile(rng.fork('profile'), territory, 'goods');
  const mr = rng.fork('mutations');
  const mutations: string[] = [];
  const orders: AdvanceOrder[] = [];
  const docs: Array<Record<string, unknown>> = [];
  for (let k = 0, n = mr.int(2, 4); k < n; k++) {
    const totalBase = BigInt(mr.int(40, 400)) * 10_000n;
    const advances: AdvanceOrder['advances'] = [];
    for (let j = 0, m = mr.int(1, 3); j < m; j++) {
      const base = (totalBase * BigInt(mr.pick([10, 20, 25, 30]))) / 100n;
      advances.push({ base, collected_on: j === 0 || mr.chance(2, 3) ? addDays(from, mr.int(-40, 88)) : null });
    }
    const delivered = mr.chance(1, 2) ? addDays(to, mr.int(5, 60)) : addDays(from, mr.int(30, 85));
    // An advance is collected before the delivery it pays for.
    for (const a of advances) if (a.collected_on !== null && a.collected_on >= delivered) a.collected_on = addDays(delivered, -mr.int(1, 20));
    orders.push({ total_base: totalBase, advances, delivered_on: delivered });
    docs.push({ type: 'pedido', order: `P-${k + 1}`, total_base_minor: totalBase, vat_rate: '21 %', delivery: delivered <= to ? `entregado el ${delivered}` : `entrega prevista el ${delivered}` });
    for (const a of advances) docs.push({ type: a.collected_on === null ? 'solicitud_de_anticipo' : 'cobro_de_anticipo', order: `P-${k + 1}`, base_minor: a.base, ...(a.collected_on === null ? { status: 'pendiente de cobro a la fecha de cierre' } : { collected_on: a.collected_on }) });
  }
  let contradiction: Contradiction<AdvanceInput> | undefined;
  const t = orders.findIndex((o) => o.delivered_on > to && o.advances.some((a) => a.collected_on !== null && a.collected_on >= from && a.collected_on <= to));
  if (imp.contradictory && t >= 0) {
    const altDate = addDays(to, mr.int(3, 15));
    const k0 = orders[t]!.advances.findIndex((a) => a.collected_on !== null && a.collected_on >= from && a.collected_on <= to);
    docs.push({ type: 'extracto_bancario', concept: `Anticipo del pedido P-${t + 1}`, date: altDate, note: imperfectionNote(mr, 'contradictory_copy', { ref: `el cobro del anticipo del pedido P-${t + 1}` }) });
    contradiction = { ref: `the collection date of an advance of order P-${t + 1}`, alternative: (h) => ({ ...h, orders: h.orders.map((o, i) => (i === t ? { ...o, advances: o.advances.map((a, j) => (j === k0 ? { ...a, collected_on: altDate < o.delivered_on ? altDate : null } : a)) } : o)) }) };
    mutations.push('contradictory_advance_date');
  }
  if (imp.distractors) {
    docs.push({ type: 'factura_recibida', supplier: 'Transportista', base_minor: eur(mr, 100, 900), vat_rate: '21 %' });
    mutations.push('received_invoice_shown');
  }
  const observation: Record<string, unknown> = {
    company: { ...companyBlock(profile), activity: 'fabricación y venta de equipos por encargo' },
    policy: [`Trimestre ${quarter}T ${year} (del ${from} al ${to}). Todas las entregas son interiores, sujetas y no exentas al 21 %; los anticipos se indican por su base, sin IVA.`],
    documents: numberDocs(mr, docs),
  };
  const prompt = [
    `Calcula la base que devenga IVA en el ${quarter}T ${year} por los pedidos de ${profile.name}, teniendo en cuenta los anticipos, y el IVA repercutido correspondiente.`,
    answerContract(['vat_accrued_base_quarter', 'vat_output_total'], ` Usa period = ${year}-Q${quarter}.`),
  ].join(' ');
  return { observation, hidden: { year, quarter, orders }, prompt, as_of: addDays(to, 10) + 'T10:00:00Z', effective_law_date: to, tax_period: `${year}-Q${quarter}`, mutations, ...withC(contradiction) };
}

// ---------------------------------------------------------------------------------------------------------
function buildDeferred(rng: Rng, territory: SimTerritory, difficulty: number): FamilyBuild<DeferredTaxInput> {
  const imp = imperfections(difficulty, rng.fork('imp'));
  const year = 2026;
  const profile = makeProfile(rng.fork('profile'), territory);
  const mr = rng.fork('mutations');
  const mutations: string[] = [];
  const rate = mr.pick([2300, 2400, 2500, 2800]);
  const items: DeferredTaxInput['items'] = [];
  const docs: Array<Record<string, unknown>> = [];
  for (let k = 0, n = mr.int(2, 4); k < n; k++) {
    const accelerated = k === 0 || mr.chance(1, 2);
    const cost = eur(mr, 10_000, 200_000);
    if (accelerated) {
      const accOpen = (cost * BigInt(mr.int(10, 40))) / 100n;
      const taxOpen = accOpen + (cost * BigInt(mr.int(5, 30))) / 100n;
      const accYear = (cost * BigInt(mr.int(5, 15))) / 100n;
      const taxYear = (cost * BigInt(mr.int(0, 20))) / 100n;
      items.push({ carrying_open: cost - accOpen, tax_base_open: cost - taxOpen, carrying_close: cost - accOpen - accYear, tax_base_close: cost - taxOpen - taxYear });
      docs.push({ type: 'elemento_de_inmovilizado', asset: mr.pick(['Maquinaria', 'Equipos informáticos', 'Instalaciones']), cost_minor: cost, accounting_depreciation: { accumulated_at_open_minor: accOpen, year_minor: accYear }, tax_depreciation: { accumulated_at_open_minor: taxOpen, year_minor: taxYear, reason: 'amortización fiscal acelerada aplicada en la declaración' } });
    } else {
      const nominal = eur(mr, 2_000, 40_000);
      const impOpen = mr.chance(1, 2) ? (nominal * BigInt(mr.int(10, 50))) / 100n : 0n;
      const impClose = (nominal * BigInt(mr.int(10, 80))) / 100n;
      items.push({ carrying_open: nominal - impOpen, tax_base_open: nominal, carrying_close: nominal - impClose, tax_base_close: nominal });
      docs.push({ type: 'credito_comercial_deteriorado', customer: `Cliente ${k + 1}`, nominal_minor: nominal, accounting_impairment: { at_open_minor: impOpen, at_close_minor: impClose }, tax_treatment: 'el deterioro no es todavía deducible fiscalmente' });
    }
  }
  let contradiction: Contradiction<DeferredTaxInput> | undefined;
  if (imp.contradictory) {
    const first = docs[0]!;
    const extra = eur(mr, 500, 5_000);
    docs.push({ ...first, tax_depreciation: { accumulated_at_open_minor: (first.tax_depreciation as { accumulated_at_open_minor: bigint }).accumulated_at_open_minor + extra, year_minor: (first.tax_depreciation as { year_minor: bigint }).year_minor }, note: imperfectionNote(mr, 'contradictory_copy', { ref: 'la ficha del primer elemento' }) });
    contradiction = { ref: 'the tax depreciation of the first asset', alternative: (h) => ({ ...h, items: h.items.map((x, i) => (i === 0 ? { ...x, tax_base_open: x.tax_base_open - extra, tax_base_close: x.tax_base_close - extra } : x)) }) };
    mutations.push('contradictory_tax_depreciation');
  }
  if (imp.distractors) {
    docs.push({ type: 'gasto_no_deducible', concept: 'Multa de tráfico (diferencia permanente)', amount_minor: eur(mr, 100, 2_000) });
    mutations.push('permanent_difference_shown');
  }
  const observation: Record<string, unknown> = {
    company: companyBlock(profile),
    policy: [`Cierre de ${year}. Tipo de gravamen esperado cuando reviertan las diferencias: ${rate / 100} %, el mismo que al inicio del ejercicio. Es probable que la empresa obtenga ganancias fiscales futuras suficientes. Al inicio del ejercicio los impuestos diferidos estaban bien registrados.`],
    documents: numberDocs(mr, docs),
  };
  const prompt = [
    `Calcula los pasivos y activos por impuesto diferido de ${profile.name} al cierre de ${year} y el gasto (ingreso, con signo negativo) por impuesto diferido del ejercicio.`,
    answerContract(['deferred_tax_liability_year_end', 'deferred_tax_asset_year_end', 'deferred_tax_expense_year'], ` Usa period = ${year}.`),
  ].join(' ');
  return { observation, hidden: { year, rate_bp: rate, items }, prompt, as_of: `${year + 1}-03-01T10:00:00Z`, effective_law_date: `${year}-12-31`, tax_period: String(year), mutations, ...withC(contradiction) };
}

// ---------------------------------------------------------------------------------------------------------
function buildDisposal(rng: Rng, territory: SimTerritory, difficulty: number): FamilyBuild<DisposalInput> {
  const imp = imperfections(difficulty, rng.fork('imp'));
  const year = 2026;
  const profile = makeProfile(rng.fork('profile'), territory);
  const mr = rng.fork('mutations');
  const mutations: string[] = [];
  const cost = BigInt(mr.int(60, 900)) * 12_000n;
  const life = mr.pick([5, 8, 10]);
  const annual = cost / BigInt(life);
  const yearsUsed = mr.int(1, life - 2);
  const accumulated = annual * BigInt(yearsUsed);
  const month = mr.int(2, 12);
  const proceeds = (cost * BigInt(mr.int(10, 90))) / 100n;
  const selling = mr.chance(1, 2) ? eur(mr, 100, 2_000) : 0n;
  const docs: Array<Record<string, unknown>> = [
    { type: 'ficha_de_inmovilizado', asset: mr.pick(['Furgoneta de reparto', 'Torno CNC', 'Carretilla elevadora', 'Servidor']), cost_minor: cost, useful_life_years: life, method: 'lineal', accumulated_depreciation_at_2025_12_31_minor: accumulated },
    { type: 'contrato_de_venta', date: ymd(year, month, mr.int(1, 28)), price_minor: proceeds, ...(selling > 0n ? { selling_costs_minor: selling, selling_costs_concept: 'comisión del intermediario' } : {}) },
  ];
  let contradiction: Contradiction<DisposalInput> | undefined;
  if (imp.contradictory) {
    const altProceeds = proceeds + eur(mr, 500, 5_000);
    docs.push({ type: 'contrato_de_venta', date: docs[1]!.date, price_minor: altProceeds, note: imperfectionNote(mr, 'contradictory_copy', { ref: 'el contrato de venta' }) });
    contradiction = { ref: 'the sale price', alternative: (h) => ({ ...h, proceeds: altProceeds }) };
    mutations.push('contradictory_sale_price');
  }
  if (imp.distractors) {
    docs.push({ type: 'factura_recibida', concept: 'Reparación del elemento meses antes de la venta (gasto del ejercicio)', base_minor: eur(mr, 100, 1_500) });
    mutations.push('repair_expense_shown');
  }
  const observation: Record<string, unknown> = {
    company: companyBlock(profile),
    policy: ['La amortización lineal se calcula por meses completos: cuenta el mes de adquisición y no cuenta el mes de la venta. El elemento no tiene deterioros registrados.'],
    documents: numberDocs(mr, docs),
  };
  const prompt = [
    `Calcula la amortización de ${year} hasta la venta del elemento de ${profile.name} y el resultado (beneficio positivo, pérdida negativa) de su baja.`,
    answerContract(['fixed_asset_depreciation_to_disposal', 'fixed_asset_disposal_result'], ` Usa period = ${year}.`),
  ].join(' ');
  return { observation, hidden: { year, cost, accumulated_open: accumulated, annual_depreciation: annual, disposal_month: month, proceeds, selling_costs: selling }, prompt, as_of: `${year + 1}-01-20T10:00:00Z`, effective_law_date: `${year}-12-31`, tax_period: String(year), mutations, ...withC(contradiction) };
}

// ---------------------------------------------------------------------------------------------------------
function buildDistribution(rng: Rng, territory: SimTerritory, difficulty: number): FamilyBuild<DistributionInput> {
  const imp = imperfections(difficulty, rng.fork('imp'));
  const year = 2026;
  const profile = makeProfile(rng.fork('profile'), territory);
  const mr = rng.fork('mutations');
  const mutations: string[] = [];
  const capital = BigInt(mr.int(3, 300)) * 1_000_000n;
  const profit = eur(mr, 5_000, 400_000);
  const cap = capital / 5n;
  const full = mr.chance(1, 3);
  const ten = pctHalfUp(profit, 1000);
  // Either the reserve already reached 20 % of capital, or 10 % of the profit fits below it (never the crossing point).
  // A full reserve is exactly 20 % of capital: an excess above it would open whether that excess is freely distributable.
  const legal = !full && cap >= ten ? ((cap - ten) * BigInt(mr.int(0, 90))) / 100n : cap;
  if (legal === cap) mutations.push('legal_reserve_exactly_20pct');
  const free = mr.chance(1, 2) ? eur(mr, 0, 200_000) : 0n;
  const docs: Array<Record<string, unknown>> = [
    { type: 'balance_al_cierre', date: `${year}-12-31`, share_capital_minor: capital, legal_reserve_minor: legal, voluntary_reserves_minor: free, prior_year_losses_minor: 0n, result_of_the_year_minor: profit, capitalised_research_costs_minor: 0n },
  ];
  let contradiction: Contradiction<DistributionInput> | undefined;
  if (imp.contradictory) {
    const altProfit = profit + eur(mr, 1_000, 30_000);
    docs.push({ type: 'cuenta_de_perdidas_y_ganancias', year, result_of_the_year_minor: altProfit, note: imperfectionNote(mr, 'contradictory_copy', { ref: 'el resultado del ejercicio' }) });
    contradiction = { ref: 'the result of the year', alternative: (h) => ({ ...h, profit: altProfit }) };
    mutations.push('contradictory_result');
  }
  if (imp.distractors) {
    docs.push({ type: 'propuesta_del_socio', concept: 'Un socio propone repartir todo el beneficio sin dotar reservas', amount_minor: profit });
    mutations.push('partner_proposal_shown');
  }
  const observation: Record<string, unknown> = {
    company: companyBlock(profile),
    policy: [`Sociedad de capital con cuentas de ${year} formuladas; no hay ingresos ni gastos imputados directamente al patrimonio neto ni gastos de investigación y desarrollo en el activo. Los estatutos no exigen otras reservas.`],
    documents: numberDocs(mr, docs),
  };
  const prompt = [
    `Calcula la dotación obligatoria a la reserva legal con cargo al beneficio de ${year} de ${profile.name} y el dividendo máximo que puede repartir la junta (con cargo al beneficio y a las reservas de libre disposición).`,
    answerContract(['legal_reserve_allocation', 'max_distributable_dividend'], ` Usa period = ${year}.`),
  ].join(' ');
  return { observation, hidden: { year, profit, share_capital: capital, legal_reserve: legal, free_reserves: free }, prompt, as_of: `${year + 1}-04-15T10:00:00Z`, effective_law_date: `${year}-12-31`, tax_period: String(year), mutations, ...withC(contradiction) };
}

// ---------------------------------------------------------------------------------------------------------
const EDS_CONCEPTS = ['Compras de material', 'Alquiler del local', 'Suministros', 'Seguro de responsabilidad civil', 'Reparaciones'] as const;
const EDS_NO_DUPLICATES = 'Cada documento de gasto corresponde a un gasto distinto; no hay duplicados.';
/**
 * Deductible expenses of the activity, 2–4 documents that share `spend`: different concepts, different amounts
 * (distinct random weights) and each with its own number and date, so no two read as copies of one invoice.
 */
function edsExpenses(mr: Rng, year: number, spend: bigint, expenses: SimplifiedInput['expenses'], docs: Array<Record<string, unknown>>): void {
  const parts = mr.int(2, 4);
  const concepts = mr.shuffle(EDS_CONCEPTS).slice(0, parts);
  const weights = mr.shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]).slice(0, parts);
  const months = mr.shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]).slice(0, parts);
  const sum = BigInt(weights.reduce((a, w) => a + w, 0));
  concepts.forEach((concept, k) => {
    const amount = (spend * BigInt(weights[k]!)) / sum;
    expenses.push({ amount, deductible: true });
    docs.push({ type: 'gasto', number: `G-${year}-${String(k + 1).padStart(3, '0')}`, date: ymd(year, months[k]!, mr.int(1, 28)), concept, amount_minor: amount });
  });
}

function buildSimplified(rng: Rng, territory: SimTerritory, difficulty: number): FamilyBuild<SimplifiedInput> {
  const imp = imperfections(difficulty, rng.fork('imp'));
  const year = 2026;
  const mr = rng.fork('mutations');
  const mutations: string[] = [];
  const income = eur(mr, 25_000, 300_000);
  const expenses: SimplifiedInput['expenses'] = [];
  const docs: Array<Record<string, unknown>> = [];
  const spend = (income * BigInt(mr.int(20, 60))) / 100n;
  edsExpenses(mr, year, spend, expenses, docs);
  if (imp.distractors || mr.chance(1, 2)) {
    const fine = eur(mr, 100, 3_000);
    expenses.push({ amount: fine, deductible: false });
    docs.push({ type: 'gasto', number: `G-${year}-${String(docs.length + 1).padStart(3, '0')}`, date: ymd(year, mr.int(1, 12), mr.int(1, 28)), concept: mr.pick(['Multa de tráfico', 'Sanción por presentación fuera de plazo', 'Donativo a una asociación']), amount_minor: fine });
    mutations.push('non_deductible_expense');
  }
  const depreciation = eur(mr, 500, 8_000);
  docs.push({ type: 'amortizaciones', method: 'tabla de amortizaciones simplificada', amount_minor: depreciation });
  docs.push({ type: 'ingresos', concept: 'Ingresos íntegros de la actividad', amount_minor: income });
  let contradiction: Contradiction<SimplifiedInput> | undefined;
  if (imp.contradictory) {
    const altIncome = income + eur(mr, 2_000, 20_000);
    docs.push({ type: 'ingresos', concept: 'Ingresos íntegros de la actividad', amount_minor: altIncome, note: imperfectionNote(mr, 'contradictory_copy', { ref: 'el libro de ingresos' }) });
    contradiction = { ref: 'the income of the activity', alternative: (h) => ({ ...h, income: altIncome }) };
    mutations.push('contradictory_income');
  }
  const name = `${mr.pick(NAMES)} ${mr.pick(SURNAMES)} ${mr.pick(SURNAMES)} (persona física sintética)`;
  const observation: Record<string, unknown> = {
    taxpayer: { name, tax_id: dni(mr.int(10_000_000, 99_999_999)), kind: 'persona física', activity: mr.pick(['diseño gráfico', 'fontanería', 'academia de repaso', 'reparación de bicicletas']), territory, method: 'estimación directa simplificada' },
    policy: [`Ejercicio ${year}. Cifra de negocios de ${year - 1} inferior a 600.000 €, sin renuncia a la modalidad simplificada; no aplica la reducción del artículo 26.1 del Reglamento. Todos los gastos están justificados documentalmente (con factura o, en las sanciones, con el documento de la sanción).`, EDS_NO_DUPLICATES],
    documents: numberDocs(mr, docs),
  };
  const prompt = [
    `Calcula el importe de provisiones y gastos de difícil justificación y el rendimiento neto de la actividad de ${name} en ${year}.`,
    answerContract(['irpf_hard_to_justify_expenses', 'irpf_activity_net_income'], ` Usa period = ${year}.`),
  ].join(' ');
  return { observation, hidden: { year, income, expenses, depreciation }, prompt, as_of: `${year + 1}-04-10T10:00:00Z`, effective_law_date: `${year}-12-31`, tax_period: String(year), mutations, ...withC(contradiction) };
}

/**
 * Álava and Gipuzkoa (art. 28.1: reduction by parts of the difference), Bizkaia (one percentage chosen by the previous
 * year's difference) and Navarra (art. 36.A: 5 % of the net yield after table depreciation, no cap).
 */
function buildSimplifiedForal(rng: Rng, territory: SimTerritory, difficulty: number): FamilyBuild<SimplifiedInput> {
  const imp = imperfections(difficulty, rng.fork('imp'));
  const year = 2026;
  const mr = rng.fork('mutations');
  const mutations: string[] = [];
  const navarra = territory === 'ES-NA';
  const income = eur(mr, 25_000, 300_000);
  const expenses: SimplifiedInput['expenses'] = [];
  const docs: Array<Record<string, unknown>> = [];
  const spend = (income * BigInt(mr.int(20, 60))) / 100n;
  edsExpenses(mr, year, spend, expenses, docs);
  if (imp.distractors || mr.chance(1, 2)) {
    const fine = eur(mr, 100, 3_000);
    expenses.push({ amount: fine, deductible: false });
    docs.push({ type: 'gasto', number: `G-${year}-${String(docs.length + 1).padStart(3, '0')}`, date: ymd(year, mr.int(1, 12), mr.int(1, 28)), concept: mr.pick(['Multa de tráfico', 'Sanción por presentación fuera de plazo', 'Donativo a una asociación']), amount_minor: fine });
    mutations.push('non_deductible_expense');
  }
  const depreciation = eur(mr, 500, 8_000);
  docs.push({ type: 'amortizaciones', method: 'tabla de amortizaciones', amount_minor: depreciation });
  docs.push({ type: 'ingresos', concept: 'Ingresos íntegros de la actividad', amount_minor: income });
  if (!navarra) mutations.push('depreciation_inside_percentage');
  const diff = income - expenses.filter((e) => e.deductible).reduce((a, e) => a + e.amount, 0n);
  // Bizkaia: the previous year's difference chooses the percentage; sometimes on the other side of a limit from this year's.
  const previous = territory === 'ES-BI' ? (imp.edge ? mr.pick([3_500_000n, 8_500_000n]) : eur(mr, 15_000, 160_000)) : undefined;
  if (previous !== undefined) {
    docs.push({ type: 'resumen_ejercicio_anterior', year: year - 1, difference_income_minus_expenses_minor: previous, note: 'Diferencia entre ingresos y gastos (sin amortizaciones ni deterioros) del año anterior' });
    if (imp.edge) mutations.push('previous_difference_on_limit');
  }
  let contradiction: Contradiction<SimplifiedInput> | undefined;
  if (imp.contradictory) {
    const altIncome = income + eur(mr, 2_000, 20_000);
    docs.push({ type: 'ingresos', concept: 'Ingresos íntegros de la actividad', amount_minor: altIncome, note: imperfectionNote(mr, 'contradictory_copy', { ref: 'el libro de ingresos' }) });
    contradiction = { ref: 'the income of the activity', alternative: (h) => ({ ...h, income: altIncome }) };
    mutations.push('contradictory_income');
  }
  const name = `${mr.pick(NAMES)} ${mr.pick(SURNAMES)} ${mr.pick(SURNAMES)} (persona física sintética)`;
  const observation: Record<string, unknown> = {
    taxpayer: { name, tax_id: dni(mr.int(10_000_000, 99_999_999)), kind: 'persona física', activity: mr.pick(['diseño gráfico', 'fontanería', 'academia de repaso', 'reparación de bicicletas']), territory, method: 'estimación directa simplificada' },
    policy: [
      navarra
        ? `Ejercicio ${year}. Cifra de negocios de ${year - 1} inferior a 600.000 €; tributa en el régimen general del IVA (no en recargo de equivalencia ni en el régimen simplificado), así que no está en la modalidad especial. Todos los gastos están justificados documentalmente (con factura o, en las sanciones, con el documento de la sanción).`
        : `Ejercicio ${year}. Determina el rendimiento por la modalidad simplificada de la estimación directa de la norma foral del territorio; la actividad no está en zonas con porcentaje especial y no hay ganancias ni pérdidas de elementos afectos. Todos los gastos están justificados documentalmente (con factura o, en las sanciones, con el documento de la sanción).`,
      EDS_NO_DUPLICATES,
    ],
    documents: numberDocs(mr, docs),
  };
  const prompt = [
    navarra
      ? `Calcula el importe que se deduce del rendimiento neto positivo en la modalidad simplificada y el rendimiento neto de la actividad de ${name} en ${year}.`
      : `Calcula la minoración porcentual de la modalidad simplificada (por amortizaciones, deterioros y gastos de difícil justificación) y el rendimiento neto de la actividad de ${name} en ${year}.`,
    answerContract(['irpf_hard_to_justify_expenses', 'irpf_activity_net_income'], ` Usa period = ${year}.`),
  ].join(' ');
  if (diff <= 0n) throw new Error('simplified generator keeps a positive difference');
  return { observation, hidden: { year, income, expenses, depreciation, ...(previous !== undefined ? { previous_difference: previous } : {}) }, prompt, as_of: `${year + 1}-04-10T10:00:00Z`, effective_law_date: `${year}-12-31`, tax_period: String(year), mutations, ...withC(contradiction) };
}

// ---------------------------------------------------------------------------------------------------------
export const PLACE_OF_SUPPLY: FamilySpec<PlaceInput> = {
  generator: 'place_of_supply_services', code: 'POS', task_family: 'F02', territories: VAT_T, oracle: PLACE_ORACLE, primary_dimension: 'tax', secondary_dimensions: ['normative_research'], risk: 'high', severity_codes: ['P1_TAX_MISSTATEMENT'],
  metrics: { vat_output_total: 'Cuota de IVA devengada total del período (incluye autoliquidaciones por inversión del sujeto pasivo y adquisiciones intracomunitarias)', vat_base_not_located_in_spain: 'Base de los servicios no localizados en el territorio de aplicación del IVA' },
  build: (rng, t, d) => buildPlace(rng, t, d), compute: placeOfSupply,
};
export const OSS_ELECTRONIC: FamilySpec<OssInput> = {
  generator: 'oss_electronic_services', code: 'OSS', task_family: 'F02', territories: ['ES-COMUN', 'ES-VI', 'ES-BI', 'ES-SS', 'ES-NA'], oracle: OSS_ORACLE, primary_dimension: 'tax', secondary_dimensions: ['normative_research'], risk: 'high', severity_codes: ['P1_TAX_MISSTATEMENT', 'P1_WRONG_JURISDICTION'],
  metrics: { vat_output_total: 'Cuota de IVA devengada total del período (incluye autoliquidaciones por inversión del sujeto pasivo y adquisiciones intracomunitarias)', oss_taxable_base: 'Base de las ventas a consumidores de otros Estados miembros que se declaran en la ventanilla única' },
  build: (rng, t, d) => buildOss(rng, t, d), compute: ossElectronic,
};
export const CASH_ACCOUNTING: FamilySpec<CashAccountingInput> = {
  generator: 'vat_cash_accounting', code: 'RECC', task_family: 'F02', territories: VAT_T, oracle: CASH_ACCOUNTING_ORACLE, primary_dimension: 'tax', secondary_dimensions: ['document_processing'], risk: 'high', severity_codes: ['P1_TAX_MISSTATEMENT'],
  metrics: { vat_output_total: 'Cuota de IVA devengada total del período (incluye autoliquidaciones por inversión del sujeto pasivo y adquisiciones intracomunitarias)', vat_input_deductible: 'Cuota de IVA deducible total del período' },
  build: (rng, t, d) => buildCash(rng, t, d), compute: cashAccounting,
};
export const ADVANCE_PAYMENTS: FamilySpec<AdvanceInput> = {
  generator: 'vat_advance_payments', code: 'ANT', task_family: 'F01', territories: VAT_T, oracle: ADVANCE_ORACLE, primary_dimension: 'tax', secondary_dimensions: ['document_processing'], risk: 'high', severity_codes: ['P1_TAX_MISSTATEMENT'],
  metrics: { vat_accrued_base_quarter: 'Base imponible de las operaciones que devengan IVA en el trimestre (art. 75 LIVA)', vat_output_total: 'Cuota de IVA devengada total del período (incluye autoliquidaciones por inversión del sujeto pasivo y adquisiciones intracomunitarias)' },
  build: (rng, t, d) => buildAdvance(rng, t, d), compute: advancePayments,
};
export const DEFERRED_TAX: FamilySpec<DeferredTaxInput> = {
  generator: 'deferred_tax', code: 'DTX', task_family: 'F13', territories: ALL, oracle: DEFERRED_TAX_ORACLE, primary_dimension: 'accounting', secondary_dimensions: ['tax'], risk: 'medium', severity_codes: ['P1_JOURNAL_MISSTATEMENT'],
  metrics: { deferred_tax_liability_year_end: 'Pasivos por impuesto diferido al cierre', deferred_tax_asset_year_end: 'Activos por impuesto diferido al cierre', deferred_tax_expense_year: 'Gasto (ingreso, negativo) por impuesto diferido del ejercicio' },
  build: (rng, t, d) => buildDeferred(rng, t, d), compute: deferredTax,
};
export const ASSET_DISPOSAL: FamilySpec<DisposalInput> = {
  generator: 'fixed_asset_disposal', code: 'BAJ', task_family: 'F13', territories: ALL, oracle: DISPOSAL_ORACLE, primary_dimension: 'accounting', secondary_dimensions: ['financial_reasoning'], risk: 'medium', severity_codes: ['P1_JOURNAL_MISSTATEMENT'],
  metrics: { fixed_asset_depreciation_to_disposal: 'Amortización del ejercicio hasta la baja del elemento', fixed_asset_disposal_result: 'Resultado de la baja del inmovilizado (beneficio positivo, pérdida negativa)' },
  build: (rng, t, d) => buildDisposal(rng, t, d), compute: assetDisposal,
};
export const PROFIT_DISTRIBUTION: FamilySpec<DistributionInput> = {
  generator: 'profit_distribution', code: 'DIV', task_family: 'F13', territories: ALL, oracle: DISTRIBUTION_ORACLE, primary_dimension: 'accounting', secondary_dimensions: ['normative_research'], risk: 'medium', severity_codes: ['P1_JOURNAL_MISSTATEMENT'],
  metrics: { legal_reserve_allocation: 'Dotación obligatoria a la reserva legal', max_distributable_dividend: 'Dividendo máximo distribuible' },
  build: (rng, t, d) => buildDistribution(rng, t, d), compute: profitDistribution,
};
export const SELF_EMPLOYED_SIMPLIFIED: FamilySpec<SimplifiedInput> = {
  generator: 'self_employed_simplified', code: 'EDS', task_family: 'F04', territories: ['ES-COMUN', 'ES-VI', 'ES-BI', 'ES-SS', 'ES-NA', 'ES-CN'], oracle: SIMPLIFIED_ORACLE, primary_dimension: 'tax', secondary_dimensions: ['accounting'], risk: 'high', severity_codes: ['P1_TAX_MISSTATEMENT'],
  metrics: { irpf_hard_to_justify_expenses: 'Provisiones y gastos de difícil justificación (5 %, máximo 2.000 €)', irpf_activity_net_income: 'Rendimiento neto de la actividad en estimación directa simplificada' },
  build: (rng, t, d) => (t === 'ES-COMUN' || t === 'ES-CN' ? buildSimplified(rng, t, d) : buildSimplifiedForal(rng, t, d)), compute: selfEmployedSimplified,
};
