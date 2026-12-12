/**
 * Round-2 audit R4: a `needs_input` answer must ask about the fact that is actually missing or contradictory. Each
 * case code maps to the context facts (published enum, `CONTEXT_FACT_IDS`) a relevant question may name; a question
 * about any other fact does not satisfy the case. Codes without an entry cannot produce a needs_input case.
 */
import type { CONTEXT_FACT_IDS } from '../candidateResponse';

type Fact = (typeof CONTEXT_FACT_IDS)[number];

/**
 * Equivalence groups (round-3 audit N4): facts under which a professional would file the same question. A case
 * accepts the union of the groups that would actually resolve it, never every fact.
 */
const G = {
  /** The invoices themselves: issued, received, or whether the set is complete. */
  invoices: ['facturas.emitidas', 'facturas.recibidas', 'facturas.completitud'],
  /** Customer-side documents: a sale, a receivable, a customer's situation. */
  sales: ['facturas.emitidas'],
  /** Supplier-side documents. */
  purchases: ['facturas.recibidas'],
  /** Collections and payments as the bank shows them. */
  bank: ['bancos.movimientos'],
  /** Fixed assets and financial holdings (inmovilizado material, intangible and financiero). */
  assets: ['activos.inmovilizado'],
  /** Loans and financing. */
  loans: ['prestamos'],
  /** Payroll. */
  payroll: ['nominas'],
  /** Filed returns and approved annual accounts. */
  filings: ['modelos.presentados'],
  /** How the company treats an item: a decision, an appraisal, a report, a resolution, minutes. */
  decisions: ['decisiones.tratamientos'],
  /** Treasury commitments and balances. */
  treasury: ['tesoreria.compromisos', 'bancos.saldo', 'bancos.movimientos'],
} as const satisfies Record<string, readonly Fact[]>;
type Group = keyof typeof G;
const of = (...groups: Group[]): readonly Fact[] => [...new Set(groups.flatMap((g) => G[g]))];

export const QUESTION_FACTS: Readonly<Record<string, readonly Fact[]>> = {
  // Invoices and VAT/IGIC
  VAT: of('invoices'), IGIC: of('invoices'), ISP: of('invoices'), POS: of('invoices'), EXL: of('invoices', 'decisions'), ACR: of('invoices'), JRN: of('invoices'), IMP: of('invoices'), OSS: of('invoices'), IGS: of('invoices'), BAD: of('invoices', 'bank', 'decisions'), '347': of('invoices'), '349': of('invoices'), RECT: of('invoices'),
  PRO: of('invoices', 'decisions'), RE: of('invoices', 'decisions'),
  RECC: of('invoices', 'bank'), ANT: of('invoices', 'bank'),
  // Payroll and withholding
  PAY: of('payroll'), PWT: of('payroll'), WHT: of('payroll', 'purchases', 'bank'), WHA: of('payroll', 'purchases', 'bank'),
  // Assets, loans, closing
  DEP: of('assets', 'purchases', 'decisions'), BAJ: of('assets', 'sales', 'decisions'), DTX: of('assets', 'filings', 'decisions'), LEA: of('assets', 'loans', 'decisions'), LAC: of('loans', 'bank'),
  CLO: of('purchases', 'decisions'), INV: of('purchases', 'invoices'),
  REC: of('bank', 'invoices'), FX: of('invoices', 'bank'),
  RIM: of('sales', 'bank', 'decisions'), PRV: of('decisions'), GRA: of('decisions', 'assets', 'bank'),
  // Corporate income tax and statements
  PEX: of('assets', 'decisions', 'filings'), RPV: of('assets', 'invoices', 'decisions'), CQ: of('filings', 'decisions', 'sales'), CIT: of('filings', 'decisions'),
  ADJ: of('sales', 'assets', 'decisions', 'filings'), CAP: of('filings', 'decisions'), DIV: of('filings', 'decisions'), ECPN: of('decisions', 'filings'),
  EFE: of('filings', 'bank', 'sales', 'decisions'),
  // Self-employed and cash
  '130': of('invoices', 'filings'), EDS: of('invoices', 'decisions'),
  FC: of('treasury'),
};

/** `required_questions` of a needs_input case of this code (any listed fact satisfies it). */
export function requiredQuestions(code: string): Array<{ fact: string; any_of: string[] }> {
  const facts = QUESTION_FACTS[code.replace(/^IRPF/, '')];
  if (facts === undefined || facts.length === 0) throw new Error(`case code ${code}: no context facts defined for its needs_input questions`);
  return [{ fact: facts[0]!, any_of: [...facts] }];
}
