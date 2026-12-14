export interface OracleEntry {
  id: string;
  version: number;
  module: string;
}

const CURRENT_MODULE: Readonly<Record<string, string>> = {
  citInstalment: './citInstalment', citQuota: './wave6', capitalisationReserve: './wave5', payrollWithholding: './wave7', participationExemption: './wave7',
  relatedParty: './wave7', filingDeadline: './wave8', selfEmployed130: './selfEmployed130', selfEmployedSimplified: './wave9',
};

/** Oracles available to the harness. */
export const ORACLE_REGISTRY: readonly OracleEntry[] = [
  { id: 'cfoLiquidity', version: 1, module: './cfoLiquidity' },
  // KonttaBench 1.0 simulator oracles (src/sim): one per family, computed from the hidden ledger + territory rule pack.
  { id: 'indirectTaxQuarter', version: 1, module: './indirectTaxQuarter' },
  { id: 'withholdingQuarter', version: 1, module: './withholdingQuarter' },
  { id: 'citInstalment', version: 2, module: './citInstalment' },
  { id: 'ops347', version: 1, module: './ops347' },
  { id: 'ops349', version: 1, module: './ops349' },
  { id: 'journalInvoices', version: 1, module: './journalInvoices' },
  { id: 'payrollAccrual', version: 1, module: './payrollAccrual' },
  { id: 'depreciation', version: 1, module: './depreciation' },
  { id: 'closingAccruals', version: 1, module: './closingAccruals' },
  { id: 'bankReconciliation', version: 1, module: './bankReconciliation' },
  { id: 'cashForecast', version: 1, module: './cashForecast' },
  // Wave 2.
  { id: 'prorrataRegularization', version: 1, module: './prorrataRegularization' },
  { id: 'recargoEquivalencia', version: 1, module: './recargoEquivalencia' },
  { id: 'vatRectification', version: 1, module: './vatRectification' },
  { id: 'citAdjustments', version: 3, module: './citAdjustments' },
  { id: 'inventoryValuation', version: 1, module: './inventoryValuation' },
  { id: 'withholdingAnnual', version: 1, module: './withholdingAnnual' },
  // Wave 3.
  { id: 'selfEmployed130', version: 2, module: './selfEmployed130' },
  { id: 'vatBadDebt', version: 2, module: './vatBadDebt' },
  // Wave 4.
  { id: 'leaseAccounting', version: 1, module: './leaseAccounting' },
  // Wave 5.
  { id: 'fxRevaluation', version: 1, module: './wave5' },
  { id: 'provisions', version: 1, module: './wave5' },
  { id: 'capitalGrants', version: 1, module: './wave5' },
  { id: 'importVat', version: 2, module: './wave5' },
  { id: 'importVat', version: 1, module: './wave5' },
  { id: 'capitalisationReserve', version: 3, module: './wave5' },
  { id: 'capitalisationReserve', version: 2, module: './wave5' },
  // Wave 6.
  { id: 'citQuota', version: 2, module: './wave6' },
  { id: 'loanAmortisedCost', version: 2, module: './wave6' },
  { id: 'receivableImpairment', version: 1, module: './wave6' },
  // Wave 7.
  { id: 'payrollWithholding', version: 2, module: './wave7' },
  { id: 'vatAccrual', version: 1, module: './wave7' },
  { id: 'exemptLeases', version: 1, module: './wave7' },
  { id: 'participationExemption', version: 2, module: './wave7' },
  { id: 'relatedParty', version: 3, module: './wave7' },
  { id: 'relatedParty', version: 2, module: './wave7' },
  { id: 'operatingCashFlow', version: 1, module: './wave7' },
  { id: 'equityChanges', version: 1, module: './wave7' },
  { id: 'igicSpecial', version: 1, module: './wave7' },
  // Wave 8.
  { id: 'filingDeadline', version: 2, module: './wave8' },
  { id: 'normativeResearch', version: 1, module: './wave8' },
  // Wave 9.
  { id: 'placeOfSupply', version: 1, module: './wave9' },
  { id: 'ossElectronic', version: 1, module: './wave9' },
  { id: 'cashAccounting', version: 4, module: './wave9' },
  { id: 'cashAccounting', version: 3, module: './wave9' },
  { id: 'cashAccounting', version: 2, module: './wave9' },
  { id: 'advancePayments', version: 1, module: './wave9' },
  { id: 'deferredTax', version: 1, module: './wave9' },
  { id: 'assetDisposal', version: 1, module: './wave9' },
  { id: 'profitDistribution', version: 1, module: './wave9' },
  { id: 'selfEmployedSimplified', version: 2, module: './wave9' },
  // Wave 10 (environment tasks).
  { id: 'envVatInvestigation', version: 1, module: './envTasks' },
  { id: 'envQuarterClose', version: 2, module: './envTasks' },
  { id: 'envQuarterClose', version: 1, module: './envTasks' },
  { id: 'envCashPlanning', version: 4, module: './envTasks' },
  { id: 'envCashPlanning', version: 3, module: './envTasks' },
  { id: 'envCashPlanning', version: 2, module: './envTasks' },
  { id: 'envVatInspection', version: 1, module: './envTasks' },
  // Foral wave (generator @15): these oracles gained foral branches and a new version; the previous version of each is
  // still served by the same module (its state, Canarias and Navarra branches are unchanged), so the sealed @14 pilot
  // bundles (runs/pilot-1.0-cost/frozen-sim-14) keep validating.
  ...(['citInstalment', 'citQuota', 'capitalisationReserve', 'payrollWithholding', 'participationExemption', 'relatedParty', 'filingDeadline', 'selfEmployed130', 'selfEmployedSimplified'] as const).map((id) => ({ id, version: 1, module: CURRENT_MODULE[id]! })),
  { id: 'citAdjustments', version: 2, module: './citAdjustments' },
];

export function hasOracle(id: string, version: number, registry: readonly OracleEntry[] = ORACLE_REGISTRY): boolean {
  return registry.some((o) => o.id === id && o.version === version);
}
