/** Foral and Canarias wave (2026-12-13): every newly built cell generates valid instances; spot checks of the oracles. */
import { describe, expect, it } from 'vitest';
import { citAdjustments } from '../oracles/citAdjustments';
import { citInstalment } from '../oracles/citInstalment';
import type { CitReturnIn } from '../oracles/citInstalment';
import { capitalisationReserve } from '../oracles/wave5';
import { selfEmployed130 } from '../oracles/selfEmployed130';
import { citQuota } from '../oracles/wave6';
import { filingDeadline } from '../oracles/wave8';
import { selfEmployedSimplified } from '../oracles/wave9';
import { familyByGenerator } from './families/index';
import { generateInstance } from './generate';
import { rulePack } from './rules/territories';
import { publicSeed } from './seeds';
import type { SimTerritory } from './types';

const NEW_CELLS: Array<[string, SimTerritory[]]> = [
  ['withholding_quarter', ['ES-BI']],
  ['withholding_annual', ['ES-VI', 'ES-BI']],
  ['env_quarter_close', ['ES-BI']],
  ['import_vat', ['ES-VI', 'ES-BI', 'ES-SS', 'ES-NA']],
  ['oss_electronic_services', ['ES-VI', 'ES-BI', 'ES-SS', 'ES-NA']],
  ['ops347', ['ES-VI', 'ES-SS', 'ES-NA']],
  ['ops349', ['ES-VI', 'ES-BI', 'ES-SS', 'ES-NA']],
  ['payroll_withholding', ['ES-VI', 'ES-BI', 'ES-NA']],
  ['cit_quota', ['ES-VI', 'ES-BI', 'ES-SS']],
  ['cit_instalment', ['ES-VI', 'ES-BI', 'ES-SS', 'ES-NA']],
  ['capitalisation_reserve', ['ES-VI', 'ES-BI', 'ES-SS']],
  ['participation_exemption', ['ES-VI', 'ES-BI', 'ES-SS']],
  ['related_party_valuation', ['ES-VI', 'ES-BI', 'ES-SS']],
  ['cit_adjustments', ['ES-VI', 'ES-BI', 'ES-SS']],
  ['self_employed_130', ['ES-VI', 'ES-BI', 'ES-SS', 'ES-NA']],
  ['self_employed_simplified', ['ES-VI', 'ES-BI', 'ES-SS', 'ES-NA']],
  ['filing_deadline', ['ES-VI', 'ES-BI', 'ES-SS', 'ES-NA']],
  ['normative_research', ['ES-VI', 'ES-BI', 'ES-SS']],
  ['env_cash_planning', ['ES-VI', 'ES-BI', 'ES-SS', 'ES-NA']],
  ['env_vat_investigation', ['ES-CN']],
  ['env_quarter_close', ['ES-CN']],
];

describe('foral wave: new cells generate valid instances', () => {
  it.each(NEW_CELLS)('%s', (generator, territories) => {
    const spec = familyByGenerator(generator);
    for (const territory of territories) {
      expect(spec.territories).toContain(territory);
      const statuses = new Set<string>();
      for (let i = 1; i <= 25; i++) {
        const g = generateInstance({ spec, territory, seed: publicSeed(`${generator}-foral`, territory, i), split: 'dev', index: i, seedOrigin: 'test', edition: 'v1.0', setDir: 'test', difficulty: (i % 5) + 1 });
        statuses.add(g.expected.status);
        expect(g.fixtureText.length).toBeGreaterThan(50);
      }
      expect(statuses.size).toBeGreaterThan(0);
    }
  });
});

describe('foral wave: oracle spot checks', () => {
  it('Basque cuota íntegra: 20 % small, 24 % medium (art. 56.1, art. 13)', () => {
    const amount = (t: SimTerritory, small: boolean) => citQuota({ year: 2026, taxable_base: 10_000_000n, prior_turnover: small ? 500_000_000n : 2_000_000_000n, prior_assets: small ? 400_000_000n : 1_500_000_000n, prior_headcount: small ? 20 : 120 }, rulePack(t)).claims[0]!.amount;
    for (const t of ['ES-VI', 'ES-BI', 'ES-SS'] as const) {
      expect(amount(t, true)).toBe(2_000_000n);
      expect(amount(t, false)).toBe(2_400_000n);
    }
    // Exactly 10 M € of volume and assets with 49 employees is still small («no supere», «no alcance las 50»).
    expect(citQuota({ year: 2026, taxable_base: 10_000_000n, prior_turnover: 1_000_000_000n, prior_assets: 900_000_000n, prior_headcount: 49 }, rulePack('ES-BI')).claims[0]!.amount).toBe(2_000_000n);
  });

  it('foral October instalment: Basque 5 % of the 2025 base less withholdings (small exempt); Navarra 30 % of the net cuota efectiva, nothing below 100 €', () => {
    const ret = (fy: number, base: bigint, efectiva: bigint, w: bigint): CitReturnIn => ({ fiscal_year: fy, cuota_integra: efectiva, deducciones: 0n, bonificaciones: 0n, retenciones_ingresos_cuenta: w, pagos_fraccionados: 50_000n, observable: true, base_imponible: base, cuota_efectiva: efectiva });
    const returns = [ret(2024, 9_000_000n, 2_160_000n, 0n), ret(2025, 20_000_000n, 4_800_000n, 300_000n)];
    for (const t of ['ES-VI', 'ES-BI', 'ES-SS'] as const) {
      expect(citInstalment({ year: 2026, instalment: 1, returns, small_company: false }, rulePack(t)).claims[0]!.amount).toBe(700_000n); // 5 % × 200,000 − 3,000
      expect(citInstalment({ year: 2026, instalment: 1, returns, small_company: true }, rulePack(t)).claims[0]!.amount).toBe(0n);
    }
    expect(citInstalment({ year: 2026, instalment: 1, returns }, rulePack('ES-NA')).claims[0]!.amount).toBe(1_350_000n); // 30 % × (48,000 − 3,000)
    const tiny = [ret(2025, 1_000_000n, 330_000n, 0n)]; // 30 % × 3,300 € = 990 € → due
    expect(citInstalment({ year: 2026, instalment: 1, returns: tiny }, rulePack('ES-NA')).claims[0]!.amount).toBe(99_000n);
    const below = [ret(2025, 1_000_000n, 33_000n, 0n)]; // 30 % × 330 € = 99 € → below 100 €
    expect(citInstalment({ year: 2026, instalment: 1, returns: below }, rulePack('ES-NA')).claims[0]!.amount).toBe(0n);
  });

  it('Basque capitalisation offset: 15 % / 20 % of the year-on-year own funds incl. result; Bizkaia keeps partner contributions in', () => {
    const input = { year: 2026, base_before: 50_000_000n, small_turnover: false, basque_small: false, start: { capital: 10_000_000n, legal_reserve: 2_000_000n, voluntary_reserves: 5_000_000n, prior_result: 3_000_000n }, end: { capital: 12_000_000n, legal_reserve: 2_000_000n, voluntary_reserves: 8_000_000n, result: 4_000_000n }, contributions_in_year: 2_000_000n };
    // Start 200,000; end 260,000 (−20,000 contributions outside Bizkaia): increase 40,000 → 6,000 at 15 %; Bizkaia 60,000 → 9,000.
    for (const t of ['ES-VI', 'ES-SS'] as const) expect(capitalisationReserve(input, rulePack(t)).claims[0]!.amount).toBe(600_000n);
    expect(capitalisationReserve(input, rulePack('ES-BI')).claims[0]!.amount).toBe(900_000n);
    expect(capitalisationReserve({ ...input, basque_small: true }, rulePack('ES-VI')).claims[0]!.amount).toBe(800_000n);
    expect(capitalisationReserve({ ...input, base_before: 500_000n }, rulePack('ES-VI')).claims[0]!.amount).toBe(500_000n);
  });

  it('Basque impairments: Álava and Bizkaia test on 31 March (LSC 253.1), Gipuzkoa at year end; related debtor in concurso is deductible', () => {
    const base = { year: 2026, accounting_result: 10_000_000n, net_turnover: 100_000_000n, expenses: [], small_assets: [], free_depreciation_applied: false };
    const imp = (due: string, debtor: 'private' | 'related', concurso: boolean) => ({ id: 'D', amount: 100_000n, due_date: due, debtor, concurso, liquidation_phase: false, claimed_in_court: false, global_estimate: false, facts_unknown: false });
    const pos = (t: SimTerritory, i: ReturnType<typeof imp>) => citAdjustments({ ...base, impairments: [i] }, rulePack(t)).claims.find((c) => c.metric === 'cit_positive_adjustments')!.amount;
    expect(pos('ES-VI', imp('2026-09-15', 'private', false))).toBe(0n);
    expect(pos('ES-BI', imp('2026-09-15', 'private', false))).toBe(0n);
    expect(pos('ES-SS', imp('2026-09-15', 'private', false))).toBe(100_000n);
    expect(pos('ES-VI', imp('2026-10-15', 'private', false))).toBe(100_000n);
    for (const t of ['ES-VI', 'ES-BI', 'ES-SS'] as const) expect(pos(t, imp('2026-02-15', 'related', true))).toBe(0n);
    expect(pos('ES-COMUN', imp('2026-02-15', 'related', true))).toBe(100_000n);
  });

  it('foral IRPF instalments: Basque 5 % of the 2024 yield (Q1 2026 exempt, Bizkaia 0.5 % of sales on a loss); Navarra bracket ÷ 4', () => {
    const base = { year: 2026, quarters: [], prior_year_net_yield: 9_999_999n, penultimate_year_turnover: 10_000_000n, penultimate_unknown: false };
    for (const t of ['ES-VI', 'ES-BI', 'ES-SS'] as const) {
      expect(selfEmployed130({ ...base, quarter: 2, penultimate_year_net_yield: 3_000_000n }, rulePack(t)).claims[0]!.amount).toBe(150_000n);
      expect(selfEmployed130({ ...base, quarter: 1, penultimate_year_net_yield: 3_000_000n }, rulePack(t)).claims[0]!.amount).toBe(0n);
    }
    expect(selfEmployed130({ ...base, quarter: 3, penultimate_year_net_yield: -100_000n }, rulePack('ES-BI')).claims[0]!.amount).toBe(50_000n);
    expect(selfEmployed130({ ...base, quarter: 1, penultimate_year_net_yield: 2_400_000n }, rulePack('ES-NA')).claims[0]!.amount).toBe(72_000n); // 12 % × 24,000 / 4
    expect(selfEmployed130({ ...base, quarter: 1, penultimate_year_net_yield: 3_600_000n }, rulePack('ES-NA')).claims[0]!.amount).toBe(162_000n); // 18 %
    expect(selfEmployed130({ ...base, quarter: 4, penultimate_year_net_yield: 5_000_000n }, rulePack('ES-NA')).claims[0]!.amount).toBe(300_000n); // 24 %
  });

  it('foral simplified estimation: parts in Álava and Gipuzkoa, one percentage by the previous year in Bizkaia, 5 % in Navarra', () => {
    const i = { year: 2026, income: 10_000_000n, expenses: [{ amount: 1_000_000n, deductible: true }, { amount: 50_000n, deductible: false }], depreciation: 300_000n };
    const hard = (t: SimTerritory, prev?: bigint) => selfEmployedSimplified({ ...i, ...(prev !== undefined ? { previous_difference: prev } : {}) }, rulePack(t)).claims[0]!.amount;
    // Difference 90,000 €: 20 % × 35,000 + 15 % × 50,000 + 10 % × 5,000 = 7,000 + 7,500 + 500 = 15,000 €.
    for (const t of ['ES-VI', 'ES-SS'] as const) expect(hard(t)).toBe(1_500_000n);
    expect(hard('ES-BI', 3_500_000n)).toBe(1_800_000n); // previous ≤ 35,000 → 20 % of 90,000
    expect(hard('ES-BI', 9_000_000n)).toBe(900_000n); // previous > 85,000 → 10 %
    expect(hard('ES-NA')).toBe(435_000n); // 5 % × (100,000 − 10,000 − 3,000)
  });

  it('foral 2026 deadlines: Basque 25th moved past the weekend, Navarra on weekdays', () => {
    const d = (t: SimTerritory, form: Parameters<typeof filingDeadline>[0]['form'], period: string) => filingDeadline({ form, period }, rulePack(t)).answers![0]!.value;
    for (const t of ['ES-VI', 'ES-BI', 'ES-SS'] as const) expect(d(t, '203', '2026')).toBe('2026-10-26');
    expect(d('ES-VI', '303', '2026-Q1')).toBe('2026-04-27');
    expect(d('ES-SS', '110', '2025-Q4')).toBe('2026-02-02');
    expect(d('ES-NA', 'F-69', '2026-Q2')).toBe('2026-08-05');
    expect(() => d('ES-SS', '303', '2026-Q1')).toThrow();
  });
});
