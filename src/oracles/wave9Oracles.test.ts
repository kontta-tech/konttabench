/** Hand-computed anchors for the wave 9 oracles. */
import { describe, expect, it } from 'vitest';
import { rulePack } from '../sim/rules/territories';
import { advancePayments, assetDisposal, cashAccounting, deferredTax, ossElectronic, placeOfSupply, profitDistribution, selfEmployedSimplified } from './wave9';

const COMUN = rulePack('ES-COMUN');
const amounts = (r: { claims: Array<{ metric: string; amount: bigint }> }) => Object.fromEntries(r.claims.map((c) => [c.metric, c.amount]));

describe('wave 9 oracles', () => {
  it('place of supply (69.Uno, 69.Dos d, 70.Uno.1º c)', () => {
    const b = 100_000n;
    const r = placeOfSupply({ year: 2026, quarter: 2, services: [
      { kind: 'consulting', recipient: 'business', where: 'ES', base: b }, // Spain
      { kind: 'consulting', recipient: 'business', where: 'EU', base: b }, // not located
      { kind: 'consulting', recipient: 'consumer', where: 'EU', base: b }, // Spain (69.Uno.2º)
      { kind: 'consulting', recipient: 'consumer', where: 'NON_EU', base: b }, // not located (69.Dos d)
      { kind: 'consulting', recipient: 'consumer', where: 'CANARIAS', base: b }, // Spain (exception in 69.Dos)
      { kind: 'architect_spanish_property', recipient: 'business', where: 'EU', base: b }, // Spain (70.Uno.1º c)
    ] }, COMUN);
    // Located: 4 × 1,000 € → 840 € VAT; not located: 2,000 €.
    expect(amounts(r)).toEqual({ vat_output_total: 84_000n, vat_base_not_located_in_spain: 200_000n });
  });

  it('electronic B2C services and the 10,000 € limit (70.Uno.8º, 73)', () => {
    const sales = [{ consumer_in: 'ES' as const, base: 100_000n }, { consumer_in: 'EU' as const, base: 200_000n }];
    expect(amounts(ossElectronic({ year: 2026, quarter: 1, prior_year_eu_b2c: 1_000_000n, current_year_eu_b2c: 200_000n, sales }, COMUN))).toEqual({ vat_output_total: 63_000n, oss_taxable_base: 0n });
    expect(amounts(ossElectronic({ year: 2026, quarter: 1, prior_year_eu_b2c: 1_000_001n, current_year_eu_b2c: 200_000n, sales }, COMUN))).toEqual({ vat_output_total: 21_000n, oss_taxable_base: 200_000n });
    expect(() => ossElectronic({ year: 2026, quarter: 3, prior_year_eu_b2c: 1n, current_year_eu_b2c: 1_000_001n, sales }, COMUN)).toThrow();
  });

  it('cash accounting: collection, payment and the 31 December backstop (163 terdecies)', () => {
    const r = cashAccounting({ year: 2026, quarter: 4,
      sales: [
        { issued_on: '2026-10-05', vat: 21_000n, events: [{ date: '2026-11-10', pct: 40 }] }, // 40 % → 84 €
        { issued_on: '2025-06-01', vat: 10_000n, events: [{ date: '2025-08-01', pct: 30 }] }, // 70 % at 31-12-2026 → 70 €
        { issued_on: '2026-12-20', vat: 5_000n, events: [] }, // nothing yet
      ],
      purchases: [{ issued_on: '2026-09-10', vat: 4_200n, events: [{ date: '2026-09-30', pct: 50 }, { date: '2026-10-15', pct: 50 }] }], // 21 €
    }, COMUN);
    expect(amounts(r)).toEqual({ vat_output_total: 15_400n, vat_input_deductible: 2_100n });
  });

  it('advance payments (75.Dos): only collected advances accrue early', () => {
    const r = advancePayments({ year: 2026, quarter: 2, orders: [
      { total_base: 100_000n, advances: [{ base: 30_000n, collected_on: '2026-05-02' }, { base: 20_000n, collected_on: null }], delivered_on: '2026-08-01' },
      { total_base: 50_000n, advances: [{ base: 10_000n, collected_on: '2026-02-10' }], delivered_on: '2026-06-15' },
    ] }, COMUN);
    // Q2: 300 € advance + 400 € rest of order 2 = 700 €; VAT 63 + 84 = 147 €.
    expect(amounts(r)).toEqual({ vat_accrued_base_quarter: 70_000n, vat_output_total: 14_700n });
  });

  it('deferred taxes (NRV 13ª)', () => {
    const r = deferredTax({ year: 2026, rate_bp: 2500, items: [
      { carrying_open: 100_000n, tax_base_open: 60_000n, carrying_close: 80_000n, tax_base_close: 30_000n }, // taxable 400 → 500
      { carrying_open: 50_000n, tax_base_open: 50_000n, carrying_close: 30_000n, tax_base_close: 50_000n }, // deductible 0 → 200
    ] }, COMUN);
    // DTL 125 €, DTA 50 €; expense (125 − 100) − (50 − 0) = −25 €.
    expect(amounts(r)).toEqual({ deferred_tax_liability_year_end: 12_500n, deferred_tax_asset_year_end: 5_000n, deferred_tax_expense_year: -2_500n });
  });

  it('disposal of a fixed asset (NRV 2ª.3), whole months before the month of disposal', () => {
    const r = assetDisposal({ year: 2026, cost: 1_200_000n, accumulated_open: 600_000n, annual_depreciation: 240_000n, disposal_month: 4, proceeds: 700_000n, selling_costs: 20_000n }, COMUN);
    // 3 months: 600 €; carrying 12,000 − 6,000 − 600 = 5,400 €; result 7,000 − 200 − 5,400 = 1,400 €.
    expect(amounts(r)).toEqual({ fixed_asset_depreciation_to_disposal: 60_000n, fixed_asset_disposal_result: 140_000n });
  });

  it('legal reserve and maximum dividend (LSC 273–274)', () => {
    expect(amounts(profitDistribution({ year: 2026, profit: 5_000_000n, share_capital: 10_000_000n, legal_reserve: 1_000_000n, free_reserves: 300_000n }, COMUN)))
      .toEqual({ legal_reserve_allocation: 500_000n, max_distributable_dividend: 4_800_000n });
    expect(amounts(profitDistribution({ year: 2026, profit: 5_000_000n, share_capital: 10_000_000n, legal_reserve: 2_000_000n, free_reserves: 0n }, COMUN)))
      .toEqual({ legal_reserve_allocation: 0n, max_distributable_dividend: 5_000_000n });
    expect(() => profitDistribution({ year: 2026, profit: 5_000_000n, share_capital: 10_000_000n, legal_reserve: 1_800_000n, free_reserves: 0n }, COMUN)).toThrow();
  });

  it('self-employed simplified estimation (RIRPF 30): 5 %, capped at 2,000 €', () => {
    const r = selfEmployedSimplified({ year: 2026, income: 6_000_000n, expenses: [{ amount: 2_000_000n, deductible: true }, { amount: 50_000n, deductible: false }], depreciation: 500_000n }, COMUN);
    // 60,000 − 20,000 − 5,000 = 35,000; 5 % = 1,750 €; net 33,250 €.
    expect(amounts(r)).toEqual({ irpf_hard_to_justify_expenses: 175_000n, irpf_activity_net_income: 3_325_000n });
    expect(amounts(selfEmployedSimplified({ year: 2026, income: 10_000_000n, expenses: [], depreciation: 0n }, COMUN)).irpf_hard_to_justify_expenses).toBe(200_000n);
    // Gipuzkoa follows its own art. 28.1 (wave of 2026-12-13): 20 % of a difference below 35,000 €.
    expect(amounts(selfEmployedSimplified({ year: 2026, income: 1_000_000n, expenses: [], depreciation: 0n }, rulePack('ES-SS'))).irpf_hard_to_justify_expenses).toBe(200_000n);
  });
});
