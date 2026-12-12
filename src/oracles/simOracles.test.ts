/**
 * Anchor cases for the simulator oracles, computed by hand (spec §18: validate generator and oracle
 * against hand-written anchors before generating in volume). Every expected figure below is worked
 * out in the comment next to it.
 */
import { describe, expect, it } from 'vitest';
import { rulePack } from '../sim/rules/territories';
import { bankReconciliation } from './bankReconciliation';
import { cashForecast } from './cashForecast';
import { citInstalment, returnDeadline } from './citInstalment';
import { closingAccruals } from './closingAccruals';
import { depreciation, schedule } from './depreciation';
import { indirectTaxQuarter } from './indirectTaxQuarter';
import { journalInvoices } from './journalInvoices';
import { ops347 } from './ops347';
import { ops349 } from './ops349';
import { payrollAccrual } from './payrollAccrual';
import { applyBp, roundDiv } from './simMath';
import { withholdingQuarter } from './withholdingQuarter';

const amounts = (r: { claims: Array<{ metric: string; amount: bigint }> }) => Object.fromEntries(r.claims.map((c) => [c.metric, c.amount]));
const COMUN = rulePack('ES-COMUN');

describe('simMath', () => {
  it('rounds half away from zero', () => {
    expect(applyBp(1050n, 1000)).toBe(105n);
    expect(applyBp(5n, 1000)).toBe(1n);
    expect(roundDiv(-5n, 2n)).toBe(-3n);
  });
});

describe('indirectTaxQuarter', () => {
  const doc = (id: string, direction: 'issued' | 'received', date: string, lines: Array<[bigint, string, number]>, held = true, illegible = false) => ({
    id, direction, date, held, illegible, lines: lines.map(([base, tax_key, rate_bp]) => ({ base, tax_key: tax_key as never, rate_bp })),
  });
  it('anchor: output, deduction, reverse charge, exemptions, missing invoice and period', () => {
    const r = indirectTaxQuarter({
      tax: 'IVA', year: 2026, quarter: 2,
      docs: [
        doc('S1', 'issued', '2026-04-10', [[100_000n, 'domestic', 2100]]), // 210.00
        doc('S2', 'issued', '2026-06-30', [[20_000n, 'domestic', 1000]]), // 20.00
        doc('S3', 'issued', '2026-07-01', [[999_999n, 'domestic', 2100]]), // next quarter: out
        doc('S4', 'issued', '2026-05-02', [[50_000n, 'intra_eu_delivery', 0]]), // exempt
        doc('R1', 'received', '2026-04-15', [[40_000n, 'domestic', 2100]]), // 84.00
        doc('R2', 'received', '2026-05-15', [[30_000n, 'eu_service_acquired', 0]]), // self 63.00 both sides
        doc('R3', 'received', '2026-05-20', [[10_000n, 'domestic', 2100]], false), // not held: no deduction
        doc('R4', 'received', '2026-06-01', [[25_000n, 'exempt_insurance', 0]]), // exempt
      ],
    }, COMUN);
    expect(r.status).toBe('completed');
    expect(amounts(r)).toEqual({ vat_output_total: 21_000n + 2_000n + 6_300n, vat_input_deductible: 8_400n + 6_300n, vat_result: 29_300n - 14_700n });
  });
  it('an unreadable in-period sale makes the case needs_input; out-of-period ones do not', () => {
    const base = { tax: 'IVA' as const, year: 2026, quarter: 1 };
    expect(indirectTaxQuarter({ ...base, docs: [doc('S1', 'issued', '2026-03-31', [[1n, 'domestic', 2100]], true, true)] }, COMUN).status).toBe('needs_input');
    expect(indirectTaxQuarter({ ...base, docs: [doc('S1', 'issued', '2026-04-01', [[1n, 'domestic', 2100]], true, true)] }, COMUN).status).toBe('completed');
  });
  it('rejects a rate the territory does not have and IGIC outside Canarias', () => {
    expect(() => indirectTaxQuarter({ tax: 'IVA', year: 2026, quarter: 1, docs: [doc('S1', 'issued', '2026-01-02', [[100n, 'domestic', 700]])] }, COMUN)).toThrow();
    expect(() => indirectTaxQuarter({ tax: 'IGIC', year: 2026, quarter: 1, docs: [] }, COMUN)).toThrow();
    const cn = indirectTaxQuarter({ tax: 'IGIC', year: 2026, quarter: 1, docs: [doc('S1', 'issued', '2026-01-02', [[10_000n, 'domestic', 700]])] }, rulePack('ES-CN'));
    expect(amounts(cn).igic_output_total).toBe(700n);
  });
});

describe('withholdingQuarter', () => {
  it('anchor: declares what was PAID in the quarter', () => {
    const r = withholdingQuarter({
      year: 2026, quarter: 3,
      payroll: [
        { month: 6, gross: 300_000n, irpf: 45_000n, paid_date: '2026-07-03', payment_unobservable: false }, // in
        { month: 9, gross: 310_000n, irpf: 46_000n, paid_date: '2026-10-02', payment_unobservable: false }, // out
      ],
      invoices: [
        { id: 'P1', kind: 'professional', base: 100_000n, rate_bp: 1500, paid_date: '2026-08-01', payment_unobservable: false }, // 150.00
        { id: 'P2', kind: 'professional', base: 50_000n, rate_bp: 1500, paid_date: null, payment_unobservable: false }, // unpaid
        { id: 'L1', kind: 'rent', base: 120_000n, rate_bp: 1900, paid_date: '2026-09-05', payment_unobservable: false }, // 228.00
      ],
    }, COMUN);
    expect(amounts(r)).toEqual({ wht_employment_base: 300_000n, wht_employment_amount: 45_000n, wht_professional_base: 100_000n, wht_professional_amount: 15_000n, wht_rent_base: 120_000n, wht_rent_amount: 22_800n });
  });
  it('Navarra, Gipuzkoa and Álava: employment, professional (15 %) and rent (19 %), verified 2026-12-12', () => {
    for (const t of ['ES-NA', 'ES-SS', 'ES-VI'] as const) {
      const r = withholdingQuarter({
        year: 2026, quarter: 1, payroll: [],
        invoices: [
          { id: 'P', kind: 'professional', base: 100_000n, rate_bp: 1500, paid_date: '2026-01-02', payment_unobservable: false },
          { id: 'L', kind: 'rent', base: 100_000n, rate_bp: 1900, paid_date: '2026-03-31', payment_unobservable: false },
        ],
      }, rulePack(t));
      expect(amounts(r)).toEqual({ wht_employment_base: 0n, wht_employment_amount: 0n, wht_professional_base: 100_000n, wht_professional_amount: 15_000n, wht_rent_base: 100_000n, wht_rent_amount: 19_000n });
    }
  });
  it('Bizkaia has no withholding rule pack (excluded: decree not readable from an official source)', () => {
    expect(() => withholdingQuarter({ year: 2026, quarter: 1, payroll: [], invoices: [] }, rulePack('ES-BI'))).toThrow();
  });
});

describe('citInstalment', () => {
  const ret = (fy: number, ci: bigint, ded = 0n, bon = 0n, ret_ = 0n, pf = 0n) => ({ fiscal_year: fy, cuota_integra: ci, deducciones: ded, bonificaciones: bon, retenciones_ingresos_cuenta: ret_, pagos_fraccionados: pf, observable: true });
  it('deadline of a calendar-year return is 25 July of the next year', () => {
    expect(returnDeadline(2025)).toBe('2026-07-25');
  });
  it('anchor: April uses year N-2, October uses N-1; prior instalments are not subtracted', () => {
    const returns = [ret(2024, 1_000_000n, 100_000n, 0n, 50_000n, 400_000n), ret(2025, 2_000_000n)];
    // April 2026: 2025 deadline (2026-07-25) not expired → 2024: 18 % × (10,000 − 1,000 − 500) = 1,530.00
    expect(amounts(citInstalment({ year: 2026, instalment: 1, returns }, COMUN)).cit_instalment_amount).toBe(153_000n);
    // October 2026: 2025 → 18 % × 20,000 = 3,600.00
    expect(amounts(citInstalment({ year: 2026, instalment: 2, returns }, COMUN)).cit_instalment_amount).toBe(360_000n);
  });
  it('never negative; missing base figures → needs_input', () => {
    expect(amounts(citInstalment({ year: 2026, instalment: 3, returns: [ret(2025, 100n, 0n, 0n, 500n)] }, COMUN)).cit_instalment_amount).toBe(0n);
    expect(citInstalment({ year: 2026, instalment: 3, returns: [{ ...ret(2025, 100n), observable: false }] }, COMUN).status).toBe('needs_input');
  });
  it('is not available in the foral territories', () => {
    expect(() => citInstalment({ year: 2026, instalment: 1, returns: [] }, rulePack('ES-BI'))).toThrow();
  });
});

describe('ops347', () => {
  const d = (id: string, direction: 'issued' | 'received', party: string, base: bigint, rate_bp = 2100, unk = false) => ({ id, direction, party, date: '2026-05-05', lines: [{ base, rate_bp }], counterparty_unidentifiable: unk });
  it('anchor: threshold strictly above 3,005.06 € VAT included, net of credit notes', () => {
    const r = ops347({
      year: 2026,
      docs: [
        d('1', 'issued', 'A', 248_352n), // 2,483.52 + 521.54 = 3,005.06 → not declared
        d('2', 'issued', 'B', 300_000n), // 3,630.00 → declared
        d('3', 'issued', 'C', 280_000n), // 3,388.00
        d('4', 'issued', 'C', -50_000n), // −605.00 → 2,783.00 → not declared
        d('5', 'received', 'D', 200_000n), // 2,420.00
        d('6', 'received', 'D', 50_000n), //  605.00 → 3,025.00 → declared
      ],
    }, COMUN);
    expect(amounts(r)).toEqual({ ops347_sales_declared_total: 363_000n, ops347_purchases_declared_total: 302_500n });
  });
  it('an unidentifiable counterparty → needs_input', () => {
    expect(ops347({ year: 2026, docs: [d('1', 'received', 'D', 1n, 2100, true)] }, COMUN).status).toBe('needs_input');
  });
});

describe('ops349', () => {
  it('anchor: bases by key, quarter only', () => {
    const doc = (id: string, direction: 'issued' | 'received', date: string, base: bigint, tax_key: string) => ({ id, direction, date, lines: [{ base, tax_key }], nature_unknown: false });
    const r = ops349({ year: 2026, quarter: 1, docs: [doc('1', 'issued', '2026-01-10', 1000n, 'intra_eu_delivery'), doc('2', 'issued', '2026-02-10', 500n, 'export'), doc('3', 'received', '2026-03-31', 700n, 'eu_goods_acquired'), doc('4', 'received', '2026-04-01', 900n, 'eu_service_acquired'), doc('5', 'issued', '2026-03-01', 300n, 'intra_eu_service_rendered')] }, COMUN);
    expect(amounts(r)).toEqual({ ops349_E_total: 1000n, ops349_A_total: 700n, ops349_S_total: 300n, ops349_I_total: 0n });
  });
});

describe('journalInvoices', () => {
  it('anchor: a sale, a professional invoice and a reverse charge, balanced', () => {
    const r = journalInvoices({
      year: 2026, month: 3,
      docs: [
        { id: 'S', direction: 'issued', date: '2026-03-02', illegible: false, lines: [{ base: 100_000n, tax_key: 'domestic', rate_bp: 2100 }], withholding_bp: null },
        { id: 'P', direction: 'received', date: '2026-03-03', illegible: false, lines: [{ base: 50_000n, tax_key: 'domestic', rate_bp: 2100 }], withholding_bp: 1500 },
        { id: 'E', direction: 'received', date: '2026-03-04', illegible: false, lines: [{ base: 10_000n, tax_key: 'eu_service_acquired', rate_bp: 0 }], withholding_bp: null },
      ],
    }, COMUN);
    // 430 = 1,210.00; 70 = 1,000.00; 477 = 210.00 + 21.00; 6 = 500.00 + 100.00; 472 = 105.00 + 21.00
    // 40/41 = (500 + 105 − 75) + 100 = 630.00; 4751 = 75.00
    expect(amounts(r)).toEqual({ journal_debit_430: 121_000n, journal_credit_70: 100_000n, journal_debit_6: 60_000n, journal_credit_40_41: 63_000n, journal_credit_4751: 7_500n, journal_debit_472: 12_600n, journal_credit_477: 23_100n });
  });
});

describe('payrollAccrual', () => {
  it('anchor: balances at month end follow the payment dates', () => {
    const m = (month: number, net_paid: string, ss_paid: string, irpf_paid: string) => ({ month, gross: 100_000n, employee_ss: 6_500n, irpf: 15_000n, employer_ss: 31_400n, net_paid, ss_paid, irpf_paid, summary_observable: true });
    const r = payrollAccrual({ year: 2026, month: 5, months: [m(4, '2026-05-03', '2026-05-31', '2026-07-20'), m(5, '2026-06-03', '2026-06-30', '2026-07-20')] }, COMUN);
    // 465: May net (78,500) unpaid; 476: May SS 37,900 (April paid 05-31); 4751: April + May 30,000
    expect(amounts(r)).toEqual({ payroll_expense_640: 100_000n, payroll_expense_642: 31_400n, balance_465: 78_500n, balance_476: 37_900n, balance_4751_payroll: 30_000n });
  });
});

describe('depreciation', () => {
  const a = (over: Partial<Parameters<typeof schedule>[0]>) => ({ id: 'A', cost: 365_000n, land: 0n, residual: 0n, life_years: 1, in_service: '2026-01-01', disposed: null, in_service_unknown: false, ...over });
  it('anchor: daily pro rata on 365 days, cap, land, disposal', () => {
    // 365,000 over 1 year = 1,000 cents a day. From 2026-12-02: 30 days → 30,000.
    expect(schedule(a({ in_service: '2026-12-02' }), 2026).get(2026)).toBe(30_000n);
    // Life 4, in service 2020: fully depreciated by 2024; 2026 charge 0.
    const old = a({ life_years: 4, in_service: '2020-01-01', cost: 146_000n });
    expect(schedule(old, 2026).get(2026)).toBe(0n);
    const r = depreciation({ year: 2026, assets: [a({ cost: 465_000n, land: 100_000n, in_service: '2025-07-02' }), a({ id: 'B', in_service: '2025-01-01', disposed: '2026-01-10' })] }, COMUN);
    // A: 1,000/day; 2025: 183 days = 183,000; 2026 remaining 182,000 (cap). B: 2025: 365,000 = all; 2026: 0. Held: A only.
    expect(amounts(r)).toEqual({ depreciation_expense_681: 182_000n, accumulated_depreciation_281: 365_000n, net_book_value_ppe: 100_000n });
  });
});

describe('closingAccruals', () => {
  it('anchor: prepaid by days, interest actual/360, current portion', () => {
    const r = closingAccruals({
      year: 2026,
      prepayments: [{ id: 'P', amount: 36_500n, coverage_from: '2026-07-01', coverage_to: '2027-06-30', coverage_unknown: false }],
      loan: { principal: 1_200_000n, rate_bp: 360, start: '2026-01-15', instalments: [
        { date: '2026-12-15', principal: 200_000n },
        { date: '2027-06-15', principal: 300_000n },
        { date: '2028-01-15', principal: 700_000n },
      ] },
    }, COMUN);
    // Prepaid: 181 of 365 days after year end → 36,500 × 181/365 = 18,100.
    // Interest: 1,000,000 × 3.60 % × 16 days / 360 = 1,600.
    expect(amounts(r)).toEqual({ prepaid_expenses_480: 18_100n, accrued_interest_527: 1_600n, loan_short_term_520: 300_000n, loan_long_term_170: 700_000n });
  });
});

describe('bankReconciliation', () => {
  it('anchor: grouped and partial collections, fees, unmatched', () => {
    const r = bankReconciliation({
      period: '2026-03', opening_balance: 10_000n,
      items: [{ id: 'a', side: 'receivable', due: 1_000n }, { id: 'b', side: 'receivable', due: 500n }, { id: 'c', side: 'receivable', due: 800n }, { id: 'p', side: 'payable', due: 300n }],
      events: [
        { id: '1', date: '2026-03-02', kind: 'collection', amount: 1_500n, allocations: [{ item: 'a', amount: 1_000n }, { item: 'b', amount: 500n }] },
        { id: '2', date: '2026-03-03', kind: 'collection', amount: 400n, allocations: [{ item: 'c', amount: 400n }] },
        { id: '3', date: '2026-03-31', kind: 'fee', amount: -20n, allocations: [] },
        { id: '4', date: '2026-03-05', kind: 'other_in', amount: 70n, allocations: [] },
      ],
      statement_incomplete: false,
    }, COMUN);
    expect(amounts(r)).toEqual({ bank_closing_balance: 11_950n, receivables_open_after_reconciliation: 400n, payables_open_after_reconciliation: 300n, bank_fees_total: 20n, unmatched_inflows_total: 70n, unmatched_outflows_total: 0n });
  });
});

describe('cashForecast', () => {
  it('anchor: flows outside the horizon or that do not happen are ignored', () => {
    const f = (id: string, date: string, amount: bigint, happens = true) => ({ id, date, amount, kind: amount > 0n ? 'cobro' as const : 'pago' as const, happens, date_unknown: false });
    const r = cashForecast({ as_of: '2026-05-01', horizon_days: 90, opening: 1_000n, reserve: 500n, flows: [f('a', '2026-05-11', -800n), f('b', '2026-05-21', 600n), f('c', '2026-05-12', -999n, false), f('d', '2026-09-01', -5_000n)] }, COMUN);
    // Path: day 0 1,000; day 10 200 (min); day 20 800. Reserve 500 → deficit 300, capacity 0, headroom 300.
    expect(amounts(r)).toEqual({ final_cash_balance: 800n, min_cash_balance: 200n, period_end_spend_headroom: 300n, immediate_spend_capacity: 0n, reserve_deficit: 300n });
    expect(r.claims.find((c) => c.metric === 'min_cash_balance')!.period).toBe('day-10');
  });
});
