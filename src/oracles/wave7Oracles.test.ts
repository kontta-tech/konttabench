/** Hand-computed anchors for the wave 7 oracles (figures worked out in the comments, not by the oracle). */
import { describe, expect, it } from 'vitest';
import { rulePack } from '../sim/rules/territories';
import { equityChanges, exemptLeases, igicSpecial, operatingCashFlow, participationExemption, payrollWithholding, relatedParty, scale85, vatAccrual } from './wave7';

const COMUN = rulePack('ES-COMUN');
const CN = rulePack('ES-CN');
const amounts = (r: { claims: Array<{ metric: string; amount: bigint }> }) => Object.fromEntries(r.claims.map((c) => [c.metric, c.amount]));

describe('wave 7 oracles', () => {
  it('payroll withholding: RIRPF arts. 83–86', () => {
    // Scale of art. 85.1 at the bracket edges: 12,450 € → 2,365.50 €; 5,550 € × 19 % = 1,054.50 €.
    expect(scale85(1_245_000n)).toBe(236_550n);
    expect(scale85(555_000n)).toBe(105_450n);
    // 12 × 4,000 € = 48,000 €; SS 3,048 €; base 48,000 − 3,048 − 2,000 = 42,952 €.
    // Scale: 8,725.50 + (42,952 − 35,200) × 37 % = 8,725.50 + 2,868.24 = 11,593.74; minus 1,054.50 = 10,539.24 €.
    // Rate 10,539.24 / 48,000 = 21.9568 % → 21.96 %; per payment 4,000 × 21.96 % = 878.40 €.
    const r = payrollWithholding({ year: 2026, payment: 400_000n, payments_per_year: 12, employee_ss: 304_800n, ss_unknown: false }, COMUN);
    expect(amounts(r)).toEqual({ payroll_withholding_base: 4_295_200n, payroll_withholding_quota: 1_053_924n, payroll_withholding_per_payment: 87_840n });
    expect(payrollWithholding({ year: 2026, payment: 400_000n, payments_per_year: 12, employee_ss: 0n, ss_unknown: true }, COMUN).status).toBe('needs_input');
    // Álava and Bizkaia: 48,000 € falls in 44,560.01–48,060 → 19 %; Navarra: «más de 41.250» → 20 %.
    for (const t of ['ES-VI', 'ES-BI'] as const) expect(amounts(payrollWithholding({ year: 2026, payment: 400_000n, payments_per_year: 12, employee_ss: 304_800n, ss_unknown: false }, rulePack(t)))).toEqual({ payroll_withholding_per_payment: 76_000n });
    expect(amounts(payrollWithholding({ year: 2026, payment: 400_000n, payments_per_year: 12, employee_ss: 304_800n, ss_unknown: false }, rulePack('ES-NA')))).toEqual({ payroll_withholding_per_payment: 80_000n });
    // Navarra 25,500 € → «más de 25.250» 13,3 %: 2,125 × 13.3 % = 282.63 €.
    expect(amounts(payrollWithholding({ year: 2026, payment: 212_500n, payments_per_year: 12, employee_ss: 0n, ss_unknown: false }, rulePack('ES-NA')))).toEqual({ payroll_withholding_per_payment: 28_263n });
  });

  it('VAT accrual: delivery, performance, exigibility and advance collection (art. 75)', () => {
    const r = vatAccrual({ year: 2026, quarter: 2, date_unknown: false, ops: [
      { kind: 'goods', base: 100_000n, delivered_on: '2026-03-28', invoiced_on: '2026-04-02' }, // Q1: delivered in March
      { kind: 'service', base: 200_000n, completed_on: '2026-06-30', invoiced_on: '2026-07-05' }, // Q2
      { kind: 'continuous', parts: [{ base: 50_000n, payable_on: '2026-05-01' }, { base: 50_000n, payable_on: '2026-08-01' }] }, // 500 in Q2
      { kind: 'advance', advance_base: 30_000n, collected_on: '2026-05-10', rest_base: 70_000n, delivered_on: '2026-07-15' }, // 300 in Q2
    ] }, COMUN);
    // Base 2,000 + 500 + 300 = 2,800 €; VAT 420 + 105 + 63 = 588 €.
    expect(amounts(r)).toEqual({ vat_accrued_base_quarter: 280_000n, vat_output_total: 58_800n });
  });

  it('exempt dwelling leases (20.Uno.23º) and no deduction for a purely exempt lessor (94.Uno)', () => {
    const mixed = exemptLeases({ year: 2026, quarter: 1, input_vat: 10_000n, kind_unknown: false, leases: [
      { kind: 'dwelling', base: 80_000n }, { kind: 'dwelling_with_garage', base: 90_000n }, { kind: 'parking_land', base: 10_000n }, { kind: 'premises', base: 100_000n }, { kind: 'sublet', base: 120_000n },
    ] }, COMUN);
    // Exempt 800 + 900 = 1,700 €; taxed 100 + 1,000 + 1,200 at 21 % = 21 + 210 + 252 = 483 €; no deduction asked.
    expect(amounts(mixed)).toEqual({ vat_exempt_operations_base: 170_000n, vat_output_total: 48_300n });
    const pure = exemptLeases({ year: 2026, quarter: 1, input_vat: 10_000n, kind_unknown: false, leases: [{ kind: 'dwelling', base: 80_000n }] }, COMUN);
    expect(amounts(pure)).toEqual({ vat_exempt_operations_base: 80_000n, vat_output_total: 0n, vat_input_deductible: 0n });
  });

  it('participation exemption: 5 %, one year, 10 % foreign tax, 95 % and the 21.11 full exemption', () => {
    const base = { months_held: 24, completes_year: true, foreign: false, foreign_nominal_rate_bp: 0, incorporated: 2000, wholly_owned_since_incorporation: false };
    const r = participationExemption({ year: 2026, prior_turnover: 1_000_000_000n, holding_unknown: false, dividends: [
      { ...base, amount: 10_000_000n, holding_bp: 1000 }, // 95 % → 95,000
      { ...base, amount: 5_000_000n, holding_bp: 300 }, // below 5 % → 0
      { ...base, amount: 2_000_000n, holding_bp: 6000, months_held: 6, completes_year: true }, // completed later → 19,000
      { ...base, amount: 1_000_000n, holding_bp: 2000, foreign: true, foreign_nominal_rate_bp: 800 }, // 8 % foreign tax → 0
      { ...base, amount: 4_000_000n, holding_bp: 10_000, incorporated: 2024, wholly_owned_since_incorporation: true }, // 21.11 → 40,000
      { ...base, amount: 3_000_000n, holding_bp: 10_000, incorporated: 2022, wholly_owned_since_incorporation: true }, // 2023–2025 only → 28,500
      { ...base, amount: 500_000n, holding_bp: 1000, months_held: 6, completes_year: false }, // sold before a year → 0
    ] }, COMUN);
    // Exempt 95,000 + 19,000 + 40,000 + 28,500 = 182,500 €; dividends 255,000 €; in the base 72,500 €.
    expect(amounts(r)).toEqual({ cit_dividend_exemption: 18_250_000n, cit_dividends_in_taxable_base: 7_250_000n });
  });

  it('related-party valuation (18.1, 18.2 a, 18.11 a)', () => {
    expect(amounts(relatedParty({ year: 2026, holding_bp: 3000, direction: 'sale_to_partner', agreed: 8_000_000n, market: 10_000_000n, market_unknown: false }, COMUN)))
      .toEqual({ cit_related_party_adjustment: 2_000_000n, cit_related_party_deemed_dividend: 600_000n });
    expect(amounts(relatedParty({ year: 2026, holding_bp: 2000, direction: 'sale_to_partner', agreed: 8_000_000n, market: 10_000_000n, market_unknown: false }, COMUN)))
      .toEqual({ cit_related_party_adjustment: 0n, cit_related_party_deemed_dividend: 0n });
    // Audit W7-01: a purchase above market value is not modelled (it corrects the asset, not the year's income).
    expect(() => relatedParty({ year: 2026, holding_bp: 4000, direction: 'purchase_from_partner', agreed: 5_000_000n, market: 4_500_000n, market_unknown: false }, COMUN)).toThrow();
  });

  it('operating cash flow (PGC norma 9ª)', () => {
    const r = operatingCashFlow({ year: 2026, result_before_tax: 10_000_000n, depreciation: 2_000_000n, impairment: 500_000n, provisions_change: 300_000n, financial_income: 200_000n, financial_expense: 400_000n,
      inventories_change: 1_000_000n, receivables_change: 1_500_000n, payables_change: 800_000n, interest_paid: 400_000n, interest_received: 200_000n, tax_paid: 2_500_000n, tax_unknown: false }, COMUN);
    // Adjustments 20,000 + 5,000 + 3,000 − 2,000 + 4,000 = 30,000; working capital −10,000 − 15,000 + 8,000 = −17,000;
    // other −4,000 + 2,000 − 25,000 = −27,000; total 100,000 + 30,000 − 17,000 − 27,000 = 86,000 €.
    expect(amounts(r)).toEqual({ efe_adjustments: 3_000_000n, efe_working_capital_changes: -1_700_000n, efe_operating_cash_flow: 8_600_000n });
  });

  it('changes in equity (PGC norma 8ª)', () => {
    const r = equityChanges({ year: 2026, opening_equity: 50_000_000n, result: 8_000_000n, direct_income: 700_000n, transfers_to_pl: 100_000n, capital_increase: 5_000_000n, dividends: 3_000_000n, dividends_unknown: false }, COMUN);
    // Recognised 80,000 + 7,000 − 1,000 = 86,000; closing 500,000 + 86,000 + 50,000 − 30,000 = 606,000 €.
    expect(amounts(r)).toEqual({ ecpn_total_recognised_income: 8_600_000n, ecpn_closing_equity: 60_600_000n });
  });

  it('IGIC zero and 15 % rates (arts. 33, 36) and the small-entrepreneur regime (30,000 € in 2026, arts. 89–90)', () => {
    const sales = [{ good: 'bread' as const, base: 100_000n }, { good: 'jewellery' as const, base: 200_000n }, { good: 'premium_cigars' as const, base: 10_000n }];
    // 1,000 × 0 + 2,000 × 15 % + 100 × 15 % = 315 €.
    expect(amounts(igicSpecial({ year: 2026, quarter: 2, seller: 'company', sales }, CN))).toEqual({ igic_output_total: 31_500n });
    const ind = { year: 2026, quarter: 2, seller: 'individual' as const, volume_unknown: false, services: [100_000n, 50_000n] };
    // Exactly 30,000 € has not «excedido»: exempt. Above it (even below the 2027 figure of 50,000 €): 7 % of 1,500 € = 105 €.
    expect(amounts(igicSpecial({ ...ind, prior_volume: 3_000_000n }, CN))).toEqual({ igic_output_total: 0n });
    expect(amounts(igicSpecial({ ...ind, prior_volume: 4_000_000n }, CN))).toEqual({ igic_output_total: 10_500n });
    expect(igicSpecial({ ...ind, prior_volume: 0n, volume_unknown: true }, CN).status).toBe('needs_input');
    expect(() => igicSpecial({ year: 2026, quarter: 2, seller: 'company', sales }, COMUN)).toThrow();
  });
});
