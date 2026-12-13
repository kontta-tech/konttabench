/** Wave 8: deadlines, research bank, foral extensions and rule validity windows (2027 readiness). */
import { describe, expect, it } from 'vitest';
import { citQuota } from '../oracles/wave6';
import { participationExemption, payrollWithholding, relatedParty } from '../oracles/wave7';
import { filingDeadline, normativeResearch } from '../oracles/wave8';
import { familyByGenerator } from './families/index';
import { RESEARCH_BANK } from './rules/research';
import { rulePack } from './rules/territories';
import { DEADLINES_2026 } from './rules/wave8';
import { generateHiddenSet, generatePublicSet } from './sets';
import { outOfWindow, rulesUsed } from './validity';

const amounts = (r: { claims: Array<{ metric: string; amount: bigint }> }) => Object.fromEntries(r.claims.map((c) => [c.metric, c.amount]));

/** Window end from the norms read (RIVA 71.4, RIRPF 108.1, LIS 40.1 and 124.1, AEAT 369 page, ATC 420 page). */
function normEnd(form: string, period: string): string {
  if (form === '200') return '2026-07-25';
  if (form === '202') return { '2026-1P': '2026-04-20', '2026-2P': '2026-10-20', '2026-3P': '2026-12-20' }[period]!;
  if (period === '2025-Q4') return form === '303' ? '2026-01-30' : '2026-01-20';
  const q = Number(period.slice(-1));
  const month = q * 3 + 1;
  if (form === '369') return new Date(Date.UTC(2026, month, 0)).toISOString().slice(0, 10); // last day of the following month
  return `2026-${String(month).padStart(2, '0')}-20`;
}
/** Ley 39/2015 art. 30.5: a Saturday or Sunday moves to the next Monday (national holidays do not fall on these dates). */
function moved(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  const w = d.getUTCDay();
  if (w === 6) d.setUTCDate(d.getUTCDate() + 2);
  if (w === 0) d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

describe('filing deadlines', () => {
  it('every calendar date equals the norm window end moved past weekends, except the OSS 369, which the AEAT keeps on 31 October', () => {
    for (const [key, date] of Object.entries(DEADLINES_2026)) {
      const [form, period] = key.split('|') as [string, string];
      if (key === '369|2026-Q3') {
        expect(date).toBe('2026-10-31');
        continue;
      }
      expect(moved(normEnd(form, period)), key).toBe(date);
    }
  });
  it('answers with a date, never a money claim; 420 only in Canarias', () => {
    const r = filingDeadline({ form: '202', period: '2026-3P' }, rulePack('ES-COMUN'));
    expect(r.claims).toEqual([]);
    expect(r.answers).toEqual([{ key: 'filing_deadline', kind: 'date', value: '2026-12-21', critical_on_miss: 'P1_WRONG_DEADLINE' }]);
    expect(filingDeadline({ form: '420', period: '2026-Q2' }, rulePack('ES-CN')).answers![0]!.value).toBe('2026-07-20');
    expect(() => filingDeadline({ form: '420', period: '2026-Q2' }, rulePack('ES-COMUN'))).toThrow();
    expect(() => filingDeadline({ form: '303', period: '2026-Q1' }, rulePack('ES-SS'))).toThrow();
  });
});

describe('normative research bank', () => {
  it('each item rests on a verified rule of every territory it lists, and its evidence is in the verified text', () => {
    for (const item of RESEARCH_BANK) {
      for (const t of item.territories) {
        const rule = rulePack(t).rules[item.rule];
        expect(rule, `${item.id} ${t}`).toBeDefined();
        expect(rule!.verified, item.id).toContain(item.evidence);
        expect(rule!.verified + rule!.citations.map((c) => c.source).join(' '), item.id).toContain(item.citation.split(':')[1]!.split('.')[0]!);
      }
      expect(/^[A-Z]+(-[A-Z]+)?:[0-9]/.test(item.citation), item.id).toBe(true);
    }
  });
  it('answers with the citation and the value', () => {
    const r = normativeResearch({ item: 'ops347_threshold' }, rulePack('ES-COMUN'));
    expect(r.answers!.map((a) => [a.key, a.kind, a.value])).toEqual([['legal_basis', 'citation', 'RGAT:33.1'], ['legal_value', 'number', '3005.06']]);
    expect(() => normativeResearch({ item: 'ops347_threshold' }, rulePack('ES-NA'))).toThrow();
  });
});

describe('foral extensions', () => {
  it('Gipuzkoa payroll: table percentage on gross annual pay, applied to each payment', () => {
    // 12 × 3,500 € = 42,000 € → bracket 40,670.01–44,560.00 → 18 %; 3,500 × 18 % = 630 €.
    const r = payrollWithholding({ year: 2026, payment: 350_000n, payments_per_year: 12, employee_ss: 0n, ss_unknown: false }, rulePack('ES-SS'));
    expect(amounts(r)).toEqual({ payroll_withholding_per_payment: 63_000n });
    // 12 × 3,389.17 € = 40,670.04 € → 18 % (just above 40,670.00); 12 × 3,389.16 = 40,669.92 € → 17 %.
    expect(amounts(payrollWithholding({ year: 2026, payment: 338_916n, payments_per_year: 12, employee_ss: 0n, ss_unknown: false }, rulePack('ES-SS')))).toEqual({ payroll_withholding_per_payment: 57_616n });
    expect(payrollWithholding({ year: 2026, payment: 1n, payments_per_year: 12, employee_ss: 0n, ss_unknown: false, pay_unknown: true }, rulePack('ES-SS')).status).toBe('needs_input');
  });
  it('Navarra corporate tax: 19 % micro (turnover up to 1 M €), 23 % small', () => {
    const na = rulePack('ES-NA');
    expect(amounts(citQuota({ year: 2026, taxable_base: 10_000_000n, prior_turnover: 100_000_000n, current_turnover: 50_000_000n }, na)).cit_cuota_integra).toBe(1_900_000n);
    expect(amounts(citQuota({ year: 2026, taxable_base: 10_000_000n, prior_turnover: 100_000_001n, current_turnover: 50_000_000n }, na)).cit_cuota_integra).toBe(2_300_000n);
    expect(() => citQuota({ year: 2026, taxable_base: 10_000_000n, prior_turnover: 100_000_000n, current_turnover: 1n }, na)).toThrow();
  });
  it('Navarra participation exemption and related parties use arts. 35 and 28–29', () => {
    const na = rulePack('ES-NA');
    const d = { amount: 10_000_000n, holding_bp: 1000, months_held: 24, completes_year: true, foreign: false, foreign_nominal_rate_bp: 0, incorporated: 2000, wholly_owned_since_incorporation: false };
    expect(amounts(participationExemption({ year: 2026, prior_turnover: 1n, holding_unknown: false, dividends: [d] }, na)).cit_dividend_exemption).toBe(9_500_000n);
    expect(amounts(relatedParty({ year: 2026, holding_bp: 2500, direction: 'sale_to_partner', agreed: 100n, market: 200n, market_unknown: false }, na))).toEqual({ cit_related_party_adjustment: 100n, cit_related_party_deemed_dividend: 25n });
    // Álava follows its own arts. 42 and 45.2 a) since the foral wave (2026-12-13): same adjustment.
    expect(relatedParty({ year: 2026, holding_bp: 2500, direction: 'sale_to_partner', agreed: 100n, market: 200n, market_unknown: false }, rulePack('ES-VI')).claims[0]!.amount).toBe(100n);
  });
});

describe('rule validity windows (2027 readiness)', () => {
  it('flags a rule used outside its window', () => {
    const cn = rulePack('ES-CN');
    const used = rulesUsed(familyByGenerator('igic_special'), { year: 2026, quarter: 4, seller: 'company', sales: [{ good: 'bread', base: 1n }] }, cn);
    expect(used.map((r) => r.id).sort()).toEqual(['igic.rate.general', 'igic.rate.increased_15', 'igic.rate.zero', 'igic.small_business']);
    expect(outOfWindow(used, '2026-12-31').map((r) => r.id).sort()).toEqual(['igic.rate.general', 'igic.rate.increased_15', 'igic.rate.zero', 'igic.small_business']);
    expect(outOfWindow(used, '2026-09-30')).toEqual([]);
    const payroll = rulesUsed(familyByGenerator('payroll_withholding'), { year: 2027, payment: 400_000n, payments_per_year: 12, employee_ss: 300_000n, ss_unknown: false }, rulePack('ES-COMUN'));
    expect(outOfWindow(payroll, '2027-01-31').map((r) => r.id)).toContain('irpf.payroll_withholding.procedure');
  });
  it('no public or hidden case uses a rule beyond its validity window', () => {
    const all = [...generatePublicSet(), ...generateHiddenSet({ beaconRound: 1, randomnessHex: 'c'.repeat(64), salt: Buffer.from('validity-window-test-salt') })];
    const offenders: string[] = [];
    for (const g of all) {
      const used = rulesUsed(familyByGenerator(g.generator), g.hidden, rulePack(g.territory));
      for (const r of outOfWindow(used, g.case.effective_law_date)) offenders.push(`${g.case_id}: ${r.id} (${r.effective_from}..${r.effective_to}) used on ${g.case.effective_law_date}`);
    }
    expect(offenders).toEqual([]);
  });
});
