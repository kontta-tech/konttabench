import { addDays, daysBetween, daysInMonth, ymd } from './dates';
import { divHalfUp, pctHalfUp } from './money';
import { companyCif, euVatId } from './nif';
import type { Rng } from './rng';
import type { RulePack } from './rules/types';
import type { Asset, CompanyProfile, CompanyYear, Invoice, InvoiceLine, Loan, LoanInstalment, Party, PartyRole, PayrollMonth, Prepayment, SimTerritory, TaxKey } from './types';

/** Generator version: bump whenever any draw or rule changes (every instance changes with it). */
export const SIM_GENERATOR = { id: 'konttabench-sim', version: 16 } as const;

export interface YearOptions {
  /** Intra-EU customers and suppliers (never in Canarias). */
  euOps?: boolean;
  /** Exports to non-EU customers (goods companies only, never in Canarias). */
  exports?: boolean;
  /** Professionals invoicing with IRPF withholding (only if the pack has the professional rate). */
  professionals?: boolean;
  /** A landlord invoicing monthly rent with withholding (only if the pack has the rent rate). */
  rent?: boolean;
  /** An insurer invoice (exempt), VAT territories only. */
  insurance?: boolean;
  /** Months (1..12) with invoices. Default: all. */
  months?: number[];
  /** Restrict the activity kind. */
  activityKind?: 'services' | 'goods';
  /** Only activities whose sales are taxed at the general rate. */
  generalRateOnly?: boolean;
}

const ACTIVITIES: ReadonlyArray<{ name: string; kind: 'services' | 'goods'; rates: Array<'general' | 'reduced' | 'super_reduced'> }> = [
  { name: 'consultoría informática', kind: 'services', rates: ['general'] },
  { name: 'ingeniería y proyectos', kind: 'services', rates: ['general'] },
  { name: 'restaurante y catering', kind: 'services', rates: ['reduced'] },
  { name: 'distribución de material de oficina', kind: 'goods', rates: ['general'] },
  { name: 'editorial (libros)', kind: 'goods', rates: ['super_reduced'] },
];

const NAME_A = ['Ondarra', 'Belar', 'Itsaso', 'Mendiko', 'Arenal', 'Brezo', 'Cierzo', 'Atlántida', 'Teide', 'Garoé', 'Roble', 'Lizar', 'Vega', 'Salinas', 'Sabina', 'Alisio', 'Tamarán', 'Erreka', 'Haritz', 'Montaña'];
const NAME_B = ['Soluciones', 'Servicios', 'Comercial', 'Industrial', 'Digital', 'Logística', 'Gestión', 'Proyectos', 'Ediciones', 'Distribuciones'];
const EU = ['DE', 'FR', 'IT', 'PT', 'NL', 'BE', 'IE', 'AT'];
const NON_EU = ['US', 'CH', 'NO', 'MX'];

const FIRST = ['Ane', 'Iker', 'Lucía', 'Mateo', 'Nerea', 'Pablo', 'Saioa', 'Hugo', 'Aitana', 'Unai', 'Carmen', 'Jonay', 'Dácil', 'Yeray'];
const SURNAME = ['Arrieta', 'Bidasoa', 'Ceberio', 'Dorronsoro', 'Etxeberria', 'Fajardo', 'Garmendia', 'Herrera', 'Afonso', 'Cabrera', 'Perdomo', 'Ugarte'];

/** Spanish personal NIF (DNI): eight digits and the control letter. */
function personalNif(rng: Rng): string {
  const n = rng.int(10_000_000, 99_999_999);
  return `${n}${'TRWAGMYFPDXBNJZSQVHLCKE'[n % 23]}`;
}

function syntheticName(rng: Rng, form: string): string {
  return `${rng.pick(NAME_A)} ${rng.pick(NAME_B)} Sintética ${form}`;
}

/**
 * A name not yet in `used` (then added to it): redraws up to 200 times, then numbers the last draw. Every party of a
 * world has its own name, so two documents with the same counterparty name always refer to the same party.
 */
export function uniqueName(used: Set<string>, draw: () => string): string {
  let name = draw();
  for (let k = 0; used.has(name) && k < 200; k++) name = draw();
  for (let n = 2; used.has(name); n++) name = `${name.replace(/ \(\d+\)$/, '')} (${n})`;
  used.add(name);
  return name;
}

const RATE_RULE: Record<'general' | 'reduced' | 'super_reduced', string> = {
  general: 'vat.rate.general',
  reduced: 'vat.rate.reduced',
  super_reduced: 'vat.rate.super_reduced',
};

/** Domestic rate (bp) for a rate class in the territory: IGIC general in Canarias, VAT otherwise. */
export function domesticRate(pack: RulePack, cls: 'general' | 'reduced' | 'super_reduced'): number {
  if (pack.territory === 'ES-CN') return pack.rules['igic.rate.general']!.value!;
  return pack.rules[RATE_RULE[cls]]!.value!;
}

function line(concept: string, base: bigint, key: TaxKey, rate: number): InvoiceLine {
  const charges = key === 'domestic';
  return { concept, base, tax_key: key, rate_bp: charges ? rate : 0, tax: charges ? pctHalfUp(base, rate) : 0n };
}

function euros(rng: Rng, lo: number, hi: number): bigint {
  // Amounts in whole cents with realistic cents, from lo..hi euros.
  return BigInt(rng.int(lo * 100, hi * 100));
}

export function makeProfile(rng: Rng, territory: SimTerritory, kind?: 'services' | 'goods', generalOnly = false): CompanyProfile {
  // Canarias: only activities whose sales are clearly at the general IGIC rate (no reduced or zero-rated goods).
  const pool = ACTIVITIES.filter((a) => (kind === undefined || a.kind === kind) && (!generalOnly || a.rates.every((r) => r === 'general')) && (territory !== 'ES-CN' || (a.kind === 'services' && a.rates.every((r) => r === 'general'))));
  const act = rng.pick(pool);
  const legal_form = rng.chance(4, 5) ? 'SL' : 'SA';
  return {
    name: syntheticName(rng, legal_form),
    tax_id: companyCif(rng, territory, legal_form),
    legal_form,
    territory,
    activity: act.name,
    activity_kind: act.kind,
    employees: rng.int(2, 12),
    prior_turnover: BigInt(rng.int(150_000, 3_000_000)) * 100n,
  };
}

function activityRates(profile: CompanyProfile): Array<'general' | 'reduced' | 'super_reduced'> {
  return ACTIVITIES.find((a) => a.name === profile.activity)!.rates;
}

function party(rng: Rng, id: string, role: PartyRole, territory: SimTerritory, used: Set<string>, residence: Party['residence'] = 'ES'): Party {
  const form = rng.chance(4, 5) ? 'SL' : 'SA';
  if (residence === 'EU') {
    const c = rng.pick(EU);
    return { id, name: uniqueName(used, () => `${rng.pick(NAME_A)} ${rng.pick(NAME_B)} Synthetic ${c}`), tax_id: euVatId(rng, c), country: c, residence, role };
  }
  if (residence === 'NON_EU') {
    const c = rng.pick(NON_EU);
    return { id, name: uniqueName(used, () => `${rng.pick(NAME_A)} Trading Synthetic ${c}`), tax_id: `${c}-${rng.int(1000000, 9999999)}`, country: c, residence, role };
  }
  // IRPF withholding on professional fees and on rent (LIRPF 101.5 and 101.8, RIRPF 75) is generated only for
  // income of IRPF taxpayers: professionals and landlords who invoice with withholding are natural persons.
  if (role === 'professional' || role === 'landlord') {
    return { id, name: uniqueName(used, () => `${rng.pick(FIRST)} ${rng.pick(SURNAME)} ${rng.pick(SURNAME)} (persona física sintética)`), tax_id: personalNif(rng), country: 'ES', residence, role };
  }
  return { id, name: uniqueName(used, () => syntheticName(rng, form)), tax_id: companyCif(rng, territory, form), country: 'ES', residence, role };
}

export function makeParties(rng: Rng, profile: CompanyProfile, o: YearOptions, pack: RulePack): Party[] {
  const t = profile.territory;
  const out: Party[] = [];
  const used = new Set<string>([profile.name]);
  let n = 0;
  const add = (role: PartyRole, res: Party['residence'] = 'ES') => out.push(party(rng, `P${String(++n).padStart(3, '0')}`, role, t, used, res));
  const customers = rng.int(5, 10);
  for (let i = 0; i < customers; i++) add('customer');
  const eu = o.euOps === true && t !== 'ES-CN';
  if (eu) for (let i = 0, k = rng.int(1, 3); i < k; i++) add('customer', 'EU');
  if (o.exports === true && t !== 'ES-CN' && profile.activity_kind === 'goods') for (let i = 0, k = rng.int(1, 2); i < k; i++) add('customer', 'NON_EU');
  if (profile.activity_kind === 'goods') for (let i = 0, k = rng.int(2, 4); i < k; i++) add('supplier_goods');
  for (let i = 0, k = rng.int(2, 3); i < k; i++) add('supplier_services');
  if (o.professionals === true && pack.rules['wht.rate.professional'] !== undefined) for (let i = 0, k = rng.int(1, 3); i < k; i++) add('professional');
  if (o.rent === true && pack.rules['wht.rate.rent'] !== undefined) add('landlord');
  if (o.insurance === true && pack.rules['vat.exempt.insurance'] !== undefined) add('insurer');
  if (eu) {
    add('eu_supplier_services', 'EU');
    if (profile.activity_kind === 'goods') add('eu_supplier_goods', 'EU');
  }
  return out;
}

/** Invoices of the year. Numbering per direction and supplier; payment dates may fall in 2027. */
export function makeInvoices(rng: Rng, year: number, profile: CompanyProfile, parties: readonly Party[], o: YearOptions, pack: RulePack): Invoice[] {
  const months = o.months ?? [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
  const rates = activityRates(profile);
  const general = domesticRate(pack, 'general');
  const invoices: Invoice[] = [];
  let issued = 0;
  const supplierSeq = new Map<string, number>();
  const byRole = (role: PartyRole) => parties.filter((p) => p.role === role);
  const customers = byRole('customer');
  const terms = rng.pick([0, 30, 30, 60]);
  const payDelayMax = rng.int(0, 20);

  const mk = (direction: Invoice['direction'], p: Party, date: string, lines: InvoiceLine[], extra: Partial<Invoice> = {}): Invoice => {
    let number: string;
    if (direction === 'issued') number = `F${year}-${String(++issued).padStart(4, '0')}`;
    else {
      const k = (supplierSeq.get(p.id) ?? 0) + 1;
      supplierSeq.set(p.id, k);
      number = `${p.id.slice(1)}-${year}/${String(k * 7 + rng.int(0, 6)).padStart(3, '0')}`;
    }
    const due = addDays(date, terms);
    const paid = addDays(due, rng.int(0, payDelayMax));
    return { id: `${direction === 'issued' ? 'S' : 'R'}${String(invoices.length + 1).padStart(4, '0')}`, number, direction, party_id: p.id, date, lines, due_date: due, paid_date: paid, held: true, ...extra };
  };

  // Rent is fixed per landlord for the whole year.
  const rents = new Map<string, bigint>();
  const rentOf = (id: string): bigint => {
    if (!rents.has(id)) rents.set(id, BigInt(rng.int(8, 30)) * 10_000n);
    return rents.get(id)!;
  };
  for (const m of months) {
    const dim = daysInMonth(year, m);
    // Sales.
    for (let i = 0, k = rng.int(2, 5); i < k; i++) {
      const c = rng.pick(customers);
      const date = ymd(year, m, rng.int(1, dim));
      let key: TaxKey = 'domestic';
      if (c.residence === 'EU') key = profile.activity_kind === 'goods' ? 'intra_eu_delivery' : 'intra_eu_service_rendered';
      if (c.residence === 'NON_EU') key = 'export';
      const cls = rng.pick(rates);
      const rate = key === 'domestic' ? domesticRate(pack, cls) : 0;
      const concept = profile.activity_kind === 'goods' ? (cls === 'super_reduced' ? 'Venta de libros' : 'Venta de mercaderías') : cls === 'reduced' ? 'Servicio de comidas' : 'Prestación de servicios';
      // One line per invoice: accessory charges (carriage, travel) are not generated, so no rate rule for them is needed.
      const lines = [line(concept, euros(rng, 400, 9000), key, rate)];
      invoices.push(mk('issued', c, date, lines));
    }
    // Goods purchases.
    for (const s of byRole('supplier_goods')) {
      if (!rng.chance(2, 3)) continue;
      const cls = rng.pick(rates);
      invoices.push(mk('received', s, ymd(year, m, rng.int(1, dim)), [line('Compra de mercaderías', euros(rng, 300, 6000), 'domestic', domesticRate(pack, cls))]));
    }
    for (const s of byRole('supplier_services')) {
      if (!rng.chance(1, 2)) continue;
      invoices.push(mk('received', s, ymd(year, m, rng.int(1, dim)), [line(rng.pick(['Mantenimiento', 'Suministros', 'Publicidad', 'Transporte']), euros(rng, 80, 1800), 'domestic', general)]));
    }
    for (const s of byRole('professional')) {
      if (!rng.chance(1, 3)) continue;
      const base = euros(rng, 300, 3500);
      const rate = pack.rules['wht.rate.professional']!.value!;
      invoices.push(mk('received', s, ymd(year, m, rng.int(1, dim)), [line('Honorarios profesionales', base, 'domestic', general)], { withholding: { kind: 'professional', rate_bp: rate, amount: pctHalfUp(base, rate) } }));
    }
    for (const s of byRole('landlord')) {
      const base = rentOf(s.id);
      const rate = pack.rules['wht.rate.rent']!.value!;
      const date = ymd(year, m, 1);
      invoices.push({ ...mk('received', s, date, [line('Alquiler del local de negocio (inmueble urbano; el arrendador no acredita causa de exoneración de retención)', base, 'domestic', general)], { withholding: { kind: 'rent', rate_bp: rate, amount: pctHalfUp(base, rate) } }), due_date: ymd(year, m, 5), paid_date: ymd(year, m, rng.int(1, 5)) });
    }
    for (const s of byRole('eu_supplier_services')) {
      if (!rng.chance(1, 2)) continue;
      invoices.push(mk('received', s, ymd(year, m, rng.int(1, dim)), [line('Licencias de software (servicio)', euros(rng, 100, 2500), 'eu_service_acquired', 0)]));
    }
    for (const s of byRole('eu_supplier_goods')) {
      if (!rng.chance(1, 2)) continue;
      invoices.push(mk('received', s, ymd(year, m, rng.int(1, dim)), [line('Compra intracomunitaria de papel y material de oficina', euros(rng, 500, 7000), 'eu_goods_acquired', 0)]));
    }
  }
  for (const s of byRole('insurer')) {
    const m = rng.pick(months);
    invoices.push(mk('received', s, ymd(year, m, rng.int(1, 28)), [line('Prima de seguro anual', euros(rng, 400, 2500), 'exempt_insurance', 0)]));
  }
  return invoices.sort((a, b) => (a.date === b.date ? a.id.localeCompare(b.id) : a.date < b.date ? -1 : 1));
}

export function makePayroll(rng: Rng, year: number, employees: number): PayrollMonth[] {
  const perHead = BigInt(rng.int(1800, 3600)) * 100n;
  const irpfBp = rng.int(900, 1700);
  const extras = rng.chance(1, 2);
  const payNextMonth = rng.chance(3, 10) ? rng.int(1, 5) : 0;
  const out: PayrollMonth[] = [];
  for (let m = 1; m <= 12; m++) {
    const heads = Math.max(1, employees + rng.int(-1, 1));
    const extra = extras && (m === 6 || m === 12);
    const base = perHead * BigInt(heads) + BigInt(rng.int(0, 40000));
    const gross = extra ? base * 2n : base;
    const employee_ss = pctHalfUp(base, 650);
    const employer_ss = pctHalfUp(base, 3140);
    const irpf = pctHalfUp(gross, irpfBp);
    const net = gross - employee_ss - irpf;
    const paid = payNextMonth === 0 ? ymd(year, m, daysInMonth(year, m)) : m === 12 ? ymd(year + 1, 1, payNextMonth) : ymd(year, m + 1, payNextMonth);
    const ssPaid = m === 12 ? ymd(year + 1, 1, 31) : ymd(year, m + 1, daysInMonth(year, m + 1));
    out.push({ month: m, employees: heads, gross, employee_ss, irpf, net, employer_ss, paid_date: paid, ss_paid_date: ssPaid, extra_pay: extra });
  }
  return out;
}

const ASSET_CLASSES: ReadonlyArray<{ cls: string; life: number; lo: number; hi: number; desc: string }> = [
  { cls: 'equipos_informaticos', life: 4, lo: 900, hi: 9000, desc: 'Equipos informáticos' },
  { cls: 'mobiliario', life: 10, lo: 1500, hi: 15000, desc: 'Mobiliario de oficina' },
  { cls: 'maquinaria', life: 8, lo: 6000, hi: 60000, desc: 'Maquinaria' },
  { cls: 'elementos_transporte', life: 6, lo: 15000, hi: 45000, desc: 'Furgoneta de reparto' },
  { cls: 'construcciones', life: 33, lo: 120000, hi: 450000, desc: 'Local comercial (edificio y suelo)' },
];

/** Accounting useful lives by class (company policy, published in the fixture). */
export const ASSET_POLICY: Readonly<Record<string, number>> = Object.fromEntries(ASSET_CLASSES.map((a) => [a.cls, a.life]));

export function makeAssets(rng: Rng, year: number): Asset[] {
  const out: Asset[] = [];
  for (let i = 0, k = rng.int(2, 6); i < k; i++) {
    const c = rng.pick(ASSET_CLASSES);
    const acqYear = rng.int(year - 9, year);
    const acquired = ymd(acqYear, rng.int(1, 12), rng.int(1, 28));
    const in_service = rng.chance(1, 4) ? addDays(acquired, rng.int(5, 40)) : acquired;
    const cost = BigInt(rng.int(c.lo * 100, c.hi * 100));
    const land = c.cls === 'construcciones' ? divHalfUp(cost * BigInt(rng.int(20, 40)), 100n) : 0n;
    const residual = c.cls === 'elementos_transporte' && rng.chance(1, 2) ? divHalfUp(cost, 10n) : 0n;
    const disposed = rng.chance(1, 8) && in_service < `${year}-01-01` ? ymd(year, rng.int(2, 11), rng.int(1, 28)) : null;
    out.push({ id: `A${String(i + 1).padStart(2, '0')}`, description: c.desc, asset_class: c.cls, acquired, in_service, cost, land, residual, life_years: c.life, disposed });
  }
  return out.sort((a, b) => a.id.localeCompare(b.id));
}

/** French loan, monthly instalments, interest actual/360 on the outstanding principal. */
export function makeLoan(rng: Rng, year: number): Loan {
  const principal = BigInt(rng.int(200, 3000)) * 10_000n;
  const rate_bp = rng.int(250, 750);
  const startYear = rng.int(year - 3, year);
  const startMonth = rng.int(1, startYear === year ? 6 : 12);
  const day = rng.int(1, 28);
  const start = ymd(startYear, startMonth, day);
  const n = rng.pick([36, 48, 60, 84, 120]);
  // Level instalment from the monthly-rate annuity formula (bank convention), rounded to the cent.
  // Exact rational arithmetic: P·r·A^n / (120000·(A^n − B^n)), A = 120000 + rate_bp, B = 120000.
  const An = (120_000n + BigInt(rate_bp)) ** BigInt(n);
  const Bn = 120_000n ** BigInt(n);
  const instalment = divHalfUp(principal * BigInt(rate_bp) * An, 120_000n * (An - Bn));
  const schedule: LoanInstalment[] = [];
  let out = principal;
  let prev = start;
  for (let k = 1; k <= n && out > 0n; k++) {
    const total = startMonth - 1 + k;
    const date = ymd(startYear + Math.floor(total / 12), (total % 12) + 1, day);
    const days = daysBetween(prev, date);
    const interest = divHalfUp(out * BigInt(rate_bp) * BigInt(days), 3_600_000n);
    let principalPart = instalment - interest;
    if (k === n || principalPart > out) principalPart = out;
    out -= principalPart;
    schedule.push({ n: k, date, interest, principal: principalPart, outstanding_after: out });
    prev = date;
  }
  return { id: 'L1', lender: `Banco Sintético ${rng.pick(['Uno', 'Dos', 'Tres'])}`, principal, rate_bp, start, schedule };
}

export function makePrepayments(rng: Rng, year: number): Prepayment[] {
  const out: Prepayment[] = [];
  const paid = ymd(year, rng.int(1, 12), rng.int(1, 28));
  out.push({ id: 'PP1', concept: 'Prima de seguro multirriesgo (12 meses)', amount: BigInt(rng.int(600, 4800)) * 100n + BigInt(rng.int(0, 99)), paid, coverage_from: paid, coverage_to: addDays(addDays(paid, 365), -1) });
  if (rng.chance(1, 2)) {
    const p2 = ymd(year, rng.int(1, 12), 1);
    const months = rng.pick([6, 12, 24]);
    const [y, m] = [Number(p2.slice(0, 4)), Number(p2.slice(5, 7))];
    const endTotal = m - 1 + months;
    const endY = y + Math.floor(endTotal / 12);
    const endM = (endTotal % 12) + 1;
    out.push({ id: 'PP2', concept: `Suscripción de software (${months} meses)`, amount: BigInt(rng.int(300, 3600)) * 100n, paid: p2, coverage_from: p2, coverage_to: addDays(ymd(endY, endM, 1), -1) });
  }
  return out;
}

export function generateCompanyYear(rng: Rng, territory: SimTerritory, pack: RulePack, o: YearOptions = {}, year = 2026): CompanyYear {
  const profile = makeProfile(rng.fork('profile'), territory, o.activityKind, o.generalRateOnly === true);
  const parties = makeParties(rng.fork('parties'), profile, o, pack);
  const invoices = makeInvoices(rng.fork('invoices'), year, profile, parties, o, pack);
  const payroll = makePayroll(rng.fork('payroll'), year, profile.employees);
  const assets = makeAssets(rng.fork('assets'), year);
  const lr = rng.fork('loan');
  const loan = lr.chance(3, 5) ? makeLoan(lr, year) : null;
  const prepayments = makePrepayments(rng.fork('prepayments'), year);
  const opening_cash = BigInt(rng.fork('cash').int(30_000, 400_000)) * 100n;
  return { seed: '', year, profile, parties, invoices, payroll, assets, loan, prepayments, opening_cash };
}
