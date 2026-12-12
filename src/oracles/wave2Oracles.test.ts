/** Hand-computed anchors for the wave 2 oracles. */
import { describe, expect, it } from 'vitest';
import { rulePack } from '../sim/rules/territories';
import { citAdjustments } from './citAdjustments';
import { indirectTaxQuarter } from './indirectTaxQuarter';
import { inventoryValuation } from './inventoryValuation';
import { definitivePct, prorrataRegularization } from './prorrataRegularization';
import { recargoEquivalencia } from './recargoEquivalencia';
import { vatRectification } from './vatRectification';
import { withholdingAnnual } from './withholdingAnnual';

const COMUN = rulePack('ES-COMUN');
const amounts = (r: { claims: Array<{ metric: string; amount: bigint }> }) => Object.fromEntries(r.claims.map((c) => [c.metric, c.amount]));

describe('prorrata (arts. 104–105 LIVA)', () => {
  it('rounds the percentage up and regularizes against the provisional deductions', () => {
    expect(definitivePct(700n, 1000n)).toBe(70);
    expect(definitivePct(701n, 1000n)).toBe(71); // 70.1 → 71
    const r = prorrataRegularization({
      year: 2026, provisional_pct: 60,
      operations: [{ id: 'a', base: 70_100n, kind: 'with_right', illegible: false }, { id: 'b', base: 29_900n, kind: 'without_right', illegible: false }, { id: 'c', base: 50_000n, kind: 'excluded', illegible: false }],
      quarterly_input: [1_000n, 1_000n, 1_000n, 1_001n],
    }, COMUN);
    // 71 %: 4,001 × 0.71 = 2,840.71 → 2,841; provisional 600 + 600 + 600 + 600.6→601 = 2,401; regularization 440.
    expect(amounts(r)).toEqual({ vat_prorrata_deductible_year: 2_841n, vat_prorrata_regularization: 440n });
  });
});

describe('recargo de equivalencia (arts. 154–161 LIVA)', () => {
  it('charges 5.2 / 1.4 / 0.5 % only to retailers that are natural persons', () => {
    const r = recargoEquivalencia({
      year: 2026, quarter: 1,
      sales: [
        { id: '1', date: '2026-01-10', customer: 'retailer_person', lines: [{ base: 10_000n, rate_bp: 2100 }, { base: 10_000n, rate_bp: 400 }], customer_status_unknown: false },
        { id: '2', date: '2026-02-10', customer: 'retailer_company', lines: [{ base: 10_000n, rate_bp: 2100 }], customer_status_unknown: false },
        { id: '3', date: '2026-03-10', customer: 'retailer_person', lines: [{ base: 10_000n, rate_bp: 1000 }], customer_status_unknown: false },
      ],
    }, COMUN);
    // VAT: 2,100 + 400 + 2,100 + 1,000 = 5,600. Recargo: 520 + 50 + 140 = 710.
    expect(amounts(r)).toEqual({ vat_output_total: 5_600n, recargo_equivalencia_total: 710n });
  });
});

describe('construction reverse charge (art. 84.Uno.2º.f LIVA)', () => {
  it('self-assesses the received works and charges nothing on the certifications', () => {
    const r = indirectTaxQuarter({ tax: 'IVA', year: 2026, quarter: 1, docs: [
      { id: 'S', direction: 'issued', date: '2026-01-10', held: true, illegible: false, lines: [{ base: 100_000n, tax_key: 'isp_construction_rendered', rate_bp: 0 }] },
      { id: 'R', direction: 'received', date: '2026-01-11', held: true, illegible: false, lines: [{ base: 40_000n, tax_key: 'isp_construction_acquired', rate_bp: 0 }] },
      { id: 'M', direction: 'received', date: '2026-01-12', held: true, illegible: false, lines: [{ base: 10_000n, tax_key: 'domestic', rate_bp: 2100 }] },
    ] }, COMUN);
    expect(amounts(r)).toEqual({ vat_output_total: 8_400n, vat_input_deductible: 8_400n + 2_100n, vat_result: -2_100n });
  });
});

describe('VAT rectifications (arts. 89.Cinco, 114.Dos.1º LIVA)', () => {
  const base = { year: 2026, quarter: 2, docs: [{ id: 'S', direction: 'issued' as const, date: '2026-04-10', base: 10_000n, rate_bp: 2100 }] };
  it('stated convention: the reduction goes in this return', () => {
    const r = vatRectification({ ...base, rectification: { id: 'F1', kind: 'output_reduction', date: '2026-05-01', tax_delta: 500n }, convention_stated: true }, COMUN);
    expect(amounts(r)).toEqual({ vat_output_total: 1_600n, vat_input_deductible: 0n, vat_result: 1_600n });
  });
  it('no convention: two interpretations with their citations', () => {
    const r = vatRectification({ ...base, rectification: { id: 'P1', kind: 'input_increase', date: '2026-05-01', tax_delta: 300n }, convention_stated: false }, COMUN);
    expect(r.claims).toEqual([]);
    expect(r.ambiguity!.interpretations.map((i) => i.claims.find((c) => c.metric === 'vat_result')!.amount)).toEqual([1_800n, 2_100n]);
    expect(r.ambiguity!.interpretations[0]!.citations[0]!.source).toContain('114.Dos.1º');
  });
});

describe('CIT adjustments (arts. 12.3.e, 13.1, 15 LIS)', () => {
  const imp = (id: string, due: string, over: Record<string, unknown> = {}) => ({ id, amount: 1_000n, due_date: due, debtor: 'private' as const, concurso: false, claimed_in_court: false, global_estimate: false, facts_unknown: false, ...over });
  const input = {
    year: 2026, accounting_result: 100_000n, net_turnover: 1_000_000n,
    expenses: [{ id: 'a', kind: 'cit_expense' as const, amount: 5_000n }, { id: 'b', kind: 'fine' as const, amount: 300n }, { id: 'c', kind: 'customer_gifts' as const, amount: 12_000n }, { id: 'd', kind: 'other' as const, amount: 9_999n }],
    impairments: [imp('ok', '2026-06-30'), imp('late', '2026-07-01'), imp('pub', '2026-01-10', { debtor: 'public_entity' }), imp('conc', '2026-11-10', { concurso: true })],
    small_assets: [{ id: 's', cost: 20_000n, accounting_depreciation: 2_000n }],
    free_depreciation_applied: false as boolean | null,
  };
  it('adds back tax, fines, gifts above 1 % and non-deductible impairments', () => {
    // 5,000 + 300 + (12,000 − 10,000) + late 1,000 + public 1,000 = 9,300; '2026-06-30' + 6 months = 2026-12-30 ≤ year end → deductible.
    expect(amounts(citAdjustments(input, COMUN))).toEqual({ cit_positive_adjustments: 9_300n, cit_negative_adjustments: 0n, cit_taxable_base: 109_300n });
    expect(amounts(citAdjustments({ ...input, free_depreciation_applied: true }, COMUN)).cit_negative_adjustments).toBe(18_000n);
  });
  it('unstated free depreciation is an ambiguity with both readings', () => {
    const r = citAdjustments({ ...input, free_depreciation_applied: null }, COMUN);
    expect(r.ambiguity!.interpretations.map((i) => i.claims.find((c) => c.metric === 'cit_taxable_base')!.amount)).toEqual([91_300n, 109_300n]);
  });
  it('is not available in the foral territories', () => {
    expect(() => citAdjustments(input, rulePack('ES-SS'))).toThrow();
  });
});

describe('inventory (PGC NRV 10ª.1.3)', () => {
  const inv = { year: 2026, opening: { units: 10, cost: 1_000n }, moves: [{ date: '2026-02-01', kind: 'purchase' as const, units: 10, cost: 2_000n }, { date: '2026-03-01', kind: 'sale' as const, units: 15 }] };
  it('weighted average and FIFO', () => {
    // WA: 3,000 / 20 units; closing 5 units = 750; COGS 2,250. FIFO: sells 10 @100 + 5 @200 = 2,000; closing 1,000.
    expect(amounts(inventoryValuation({ ...inv, method: 'weighted_average' }, COMUN))).toEqual({ inventory_closing_value: 750n, cost_of_goods_sold: 2_250n });
    expect(amounts(inventoryValuation({ ...inv, method: 'fifo' }, COMUN))).toEqual({ inventory_closing_value: 1_000n, cost_of_goods_sold: 2_000n });
    expect(inventoryValuation({ ...inv, method: null }, COMUN).ambiguity!.interpretations.map((i) => i.id)).toEqual(['weighted_average', 'fifo']);
  });
});

describe('annual withholding summary (art. 108.2 RIRPF)', () => {
  it('covers income paid in the calendar year', () => {
    const r = withholdingAnnual({ year: 2026, payroll: [
      { month: 0, gross: 1_000n, irpf: 100n, paid_date: '2026-01-03', payment_unobservable: false },
      { month: 12, gross: 2_000n, irpf: 300n, paid_date: '2027-01-03', payment_unobservable: false },
    ], invoices: [{ id: 'p', kind: 'professional', base: 10_000n, rate_bp: 1500, paid_date: '2026-12-30', payment_unobservable: false }, { id: 'l', kind: 'rent', base: 5_000n, rate_bp: 1900, paid_date: '2027-01-02', payment_unobservable: false }] }, COMUN);
    expect(amounts(r)).toEqual({ wht_employment_base: 1_000n, wht_employment_amount: 100n, wht_professional_base: 10_000n, wht_professional_amount: 1_500n, wht_rent_base: 0n, wht_rent_amount: 0n });
  });
});

describe('wave 3: modelo 130 (RIRPF art. 110, 2026 version)', () => {
  it('20 % of the cumulative net yield minus what should have been paid before; never negative', async () => {
    const { selfEmployed130 } = await import('./selfEmployed130');
    const q = (income: bigint, expenses: bigint) => ({ income, expenses, expenses_unknown: false });
    const input = { year: 2026, quarter: 3, quarters: [q(100_000n, 60_000n), q(50_000n, 80_000n), q(200_000n, 100_000n), q(0n, 0n)], prior_year_net_yield: 2_000_000n };
    // Q1: 20 % × 40,000 = 8,000. Q2: cum 10,000 → 2,000 − 8,000 < 0 → 0. Q3: cum 110,000 → 22,000 − 8,000 = 14,000.
    expect(amounts(selfEmployed130(input, COMUN))).toEqual({ irpf_instalment_130: 14_000n });
    expect(amounts(selfEmployed130({ ...input, quarter: 2 }, COMUN))).toEqual({ irpf_instalment_130: 0n });
    expect(() => selfEmployed130({ ...input, prior_year_net_yield: 1_000_000n }, COMUN)).toThrow();
    expect(() => selfEmployed130(input, rulePack('ES-NA'))).toThrow();
  });
});

describe('wave 3: VAT bad debts (art. 80 LIVA)', () => {
  it('time window, claim, exclusions and partial payments; six months vs one year', async () => {
    const { vatBadDebt } = await import('./vatBadDebt');
    const c = (id: string, accrual: string, over: Record<string, unknown> = {}) => ({ id, accrual, base: 10_000n, vat: 2_100n, paid: 0n, buyer: 'business' as const, claimed: true, public_certificate: false, secured: false, bank_guaranteed_or_insured: false, related: false, ...over });
    const credits = [
      c('a', '2025-08-01'), // 1 year: 2026-08-01..2027-02-01 → ok; 6 months: window 2026-02-01..2026-08-01 → closed
      c('b', '2026-03-01'), // 6 months: 2026-09-01..2027-03-01 → ok; 1 year: not yet
      c('c', '2025-08-01', { related: true }),
      c('d', '2025-08-01', { claimed: false }),
      c('e', '2025-08-01', { paid: 6_050n }), // half of 12,100 paid → 1,050
    ];
    const base = { as_of: '2026-10-01', credits };
    expect(amounts(vatBadDebt({ ...base, period_months: 12 }, COMUN))).toEqual({ vat_bad_debt_reducible: 2_100n + 1_050n });
    expect(amounts(vatBadDebt({ ...base, period_months: 6 }, COMUN))).toEqual({ vat_bad_debt_reducible: 2_100n });
    const amb = vatBadDebt({ ...base, period_months: null }, COMUN);
    // Audit D2: a third reading, the period chosen credit by credit (a by one year, b by six months): 2,100 + 1,050 + 2,100.
    expect(amb.ambiguity!.interpretations.map((i) => [i.id, i.claims[0]!.amount])).toEqual([['six_months', 2_100n], ['one_year', 3_150n], ['per_credit', 5_250n]]);
  });
});

describe('wave 4: Navarra corporate tax adjustments (LF 26/2016 arts. 20 and 23.1)', () => {
  it('same add-backs for tax, fines, donations and impairments; attentions and free depreciation are refused', () => {
    const NA = rulePack('ES-NA');
    const imp = (id: string, due: string, over: Record<string, unknown> = {}) => ({ id, amount: 1_000n, due_date: due, debtor: 'private' as const, concurso: false, claimed_in_court: false, global_estimate: false, facts_unknown: false, ...over });
    const input = {
      year: 2026, accounting_result: 50_000n, net_turnover: 1_000_000n,
      expenses: [{ id: 'a', kind: 'cit_expense' as const, amount: 4_000n }, { id: 'b', kind: 'donation' as const, amount: 700n }],
      impairments: [imp('ok', '2026-05-10'), imp('late', '2026-09-10'), imp('rel', '2026-01-10', { debtor: 'related' }), imp('glob', '2026-01-10', { global_estimate: true })],
      small_assets: [], free_depreciation_applied: false as boolean | null,
    };
    // 4,000 + 700 + late 1,000 + related 1,000 + global 1,000 = 7,700.
    expect(amounts(citAdjustments(input, NA))).toEqual({ cit_positive_adjustments: 7_700n, cit_negative_adjustments: 0n, cit_taxable_base: 57_700n });
    expect(() => citAdjustments({ ...input, expenses: [...input.expenses, { id: 'g', kind: 'customer_gifts' as const, amount: 1n }] }, NA)).toThrow();
  });
});

describe('wave 4: lease accounting (PGC NRV 8ª)', () => {
  it('present value at the implicit rate and effective interest', async () => {
    const { leaseAccounting, presentValue } = await import('./leaseAccounting');
    // Two payments of 10,000 and option 0 at 1 % a month: 10,000/1.01 + 10,000/1.0201 = 9,900.99 + 9,802.96 = 19,703.95 → 19,704.
    expect(presentValue(10_000n, 2, 0n, 100)).toBe(19_704n);
    const r = leaseAccounting({ year: 2026, finance: { fair_value: 19_704n, payment: 10_000n, months: 2, purchase_option: 0n, monthly_rate_bp: 100, first_payment_month: 11, amount_unknown: false }, operating: { monthly_rent: 500n, first_month: 3, last_month: 5 } }, COMUN);
    // Nov: interest 197.04 → 197; balance 19,704 + 197 − 10,000 = 9,901. Dec: interest 99.01 → 99; balance 0.
    expect(amounts(r)).toEqual({ lease_liability_initial: 19_704n, lease_interest_expense_year: 296n, lease_liability_year_end: 0n, operating_lease_expense_year: 1_500n });
  });
});

describe('wave 5 oracles', () => {
  it('foreign currency (NRV 11ª), provisions (NRV 15ª), grants (NRV 18ª), import base (LIVA 83), capitalisation (LIS 25)', async () => {
    const w = await import('./wave5');
    // Receivable 1,000.00 USD at 0.9000 settled at 0.9200 (+20.00 €); payable 500.00 at 0.9100 open, closing 0.9300 (−10.00 €).
    const fx = w.fxRevaluation({ year: 2026, closing_rate_e4: 9_300, items: [{ id: 'a', side: 'receivable', amount_fc: 100_000n, initial_rate_e4: 9_000, settled_rate_e4: 9_200 }, { id: 'b', side: 'payable', amount_fc: 50_000n, initial_rate_e4: 9_100, settled_rate_e4: null }] }, COMUN);
    expect(amounts(fx)).toEqual({ fx_differences_net: 1_000n, fx_receivables_year_end: 0n, fx_payables_year_end: 46_500n });
    // 10,000.00 € in 2 years at 5 %: 9,070.29; a year earlier: 8,638.38; unwinding 431.91. Short-term 500.00 undiscounted.
    const pr = w.provisions({ year: 2026, rate_bp: 500, provisions: [{ id: 'p', estimate: 1_000_000n, years_left_end: 2, recognised_prior_year: true, discount: true }, { id: 's', estimate: 50_000n, years_left_end: 0, recognised_prior_year: false, discount: false }] }, COMUN);
    expect(amounts(pr)).toEqual({ provisions_year_end: 907_029n + 50_000n, provisions_financial_expense_year: 907_029n - 863_838n });
    // Grant 30 % of an asset of 100,000.00 with 10,000.00 depreciation → 3,000.00.
    expect(amounts(w.capitalGrants({ year: 2026, grants: [{ id: 'g', grant: 3_000_000n, depreciable: 10_000_000n, depreciation_year: 1_000_000n }] }, COMUN))).toEqual({ grant_income_year: 300_000n });
    // Base 10,000 + 500 + 300 (after-destination 200 excluded) = 10,800 → VAT 2,268.
    expect(amounts(w.importVat({ customs_value: 10_000n, duties: 500n, costs_to_first_destination: 300n, costs_after_first_destination: 200n, rate_bp: 2100, date: '2026-05-05', document_received: '2026-05-05', quarter_end: '2026-06-30' }, COMUN))).toEqual({ import_vat_base: 10_800n, import_vat_amount: 2_268n, import_vat_deductible_quarter: 2_268n });
    expect(amounts(w.importVat({ customs_value: 10_000n, duties: 500n, costs_to_first_destination: 300n, costs_after_first_destination: 0n, rate_bp: 2100, date: '2026-05-05', document_received: null, quarter_end: '2026-06-30' }, COMUN)).import_vat_deductible_quarter).toBe(0n);
    // Increase: (100 + 500 + 80 − 0) − (100 + 420) = 160 → 20 % = 32; cap 20 % of 100 = 20 → 20.
    const cap = w.capitalisationReserve({ year: 2026, base_before: 100n, small_turnover: false, start: { capital: 100n, legal_reserve: 10n, voluntary_reserves: 420n, prior_result: 100n }, end: { capital: 100n, legal_reserve: 30n, voluntary_reserves: 580n, result: 90n }, contributions_in_year: 0n }, COMUN);
    expect(amounts(cap)).toEqual({ cit_capitalisation_reduction: 20n });
    expect(amounts(w.capitalisationReserve({ year: 2026, base_before: 1_000n, small_turnover: true, start: { capital: 100n, legal_reserve: 0n, voluntary_reserves: 0n, prior_result: 0n }, end: { capital: 150n, legal_reserve: 0n, voluntary_reserves: 0n, result: 0n }, contributions_in_year: 50n }, COMUN))).toEqual({ cit_capitalisation_reduction: 0n });
  });
});

describe('wave 6 oracles', () => {
  it('2026 corporate tax rates (DT 44ª.2 Ley 27/2014, art. 101)', async () => {
    const { citQuota } = await import('./wave6');
    // < 1 M €: 50,000 × 19 % + 50,000 × 21 % = 9,500 + 10,500 = 20,000.00 €.
    expect(amounts(citQuota({ year: 2026, taxable_base: 10_000_000n, prior_turnover: 50_000_000n }, COMUN)).cit_cuota_integra).toBe(2_000_000n);
    expect(amounts(citQuota({ year: 2026, taxable_base: 10_000_000n, prior_turnover: 500_000_000n }, COMUN)).cit_cuota_integra).toBe(2_300_000n);
    expect(amounts(citQuota({ year: 2026, taxable_base: 10_000_000n, prior_turnover: 1_000_000_000n }, COMUN)).cit_cuota_integra).toBe(2_500_000n);
    expect(() => citQuota({ year: 2026, taxable_base: 1n, prior_turnover: 1n }, rulePack('ES-BI'))).toThrow();
  });
  it('amortised cost: effective monthly rate to 8 decimals, monthly interest rounded to the cent', async () => {
    const { effectiveMonthlyRate8, loanAmortisedCost } = await import('./wave6');
    // 1000 -> 1100 in one month: exactly 10 %.
    expect(effectiveMonthlyRate8(1000n, [1100n])).toBe(10_000_000n);
    // 1000.00 € repaid with two payments of 600.00 €: 6x² + 6x − 10 = 0, x = 1/(1+r) -> r = 0.13066239 (8 decimals).
    expect(effectiveMonthlyRate8(100_000n, [60_000n, 60_000n])).toBe(13_066_239n);
    const one = loanAmortisedCost({ year: 2026, principal: 100_000n, fees: 0n, payments: [60_000n, 60_000n], start_month: 12, fees_unknown: false }, COMUN);
    // December only: 1000.00 × 0.13066239 = 130.66239 -> 130.66 €; balance 1000.00 + 130.66 − 600.00 = 530.66 €.
    expect(amounts(one)).toEqual({ loan_initial_carrying_amount: 100_000n, loan_interest_expense_year: 13_066n, loan_carrying_amount_year_end: 53_066n });
    expect(one.claims.find((c) => c.metric === 'loan_interest_expense_year')!.tolerance).toBe(10n);
    const both = loanAmortisedCost({ year: 2026, principal: 100_000n, fees: 0n, payments: [60_000n, 60_000n], start_month: 11, fees_unknown: false }, COMUN);
    // 530.66 × 0.13066239 = 69.3373... -> 69.34 €; balance 0.00 €; total interest 200.00 €.
    expect(amounts(both)).toEqual({ loan_initial_carrying_amount: 100_000n, loan_interest_expense_year: 20_000n, loan_carrying_amount_year_end: 0n });
  });
  it('receivable impairment: nominal minus expected recovery where there is evidence', async () => {
    const { receivableImpairment } = await import('./wave6');
    const r = receivableImpairment({ year: 2026, receivables: [{ id: 'a', nominal: 1_000n, evidence: true, expected_recovery: 400n, recovery_unknown: false }, { id: 'b', nominal: 500n, evidence: false, expected_recovery: 500n, recovery_unknown: false }] }, COMUN);
    expect(amounts(r)).toEqual({ receivable_impairment_loss: 600n, receivables_net_year_end: 900n });
  });
  it('Navarra gifts (23.2.b), hospitality (23.2.a) and free depreciation (18.1.e)', () => {
    const NA = rulePack('ES-NA');
    const input = {
      year: 2026, accounting_result: 10_000n, net_turnover: 10_000_000n,
      expenses: [{ id: 'g1', kind: 'na_gift' as const, amount: 40_000n, documented_recipient: true }, { id: 'g2', kind: 'na_gift' as const, amount: 20_000n, documented_recipient: false }, { id: 'h', kind: 'na_hospitality' as const, amount: 100_000n }],
      impairments: [], small_assets: [{ id: 's', cost: 150_000n, accounting_depreciation: 15_000n }], free_depreciation_applied: true as boolean | null,
    };
    // Gifts: 400 − 300 = 100 €; undocumented 200 € whole; hospitality half of 1,000 € = 500 €. Free depreciation 1,500 − 150 = 1,350 €.
    expect(amounts(citAdjustments(input, NA))).toEqual({ cit_positive_adjustments: 10_000n + 20_000n + 50_000n, cit_negative_adjustments: 135_000n, cit_taxable_base: 10_000n + 80_000n - 135_000n });
    expect(citAdjustments({ ...input, free_depreciation_applied: null }, NA).ambiguity!.interpretations[0]!.citations[0]!.source).toBe('Ley Foral 26/2016, art. 18.1.e)');
  });
});
