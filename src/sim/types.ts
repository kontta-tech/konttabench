/**
 * Hidden world of the KonttaBench company simulator (fiscal year 2026). Money is integer cents
 * (bigint), dates are ISO `YYYY-MM-DD`. Nothing here is shown to the candidate: families render
 * an observation layer from it, and oracles compute the expected result from it.
 */

export type SimTerritory = 'ES-COMUN' | 'ES-VI' | 'ES-BI' | 'ES-SS' | 'ES-NA' | 'ES-CN';
export const SIM_TERRITORIES: readonly SimTerritory[] = ['ES-COMUN', 'ES-VI', 'ES-BI', 'ES-SS', 'ES-NA', 'ES-CN'];

/**
 * How an invoice line is taxed. The stated rate (basis points) lives on the line; the key says
 * which rule applies.
 * - `domestic`: taxed in Spain (VAT) / Canarias (IGIC) at `rate_bp`.
 * - `exempt_insurance`: exempt insurance operation (no tax).
 * - `intra_eu_delivery`: exempt intra-EU delivery of goods (349 key E).
 * - `intra_eu_service_rendered`: B2B service to an EU business, located outside Spain (349 key S).
 * - `export`: exempt export of goods to a non-EU country.
 * - `eu_goods_acquired`: intra-EU acquisition of goods, self-assessed (349 key A).
 * - `eu_service_acquired`: service from an EU business, reverse charge (349 key I).
 */
export type TaxKey =
  | 'domestic'
  | 'exempt_insurance'
  | 'intra_eu_delivery'
  | 'intra_eu_service_rendered'
  | 'export'
  | 'eu_goods_acquired'
  | 'eu_service_acquired'
  | 'isp_construction_rendered'
  | 'isp_construction_acquired';

export type PartyRole = 'customer' | 'supplier_goods' | 'supplier_services' | 'professional' | 'landlord' | 'insurer' | 'eu_supplier_goods' | 'eu_supplier_services';

export interface Party {
  id: string;
  name: string;
  /** Spanish CIF, or EU VAT id, or foreign tax id. */
  tax_id: string;
  country: string;
  residence: 'ES' | 'EU' | 'NON_EU';
  role: PartyRole;
}

export interface InvoiceLine {
  concept: string;
  base: bigint;
  tax_key: TaxKey;
  /** Basis points of VAT/IGIC stated on the line (0 for exempt / not subject / reverse charge on the supplier's invoice). */
  rate_bp: number;
  /** Tax amount stated on the line (0 when the supplier charges none). */
  tax: bigint;
}

export interface Invoice {
  id: string;
  number: string;
  direction: 'issued' | 'received';
  party_id: string;
  date: string;
  lines: InvoiceLine[];
  /** IRPF withholding stated on the invoice (professionals, rent). */
  withholding?: { kind: 'professional' | 'rent'; rate_bp: number; amount: bigint };
  due_date: string;
  /** Null when still unpaid at the end of the simulated horizon. */
  paid_date: string | null;
  /** False when the company never received the document (it does not hold the invoice). */
  held: boolean;
}

export interface PayrollMonth {
  month: number;
  employees: number;
  gross: bigint;
  employee_ss: bigint;
  irpf: bigint;
  net: bigint;
  employer_ss: bigint;
  /** Net salaries paid on this date. */
  paid_date: string;
  /** Social security (employee + employer) paid on this date. */
  ss_paid_date: string;
  extra_pay: boolean;
}

export interface Asset {
  id: string;
  description: string;
  asset_class: string;
  acquired: string;
  /** Date it became available for use (depreciation starts). */
  in_service: string;
  cost: bigint;
  /** Part of `cost` that is land (never depreciated). */
  land: bigint;
  residual: bigint;
  life_years: number;
  disposed: string | null;
}

export interface LoanInstalment {
  n: number;
  date: string;
  interest: bigint;
  principal: bigint;
  outstanding_after: bigint;
}

export interface Loan {
  id: string;
  lender: string;
  principal: bigint;
  /** Annual nominal rate in basis points; interest accrues daily on an actual/360 basis. */
  rate_bp: number;
  start: string;
  schedule: LoanInstalment[];
}

export interface Prepayment {
  id: string;
  concept: string;
  amount: bigint;
  paid: string;
  coverage_from: string;
  coverage_to: string;
}

export interface CompanyProfile {
  name: string;
  tax_id: string;
  legal_form: 'SL' | 'SA';
  territory: SimTerritory;
  activity: string;
  activity_kind: 'services' | 'goods';
  employees: number;
  /** Net turnover of the previous year, cents. Kept under 6 M € so the general regimes apply. */
  prior_turnover: bigint;
}

export interface CompanyYear {
  seed: string;
  year: number;
  profile: CompanyProfile;
  parties: Party[];
  invoices: Invoice[];
  payroll: PayrollMonth[];
  assets: Asset[];
  loan: Loan | null;
  prepayments: Prepayment[];
  opening_cash: bigint;
}
