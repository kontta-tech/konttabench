import type { SimTerritory } from '../types';
import { BANK_RECONCILIATION } from './bankReconciliation';
import { CASH_FORECAST } from './cashForecast';
import { CIT_INSTALMENT } from './citInstalment';
import { CLOSING_ACCRUALS } from './closingAccruals';
import { DEPRECIATION } from './depreciation';
import { JOURNAL_INVOICES } from './journalInvoices';
import { OPS_347 } from './ops347';
import { OPS_349 } from './ops349';
import { PAYROLL_ACCRUAL } from './payrollAccrual';
import type { FamilySpec } from './types';
import { IGIC_QUARTER, VAT_QUARTER } from './vatQuarter';
import { WITHHOLDING_QUARTER } from './withholdingQuarter';
import { CIT_ADJUSTMENTS } from './citAdjustments';
import { INVENTORY } from './inventoryValuation';
import { ISP_CONSTRUCTION } from './ispConstruction';
import { PRORRATA } from './prorrataRegularization';
import { RECARGO } from './recargoEquivalencia';
import { VAT_RECTIFICATION } from './vatRectification';
import { WITHHOLDING_ANNUAL } from './withholdingAnnual';
import { SELF_EMPLOYED_130 } from './selfEmployed130';
import { VAT_BAD_DEBT } from './vatBadDebt';
import { LEASE_ACCOUNTING } from './leaseAccounting';
import { CAPITALISATION_RESERVE, CAPITAL_GRANTS, FX_REVALUATION, IMPORT_VAT, PROVISIONS } from './wave5';
import { CIT_QUOTA, LOAN_AMORTISED_COST, RECEIVABLE_IMPAIRMENT } from './wave6';
import { ENV_CASH_PLANNING, ENV_QUARTER_CLOSE, ENV_VAT_INSPECTION, ENV_VAT_INVESTIGATION } from './env';
import { ADVANCE_PAYMENTS, ASSET_DISPOSAL, CASH_ACCOUNTING, DEFERRED_TAX, OSS_ELECTRONIC, PLACE_OF_SUPPLY, PROFIT_DISTRIBUTION, SELF_EMPLOYED_SIMPLIFIED } from './wave9';
import { FILING_DEADLINE, NORMATIVE_RESEARCH } from './wave8';
import { EQUITY_CHANGES, EXEMPT_LEASES, IGIC_SPECIAL, OPERATING_CASH_FLOW, PARTICIPATION_EXEMPTION, PAYROLL_WITHHOLDING, RELATED_PARTY, VAT_ACCRUAL } from './wave7';

/** The generators of KonttaBench 1.0, ordered by money at risk (tax first). */
export const FAMILIES: ReadonlyArray<FamilySpec<any>> = [
  VAT_QUARTER,
  IGIC_QUARTER,
  IGIC_SPECIAL,
  WITHHOLDING_QUARTER,
  WITHHOLDING_ANNUAL,
  PAYROLL_WITHHOLDING,
  CIT_INSTALMENT,
  CIT_ADJUSTMENTS,
  PARTICIPATION_EXEMPTION,
  RELATED_PARTY,
  PRORRATA,
  RECARGO,
  ISP_CONSTRUCTION,
  VAT_RECTIFICATION,
  VAT_BAD_DEBT,
  PLACE_OF_SUPPLY,
  OSS_ELECTRONIC,
  CASH_ACCOUNTING,
  ADVANCE_PAYMENTS,
  VAT_ACCRUAL,
  EXEMPT_LEASES,
  SELF_EMPLOYED_130,
  SELF_EMPLOYED_SIMPLIFIED,
  OPS_347,
  OPS_349,
  JOURNAL_INVOICES,
  PAYROLL_ACCRUAL,
  DEPRECIATION,
  CLOSING_ACCRUALS,
  BANK_RECONCILIATION,
  CASH_FORECAST,
  INVENTORY,
  LEASE_ACCOUNTING,
  FX_REVALUATION,
  PROVISIONS,
  CAPITAL_GRANTS,
  IMPORT_VAT,
  CAPITALISATION_RESERVE,
  CIT_QUOTA,
  LOAN_AMORTISED_COST,
  RECEIVABLE_IMPAIRMENT,
  OPERATING_CASH_FLOW,
  EQUITY_CHANGES,
  DEFERRED_TAX,
  ASSET_DISPOSAL,
  PROFIT_DISTRIBUTION,
  FILING_DEADLINE,
  NORMATIVE_RESEARCH,
  ENV_VAT_INVESTIGATION,
  ENV_QUARTER_CLOSE,
  ENV_CASH_PLANNING,
  ENV_VAT_INSPECTION,
];

export function familyByGenerator(id: string): FamilySpec<any> {
  const f = FAMILIES.find((x) => x.generator === id);
  if (f === undefined) throw new Error(`unknown generator ${id}`);
  return f;
}

/**
 * Public set of 1.0: 300 instances (per generator, instances per territory it covers). The foral wave (generator @15)
 * builds most foral cells, so every generator gets one instance per territory and the six IGIC and environment
 * generators with few territories get the rest. Wave 9 rebalances over
 * 48 generators (wave 9 adds place of supply, OSS, cash accounting, advances, deferred tax, disposals, profit
 * distribution and the simplified IRPF estimation); wave 8 rebalanced over 40 generators (adding deadlines, normative research and the foral cells of wave 8); wave 7 gave giving the new high-money tax families (payroll withholding, participation exemption, VAT accrual,
 * exempt leases, related parties, IGIC special cases) their share before the accounting statements.
 */
export const PUBLIC_PLAN: Readonly<Record<string, number>> = {
  vat_quarter: 1,
  igic_quarter: 3,
  withholding_quarter: 1,
  withholding_annual: 1,
  self_employed_130: 1,
  cit_instalment: 1,
  cit_adjustments: 1,
  prorrata_regularization: 1,
  recargo_equivalencia: 1,
  reverse_charge_construction: 1,
  vat_rectification: 1,
  vat_bad_debt: 1,
  ops347: 1,
  ops349: 1,
  journal_invoices: 1,
  payroll_accrual: 1,
  depreciation: 1,
  closing_accruals: 1,
  bank_reconciliation: 1,
  cash_forecast: 1,
  inventory_valuation: 1,
  lease_accounting: 1,
  fx_revaluation: 1,
  provisions: 1,
  capital_grants: 1,
  import_vat: 1,
  capitalisation_reserve: 1,
  cit_quota: 1,
  loan_amortised_cost: 1,
  receivable_impairment: 1,
  payroll_withholding: 1,
  igic_special: 3,
  participation_exemption: 1,
  related_party_valuation: 1,
  vat_accrual: 1,
  vat_exempt_leases: 1,
  cash_flow_statement: 1,
  equity_changes: 1,
  filing_deadline: 1,
  normative_research: 1,
  place_of_supply_services: 1,
  oss_electronic_services: 1,
  vat_cash_accounting: 1,
  vat_advance_payments: 1,
  deferred_tax: 1,
  fixed_asset_disposal: 1,
  profit_distribution: 1,
  self_employed_simplified: 1,
  env_vat_investigation: 2,
  env_quarter_close: 1,
  env_cash_planning: 2,
  env_vat_inspection: 1,
};

export interface Cell {
  spec: FamilySpec<any>;
  territory: SimTerritory;
  /** 1-based index inside the cell. */
  index: number;
}

/** Every (generator, territory, index) of a plan, in a fixed order. */
export function planCells(plan: Readonly<Record<string, number>>): Cell[] {
  const out: Cell[] = [];
  for (const spec of FAMILIES) {
    const per = plan[spec.generator] ?? 0;
    for (const territory of spec.territories) for (let index = 1; index <= per; index++) out.push({ spec, territory, index });
  }
  return out;
}
