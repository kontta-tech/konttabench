/**
 * Coverage registry of KonttaBench 1.0 (consumed by the website): for every generator × territory, whether it is
 * built (with the weakest basis of the rules it uses), not applicable, or excluded (with a short reason), plus the
 * public-set counts. Everything is derived from the code: FAMILIES, RULE_PACKS and a regeneration of the public set.
 * `scripts/coverage.ts` writes `coverage.json`; `coverage.test.ts` checks the committed file is up to date.
 */
import { RESEARCH_BANK } from './rules/research';
import { SIM_GENERATOR } from './company';
import { FAMILIES } from './families/index';
import { RULE_PACKS } from './rules/territories';
import type { Rule } from './rules/types';
import { generatePublicSet, manifestFor } from './sets';
import type { SimTerritory } from './types';

export const TERRITORIES: readonly SimTerritory[] = ['ES-COMUN', 'ES-VI', 'ES-BI', 'ES-SS', 'ES-NA', 'ES-CN'];

interface FamilyMeta {
  label_en: string;
  label_es: string;
  forms: string[];
  /** Rule ids the generator and its oracle rely on (a built cell must have all of them in its pack). */
  rules: string[];
  /** Rule ids used only where the pack has them (foral VAT link, territory-specific rates). */
  optional?: string[];
}

const VAT_CORE = ['vat.rate.general', 'vat.deduction.requires_invoice', 'vat.period.policy'];
const VAT_FORAL = ['vat.foral.same_rules', 'vat.foral.exaccion'];

export const META: Record<string, FamilyMeta> = {
  vat_quarter: { label_en: 'Quarterly VAT return', label_es: 'Autoliquidación trimestral de IVA', forms: ['303'], rules: ['vat.rate.general', 'vat.deduction.requires_invoice', 'vat.period.policy', 'vat.deduction.period_option'], optional: ['vat.rate.reduced', 'vat.rate.super_reduced', 'vat.exempt.insurance', 'vat.exempt.intra_eu_delivery', 'vat.exempt.export', 'vat.not_subject.b2b_service_eu', 'vat.reverse_charge.eu_service', 'vat.intra_eu_acquisition', ...VAT_FORAL] },
  igic_quarter: { label_en: 'Quarterly IGIC return', label_es: 'Autoliquidación trimestral de IGIC', forms: ['420'], rules: ['igic.rate.general', 'vat.period.policy'] },
  withholding_quarter: { label_en: 'Quarterly withholding return', label_es: 'Autoliquidación trimestral de retenciones', forms: ['111', '115'], rules: ['wht.timing.payment', 'wht.rate.professional', 'wht.rate.rent'] },
  cit_instalment: { label_en: 'Corporate tax instalment', label_es: 'Pago fraccionado del Impuesto sobre Sociedades', forms: ['202'], rules: [], optional: ['cit.instalment.art40_2', 'cit.instalment.art40_3_threshold', 'cit.return.deadline', 'cit.foral.instalment', 'cit.na.instalment'] },
  ops347: { label_en: 'Annual return of operations with third parties', label_es: 'Declaración anual de operaciones con terceras personas', forms: ['347'], rules: ['ops347.threshold', 'ops347.amount'] },
  ops349: { label_en: 'Recapitulative statement of intra-EU operations', label_es: 'Declaración recapitulativa de operaciones intracomunitarias', forms: ['349'], rules: ['ops349.keys', 'ops349.quarterly'] },
  journal_invoices: { label_en: 'Journal entries for invoices', label_es: 'Asientos de facturas', forms: [], rules: ['pgc.accounts'] },
  payroll_accrual: { label_en: 'Payroll accrual', label_es: 'Devengo de nóminas', forms: [], rules: ['pgc.accrual'] },
  depreciation: { label_en: 'Depreciation', label_es: 'Amortización', forms: [], rules: ['pgc.depreciation'] },
  closing_accruals: { label_en: 'Closing accruals', label_es: 'Periodificaciones de cierre', forms: [], rules: ['pgc.accrual', 'pgc.current_liabilities'] },
  bank_reconciliation: { label_en: 'Bank reconciliation', label_es: 'Conciliación bancaria', forms: [], rules: ['pgc.accounts'] },
  cash_forecast: { label_en: '90-day cash forecast', label_es: 'Previsión de tesorería a 90 días', forms: [], rules: ['pgc.accrual'] },
  withholding_annual: { label_en: 'Annual withholding summary', label_es: 'Resumen anual de retenciones', forms: ['190', '180'], rules: ['wht.annual_summary', 'wht.timing.payment', 'wht.rate.professional', 'wht.rate.rent'] },
  cit_adjustments: { label_en: 'Corporate tax adjustments', label_es: 'Ajustes del Impuesto sobre Sociedades', forms: ['200'], rules: [], optional: ['cit.nondeductible.art15', 'cit.impairment.art13_1', 'cit.free_depreciation.small_value', 'cit.nondeductible.lf26_23', 'cit.impairment.lf26_20', 'cit.na.free_depreciation', 'cit.na.gifts', 'cit.na.hospitality', 'cit.foral.nondeductible.art31', 'cit.foral.impairment.art22', 'cit.foral.free_depreciation.art21'] },
  prorrata_regularization: { label_en: 'VAT prorrata regularization', label_es: 'Regularización de la prorrata del IVA', forms: ['303'], rules: ['vat.prorrata.general', 'vat.prorrata.regularization'], optional: VAT_FORAL },
  recargo_equivalencia: { label_en: 'Recargo de equivalencia', label_es: 'Recargo de equivalencia', forms: ['303'], rules: ['vat.recargo.scope', 'vat.recargo.rates', 'vat.rate.general', 'vat.rate.reduced', 'vat.rate.super_reduced'], optional: VAT_FORAL },
  reverse_charge_construction: { label_en: 'Construction reverse charge', label_es: 'Inversión del sujeto pasivo en obras', forms: ['303'], rules: ['vat.reverse_charge.construction', ...VAT_CORE], optional: VAT_FORAL },
  vat_rectification: { label_en: 'VAT rectifications', label_es: 'Rectificaciones de IVA', forms: ['303'], rules: ['vat.rectification.output_reduction_option', 'vat.rectification.input_increase_option', 'vat.rate.general', 'vat.rate.reduced'], optional: VAT_FORAL },
  self_employed_130: { label_en: 'Self-employed quarterly income tax instalment', label_es: 'Pago fraccionado del IRPF de autónomos', forms: ['130'], rules: [], optional: ['irpf.instalment.art110', 'irpf.foral.instalment', 'irpf.na.instalment'] },
  vat_bad_debt: { label_en: 'VAT reduction for bad debts', label_es: 'Modificación de la base del IVA por impagados', forms: ['303'], rules: ['vat.bad_debt.art80'], optional: VAT_FORAL },
  lease_accounting: { label_en: 'Lease accounting (lessee)', label_es: 'Contabilidad de arrendamientos (arrendatario)', forms: [], rules: ['pgc.lease.nrv8'] },
  fx_revaluation: { label_en: 'Foreign-currency transactions', label_es: 'Operaciones en moneda extranjera', forms: [], rules: ['pgc.fx.nrv11'] },
  provisions: { label_en: 'Provisions', label_es: 'Provisiones', forms: [], rules: ['pgc.provisions.nrv15'] },
  capital_grants: { label_en: 'Capital grants', label_es: 'Subvenciones de capital', forms: [], rules: ['pgc.grants.nrv18'] },
  import_vat: { label_en: 'Import VAT', label_es: 'IVA a la importación', forms: ['DUA'], rules: ['vat.import.base', 'vat.import.deduction', 'vat.rate.general'], optional: ['vat.foral.import', ...VAT_FORAL] },
  capitalisation_reserve: { label_en: 'Capitalisation reserve', label_es: 'Reserva de capitalización', forms: ['200'], rules: [], optional: ['cit.capitalisation_reserve.art25', 'cit.foral.capitalisation.art51', 'cit.foral.capitalisation.partner_contributions'] },
  cit_quota: { label_en: 'Corporate tax quota (2026 rates)', label_es: 'Cuota del Impuesto sobre Sociedades (tipos 2026)', forms: ['200'], rules: [], optional: ['cit.rates.2026', 'cit.na.rates', 'cit.foral.rates'] },
  loan_amortised_cost: { label_en: 'Loans at amortised cost', label_es: 'Préstamos a coste amortizado', forms: [], rules: ['pgc.amortised_cost.nrv9'] },
  receivable_impairment: { label_en: 'Receivable impairment (accounting)', label_es: 'Deterioro contable de créditos', forms: [], rules: ['pgc.receivable_impairment.nrv9'] },
  payroll_withholding: { label_en: 'Payroll IRPF withholding rate', label_es: 'Retención de IRPF de una nómina', forms: ['111', '110'], rules: [], optional: ['irpf.payroll_withholding.procedure', 'irpf.payroll_withholding.rate_rounding', 'irpf.ss.withholding_table_2026', 'irpf.foral.withholding_table_2026', 'irpf.na.withholding_table_2026'] },
  vat_accrual: { label_en: 'VAT accrual timing', label_es: 'Devengo del IVA', forms: ['303'], rules: ['vat.accrual.art75', 'vat.rate.general'], optional: VAT_FORAL },
  vat_exempt_leases: { label_en: 'Exempt dwelling leases and deduction', label_es: 'Arrendamientos exentos de vivienda y deducción', forms: ['303'], rules: ['vat.exempt.residential_lease', 'vat.deduction.art94', 'vat.rate.general'], optional: VAT_FORAL },
  participation_exemption: { label_en: 'Participation exemption on dividends', label_es: 'Exención de dividendos', forms: ['200'], rules: [], optional: ['cit.participation_exemption.art21', 'cit.na.participation_exemption.art35', 'cit.foral.participation.art33'] },
  related_party_valuation: { label_en: 'Related-party valuation', label_es: 'Operaciones vinculadas', forms: ['200'], rules: [], optional: ['cit.related_party.art18', 'cit.na.related_party.art28', 'cit.foral.related_party.art42'] },
  cash_flow_statement: { label_en: 'Cash-flow statement (operating)', label_es: 'Estado de flujos de efectivo (explotación)', forms: [], rules: ['pgc.cash_flow.operating'] },
  equity_changes: { label_en: 'Statement of changes in equity', label_es: 'Estado de cambios en el patrimonio neto', forms: [], rules: ['pgc.equity_changes.norma8'] },
  igic_special: { label_en: 'IGIC zero and increased rates, small entrepreneurs', label_es: 'IGIC: tipos cero e incrementado, pequeño empresario', forms: ['420'], rules: ['igic.rate.zero', 'igic.rate.increased_15', 'igic.small_business'] },
  filing_deadline: { label_en: 'Filing deadlines (2026 calendars)', label_es: 'Plazos de presentación (calendarios 2026)', forms: ['303', '111', '202', '200', '369', '420', '110', '203', '300', 'F-69', 'S-91'], rules: [], optional: ['deadline.aeat.2026', 'deadline.atc.420.2026', 'deadline.foral.2026'] },
  normative_research: { label_en: 'Normative research (precept and value)', label_es: 'Investigación normativa (precepto y valor)', forms: [], rules: [], optional: [...new Set(RESEARCH_BANK.map((x) => x.rule))] },
  place_of_supply_services: { label_en: 'Place of supply of services', label_es: 'Lugar de realización de los servicios', forms: ['303'], rules: ['vat.place.services.art69', 'vat.place.real_estate.art70', 'vat.rate.general'], optional: VAT_FORAL },
  oss_electronic_services: { label_en: 'Electronic services to EU consumers and the OSS', label_es: 'Servicios electrónicos a consumidores de la UE y ventanilla única', forms: ['303', '369'], rules: ['vat.place.electronic_b2c.art70_73', 'vat.place.services.art69', 'vat.rate.general'], optional: ['vat.foral.oss', ...VAT_FORAL] },
  vat_cash_accounting: { label_en: 'VAT cash-accounting regime', label_es: 'Régimen especial del criterio de caja', forms: ['303'], rules: ['vat.cash_accounting.art163', 'vat.cash_accounting.deduction_period'], optional: VAT_FORAL },
  vat_advance_payments: { label_en: 'VAT on advance payments', label_es: 'IVA de los anticipos', forms: ['303'], rules: ['vat.accrual.art75', 'vat.rate.general'], optional: VAT_FORAL },
  deferred_tax: { label_en: 'Deferred taxes', label_es: 'Impuestos diferidos', forms: [], rules: ['pgc.deferred_tax.nrv13'] },
  fixed_asset_disposal: { label_en: 'Disposal of fixed assets', label_es: 'Baja de inmovilizado', forms: [], rules: ['pgc.disposal.nrv2', 'pgc.disposal.monthly_depreciation'] },
  profit_distribution: { label_en: 'Legal reserve and dividends', label_es: 'Reserva legal y dividendos', forms: [], rules: ['lsc.legal_reserve.art274'] },
  self_employed_simplified: { label_en: 'Self-employed simplified direct estimation', label_es: 'Estimación directa simplificada', forms: ['100', '130'], rules: [], optional: ['irpf.simplified.rirpf30', 'cit.nondeductible.art15', 'irpf.foral.simplified', 'irpf.na.simplified', 'cit.foral.nondeductible.art31', 'cit.nondeductible.lf26_23'] },
  env_vat_investigation: { label_en: 'L5: close the VAT quarter from a workspace (tools)', label_es: 'L5: cerrar el IVA del trimestre buscando en el espacio de trabajo', forms: ['303', '420'], rules: [], optional: ['vat.rate.general', 'igic.rate.general', 'igic.deduction.requires_invoice', 'igic.base.modification', ...VAT_FORAL] },
  env_quarter_close: { label_en: 'L6: reconcile, fix booking errors, draft 303/111', label_es: 'L6: conciliar, corregir asientos y preparar 303/111', forms: ['303', '420', '111', '115'], rules: ['wht.timing.payment'], optional: ['vat.rate.general', 'igic.rate.general', 'igic.deduction.requires_invoice'] },
  env_cash_planning: { label_en: 'L7: cash planning for the tax payments, pay or flag', label_es: 'L7: tesorería para pagar los impuestos, pagar o avisar', forms: ['303', '111', '115'], rules: ['wht.timing.payment'], optional: ['deadline.aeat.2026', 'lgt.deferral.art65', 'deadline.foral.2026', 'deferral.foral', 'vat.rate.general', 'deadline.atc.420.2026', 'igic.rate.general'] },
  env_vat_inspection: { label_en: 'L6: answer a VAT inspection request with the invoices behind each deduction', label_es: 'L6: responder a un requerimiento de IVA con la factura de cada deducción', forms: ['303'], rules: ['vat.deduction.supporting_document.art97'], optional: VAT_FORAL },
  inventory_valuation: { label_en: 'Inventory valuation', label_es: 'Valoración de existencias', forms: [], rules: ['pgc.inventory.cost_formula'] },
};

export interface CellCitation {
  article: string;
  url: string;
}

export type Cell =
  | { status: 'built'; basis: Rule['basis']; citations: CellCitation[] }
  | { status: 'na' | 'excluded'; reason_en: string; reason_es: string };

export interface CoverageFamily {
  generator: string;
  family: string;
  label_en: string;
  label_es: string;
  forms: string[];
  /** Levels of its cases; environment families (L5–L7) run only on the Agent and System tracks. */
  levels: string[];
  environment: boolean;
  /** Public instances of this generator. */
  public_count: number;
  cells: Record<SimTerritory, Cell>;
}

export interface Coverage {
  generator_version: string;
  manifest_sha256: string;
  families: CoverageFamily[];
  public_counts: { total: number; by_territory: Record<SimTerritory, number>; by_generator: Record<string, number>; by_task_family: Record<string, number>; by_level: Record<string, number> };
  /** Levels: closed-document cases are L2–L4 (by difficulty); environment cases L5–L7 run only on the Agent and System tracks. */
  levels: { closed_document: string[]; environment: string[] };
  needs_input: number;
  /** Cells of the generator × territory matrix by status. */
  cells: { built: number; na: number; excluded: number };
  /** Public cases scored only by the separate ambiguity metric, and the official sources their interpretations rest on. */
  ambiguity: { total: number; distinct_sources: number; sources: Array<{ id: string; article: string; url: string; count: number }> };
  /** Public cases per robustness slice (a case can be in several). */
  robustness: { injection: number; contradictory: number; missing_data: number; variation: number; clean: number; ambiguous: number };
}

const RANK: Record<Rule['basis'], number> = { official_text: 0, official_guidance: 1, convention: -1 };

/** Legal articles behind a built cell: the citations of every rule the family uses there, deduplicated in order. */
function cellCitations(generator: string, t: SimTerritory): CellCitation[] {
  const meta = META[generator]!;
  const pack = RULE_PACKS[t];
  const out: CellCitation[] = [];
  const seen = new Set<string>();
  for (const id of [...meta.rules, ...(meta.optional ?? [])]) {
    for (const c of pack.rules[id]?.citations ?? []) {
      const key = `${c.source}|${c.url}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ article: c.source, url: c.url });
    }
  }
  return out;
}

function builtBasis(generator: string, t: SimTerritory): Rule['basis'] {
  const meta = META[generator]!;
  const pack = RULE_PACKS[t];
  let basis: Rule['basis'] = 'official_text';
  for (const id of meta.rules) {
    const rule = pack.rules[id];
    if (rule === undefined) {
      // Withholding kinds without a rule in the pack are simply not generated there.
      if (id === 'wht.rate.professional' || id === 'wht.rate.rent' || id === 'vat.deduction.period_option') continue;
      throw new Error(`${generator} × ${t}: rule ${id} missing`);
    }
    if (RANK[rule.basis] > RANK[basis]) basis = rule.basis;
  }
  return basis;
}

/** Stable slug of a legal source, e.g. «Ley 37/1992, art. 99.Tres» → liva-art-99-tres. */
export function sourceId(article: string): string {
  const law = article.startsWith('Ley 37/1992') ? 'liva' : article.startsWith('Ley 27/2014') ? 'lis' : article.includes('1514/2007') ? 'pgc' : article.split(',')[0]!;
  const rest = article.slice(article.indexOf(',') + 1);
  return `${law}-${rest}`
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/º/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

export function buildCoverage(): Coverage {
  const set = generatePublicSet();
  const by_territory = Object.fromEntries(TERRITORIES.map((t) => [t, 0])) as Record<SimTerritory, number>;
  const by_generator: Record<string, number> = {};
  const by_task_family: Record<string, number> = {};
  const by_level: Record<string, number> = {};
  const robustness = { injection: 0, contradictory: 0, missing_data: 0, variation: 0, clean: 0, ambiguous: 0 };
  const sources = new Map<string, { id: string; article: string; url: string; count: number }>();
  let needs_input = 0;
  let ambiguous = 0;
  for (const g of set) {
    by_territory[g.territory] += 1;
    by_generator[g.generator] = (by_generator[g.generator] ?? 0) + 1;
    by_task_family[g.case.task_family] = (by_task_family[g.case.task_family] ?? 0) + 1;
    by_level[g.case.level] = (by_level[g.case.level] ?? 0) + 1;
    if (g.oracle.status === 'needs_input') needs_input += 1;
    for (const sl of g.expected.slices ?? []) robustness[sl] += 1;
    if (g.expected.ambiguity !== undefined) {
      ambiguous += 1;
      const seen = new Set<string>();
      for (const it of g.expected.ambiguity.interpretations) {
        for (const c of it.citations) {
          if (seen.has(c.source)) continue;
          seen.add(c.source);
          const e = sources.get(c.source) ?? { id: sourceId(c.source), article: c.source, url: c.url, count: 0 };
          e.count += 1;
          sources.set(c.source, e);
        }
      }
    }
  }
  const families: CoverageFamily[] = FAMILIES.map((f) => {
    const meta = META[f.generator];
    if (meta === undefined) throw new Error(`no coverage metadata for ${f.generator}`);
    const cells = {} as Record<SimTerritory, Cell>;
    for (const t of TERRITORIES) {
      if (f.territories.includes(t)) {
        cells[t] = { status: 'built', basis: builtBasis(f.generator, t), citations: cellCitations(f.generator, t) };
        continue;
      }
      const ex = RULE_PACKS[t].excluded.find((e) => e.generator === f.generator);
      if (ex === undefined) throw new Error(`${f.generator} × ${t}: neither built nor excluded`);
      cells[t] = { status: ex.kind, reason_en: ex.short_en, reason_es: ex.short_es };
    }
    return { generator: f.generator, family: f.task_family, label_en: meta.label_en, label_es: meta.label_es, forms: meta.forms, levels: f.level !== undefined ? [f.level] : ['L2', 'L3', 'L4'], environment: f.level !== undefined, public_count: by_generator[f.generator] ?? 0, cells };
  });
  const cellCounts = { built: 0, na: 0, excluded: 0 };
  for (const f of families) for (const t of TERRITORIES) cellCounts[f.cells[t].status] += 1;
  const sortedSources = [...sources.values()].sort((a, b) => b.count - a.count || a.article.localeCompare(b.article));
  return {
    generator_version: `${SIM_GENERATOR.id}@${SIM_GENERATOR.version}`,
    manifest_sha256: manifestFor(set).manifest_sha256,
    families,
    public_counts: { total: set.length, by_territory, by_generator, by_task_family: Object.fromEntries(Object.entries(by_task_family).sort((a, b) => a[0].localeCompare(b[0]))), by_level: Object.fromEntries(Object.entries(by_level).sort((a, b) => a[0].localeCompare(b[0]))) },
    levels: { closed_document: ['L2', 'L3', 'L4'], environment: [...new Set(FAMILIES.flatMap((f) => (f.level !== undefined ? [f.level] : [])))].sort() },
    needs_input,
    cells: cellCounts,
    ambiguity: { total: ambiguous, distinct_sources: sortedSources.length, sources: sortedSources },
    robustness,
  };
}

export function coverageText(c: Coverage = buildCoverage()): string {
  return `${JSON.stringify(c, null, 2)}\n`;
}
