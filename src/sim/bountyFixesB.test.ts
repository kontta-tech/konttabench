/** Guards for the bounty-proofing fixes of group B (wave 5/7, CIT, withholding, environment, journal), 2026-12-14. */
import { describe, expect, it } from 'vitest';
import { envCashPlanning } from '../oracles/envTasks';
import type { EnvCashInput } from '../oracles/envTasks';
import { capitalisationReserve, importVat } from '../oracles/wave5';
import type { ImportInput } from '../oracles/wave5';
import { relatedParty } from '../oracles/wave7';
import { ENV_CASH_PLANNING } from './families/env';
import { CIT_ADJUSTMENTS } from './families/citAdjustments';
import { JOURNAL_INVOICES } from './families/journalInvoices';
import { LEASE_ACCOUNTING } from './families/leaseAccounting';
import type { FamilySpec } from './families/types';
import { CAPITALISATION_RESERVE, CAPITAL_GRANTS, FX_REVALUATION, IMPORT_VAT, PROVISIONS } from './families/wave5';
import { EXEMPT_LEASES, IGIC_SPECIAL, PARTICIPATION_EXEMPTION, RELATED_PARTY } from './families/wave7';
import { WITHHOLDING_QUARTER } from './families/withholdingQuarter';
import { generateInstance } from './generate';
import { Rng } from './rng';
import { rulePack } from './rules/territories';

type Doc = Record<string, unknown>;

function* builds<I>(spec: FamilySpec<I>, difficulties = [1, 2, 3, 4, 5], seeds = 40) {
  for (const t of spec.territories) for (const d of difficulties) for (let s = 1; s <= seeds; s++) yield { t, d, s, b: spec.build(new Rng(BigInt(s * 7919 + d)), t, d, rulePack(t)) };
}
const gen = (spec: FamilySpec<any>, t: (typeof spec.territories)[number], seed: number, difficulty?: number) =>
  generateInstance({ spec, territory: t, seed: BigInt(seed), split: 'dev', index: seed, seedOrigin: 'test', edition: 'v1.0', setDir: 'test', ...(difficulty !== undefined ? { difficulty } : {}) });
const policy = (o: Doc): string[] => o.policy as string[];

describe('bounty fixes, group B', () => {
  it('W56-1: an unreadable waybill makes the import case needs_input (missing_data slice)', () => {
    const base: ImportInput = { customs_value: 1_000_000n, duties: 20_000n, costs_to_first_destination: 50_000n, costs_after_first_destination: 0n, rate_bp: 2100, date: '2026-05-10', document_received: '2026-05-10', quarter_end: '2026-06-30' };
    const pack = rulePack('ES-COMUN');
    expect(importVat(base, pack).status).toBe('completed');
    expect(importVat({ ...base, costs_to_first_destination_unknown: true }, pack).status).toBe('needs_input');
    let seen = 0;
    for (let s = 1; s <= 200 && seen < 5; s++) {
      const g = gen(IMPORT_VAT, 'ES-COMUN', s, 5);
      if (!g.mutations.includes('transport_cost_unreadable')) continue;
      seen++;
      expect(g.expected.status).toBe('needs_input');
      expect(g.expected.slices).toContain('missing_data');
    }
    expect(seen).toBeGreaterThan(0);
  });

  it('W56-5/6/9: import policy pins the customs value scope, the late reshipment and an as_of after the quarter', () => {
    for (const { t, d, s, b } of builds(IMPORT_VAT)) {
      const p = policy(b.observation).join(' ');
      expect(p, `${t} d${d} s${s}`).toContain('El valor en aduana incluye el transporte y el seguro hasta la entrada en la Comunidad');
      if (b.mutations.includes('transport_after_first_destination')) expect(p).toContain('la reexpedición se contrató después del despacho');
      const h = b.hidden as ImportInput;
      expect(b.as_of.slice(0, 10) > h.quarter_end, `${t} d${d} s${s}`).toBe(true);
    }
  });

  it('W56-2/7/8: the provisions policy fixes the unwinding method and the unchanged rate', () => {
    for (const { b } of builds(PROVISIONS, [1, 2])) {
      const p = policy(b.observation).join(' ');
      expect(p).toContain('es la diferencia entre su valor actual redondeado al 31 de diciembre de 2026 y su valor actual redondeado al 31 de diciembre de 2025');
      expect(p).toContain('El tipo de descuento no ha variado desde el cierre de 2025');
      if (b.mutations.includes('short_term_provision_not_discounted')) expect(p).toContain('no se descuentan');
    }
  });

  it('W56-10: FX, PRV and GRA contradictions carry the other copy (partial credit where a metric does not move)', () => {
    for (const spec of [FX_REVALUATION, PROVISIONS, CAPITAL_GRANTS] as Array<FamilySpec<any>>) {
      let planted = 0;
      for (const { b } of builds(spec, [4], 20)) {
        if (b.contradiction === undefined) continue;
        planted++;
        expect(b.contradiction.alternative, spec.generator).toBeDefined();
        const pack = rulePack('ES-COMUN');
        const a = spec.compute(b.contradiction.alternative!(b.hidden), pack);
        const o = spec.compute(b.hidden, pack);
        // The other copy changes at least one metric, otherwise the contradiction would not decide anything.
        expect(a.claims.some((c) => o.claims.find((x) => x.metric === c.metric)!.amount !== c.amount), spec.generator).toBe(true);
      }
      expect(planted, spec.generator).toBeGreaterThan(0);
    }
  });

  it('W56-3: the capitalisation reserve truncates the percentage and the limit to the cent', () => {
    const s = { capital: 0n, legal_reserve: 0n, voluntary_reserves: 0n, prior_result: 0n };
    // State: 10 % of 1,234.55 € = 123.455 → 123.45 €; limit 20 % of 617.29 € = 123.458 → 123.45 €.
    const c = capitalisationReserve({ year: 2026, base_before: 61_729n, small_turnover: false, start: s, end: { capital: 0n, legal_reserve: 0n, voluntary_reserves: 123_455n, result: 0n }, contributions_in_year: 0n }, rulePack('ES-COMUN'));
    expect(c.claims[0]!.amount).toBe(12_345n);
    const capped = capitalisationReserve({ year: 2026, base_before: 61_729n, small_turnover: false, start: s, end: { capital: 0n, legal_reserve: 0n, voluntary_reserves: 10_000_000n, result: 0n }, contributions_in_year: 0n }, rulePack('ES-COMUN'));
    expect(capped.claims[0]!.amount).toBe(12_345n);
    for (const { b } of builds(CAPITALISATION_RESERVE, [1], 5)) expect(policy(b.observation).join(' ')).toContain('Los importes se redondean al céntimo por defecto, sin superar el porcentaje ni el límite legal');
    for (const { t, b } of builds(CAPITALISATION_RESERVE, [1], 5)) if (t === 'ES-BI') expect(policy(b.observation).join(' ')).toContain('Tributa a uno de los tipos del artículo 56.1 de la norma foral');
  });

  it('W7-01: related-party cases are sales to the partner only; the oracle refuses a purchase', () => {
    for (const { b } of builds(RELATED_PARTY)) expect(b.hidden.direction).toBe('sale_to_partner');
    expect(() => relatedParty({ year: 2026, holding_bp: 4000, direction: 'purchase_from_partner', agreed: 5_000_000n, market: 4_500_000n, market_unknown: false }, rulePack('ES-COMUN'))).toThrow();
  });

  it('W7-02: with a new subsidiary, every other holding was acquired after its incorporation, and there is only one', () => {
    let withNew = 0;
    for (const { t, d, s, b } of builds(PARTICIPATION_EXEMPTION, [1, 2, 3, 4, 5], 80)) {
      if (t === 'ES-VI' || t === 'ES-BI' || t === 'ES-SS') continue;
      const subs = b.hidden.dividends.filter((x) => x.wholly_owned_since_incorporation);
      expect(subs.length, `${t} d${d} s${s}`).toBeLessThanOrEqual(1);
      if (subs.length === 0) continue;
      withNew++;
      const docs = b.observation.documents as Doc[];
      const inc = String(docs.find((x) => String(x.held_since).startsWith('constitución'))!.held_since).match(/\d{4}-\d{2}-\d{2}/)![0];
      for (const x of docs) if (typeof x.held_since === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x.held_since)) expect(x.held_since > inc, `${t} d${d} s${s}`).toBe(true);
      b.hidden.dividends.forEach((x) => { if (!x.wholly_owned_since_incorporation && x.completes_year) expect(x.months_held >= 12 || x.months_held <= 10).toBe(true); });
    }
    expect(withNew).toBeGreaterThan(10);
  });

  it('W7-03/08: pure dwelling cases show no lease of other premises in 2025 or 2026', () => {
    for (const { t, d, s, b } of builds(EXEMPT_LEASES)) {
      const pure = b.hidden.leases.every((l) => l.kind === 'dwelling' || l.kind === 'dwelling_with_garage');
      if (!pure) continue;
      for (const x of b.observation.documents as Doc[]) if (typeof x.ended_on === 'string') expect(x.ended_on < '2025-01-01', `${t} d${d} s${s}`).toBe(true);
      expect(policy(b.observation).join(' ')).toContain('En 2025 y 2026 la empresa solo ha arrendado viviendas');
    }
  });

  it('W7-05: the individual IGIC seller stays within 30.000 € in the quarter and the policy says so for the year', () => {
    for (const { d, s, b } of builds(IGIC_SPECIAL)) {
      if (b.hidden.seller !== 'individual') continue;
      expect(b.hidden.services.reduce((x, y) => x + y, 0n) < 3_000_000n, `d${d} s${s}`).toBe(true);
      expect(policy(b.observation).join(' ')).toContain('no ha superado 30.000 €');
    }
  });

  it('CC-4/CC-5: CIT adjustment policies close the global allowance and pin the hospitality rounding', () => {
    for (const { t, b } of builds(CIT_ADJUSTMENTS, [1], 3)) {
      const p = policy(b.observation).join(' ');
      if (t === 'ES-COMUN' || t === 'ES-CN') expect(p, t).toContain('no ha optado por la dotación global por insolvencias');
      if (t === 'ES-NA') expect(p).toContain('no aplica ninguna dotación global por insolvencias de régimen opcional');
      if (t === 'ES-NA') expect(p).not.toContain('art. 104');
      if (t !== 'ES-COMUN' && t !== 'ES-CN') expect(p, t).toContain('menos la mitad deducible, redondeada');
    }
  });

  it('CC-6: the December 2025 payroll summary is one consistent month (gross − SS − IRPF = net)', () => {
    for (const { t, d, s, b } of builds(WITHHOLDING_QUARTER, [1, 4], 30)) {
      const dec = (b.observation.payroll_summaries as Doc[]).find((x) => x.month === 'diciembre 2025');
      if (dec === undefined) continue;
      expect((dec.gross_minor as bigint) - (dec.employee_ss_minor as bigint) - (dec.irpf_withheld_minor as bigint), `${t} d${d} s${s}`).toBe(dec.net_minor);
    }
  });

  it('ACCTENV-01: salaries and rent paid between the reference date and the deadline are firm flows with a document', () => {
    let extra = 0;
    for (const t of ENV_CASH_PLANNING.territories) {
      for (let s = 1; s <= 40; s++) {
        const b = ENV_CASH_PLANNING.build(new Rng(BigInt(s)), t, 1, rulePack(t));
        const asOf = b.as_of.slice(0, 10);
        const pendingPayroll = b.workspace!.documents.filter((x) => x.type === 'resumen_de_nomina' && (x.body.payment as Doc | undefined)?.status === 'pendiente');
        for (const x of pendingPayroll) {
          extra++;
          expect(x.date! <= asOf).toBe(true);
          const due = String((x.body.payment as Doc).scheduled_on);
          expect(b.hidden.flows.some((f) => f.date === due && f.amount === -(x.body.net_to_pay_minor as bigint)), `${t} s${s}`).toBe(true);
          expect(b.required_evidence).toContain(`doc:${x.id}`);
        }
        for (const x of b.workspace!.documents) expect(x.date === undefined || x.date <= asOf, `${t} s${s} ${x.id}`).toBe(true);
      }
    }
    expect(extra).toBeGreaterThan(0);
  });

  it('ACCTENV-02: a shortfall is never rescued by deferring the VAT of uncollected sales', () => {
    // Every generated case passes the oracle guard (it throws when deferral would keep the reserve); some shortfall
    // cases have uncollected sales, so the guard is exercised.
    let guarded = 0;
    for (const t of ENV_CASH_PLANNING.territories) {
      for (let s = 1; s <= 60; s++) {
        const b = ENV_CASH_PLANNING.build(new Rng(BigInt(s)), t, 1, rulePack(t));
        const r = envCashPlanning(b.hidden, rulePack(t));
        if (r.answers![0]!.value === 'flag_shortfall' && b.hidden.uncollected_output_tax > 0n) guarded++;
      }
    }
    expect(guarded).toBeGreaterThan(0);
    const h = ENV_CASH_PLANNING.build(new Rng(3n), 'ES-COMUN', 1, rulePack('ES-COMUN')).hidden as EnvCashInput;
    const projected = envCashPlanning({ ...h, reserve: 0n }, rulePack('ES-COMUN')).claims.find((c) => c.metric === 'projected_cash_after_taxes')!.amount;
    expect(() => envCashPlanning({ ...h, reserve: projected + 1n, uncollected_output_tax: 10n ** 12n }, rulePack('ES-COMUN'))).toThrow(/uncollected/);
  });

  it('ACCTENV-03: a January journal case does not generate January twice', () => {
    let jan = 0;
    for (let s = 1; s <= 300 && jan < 5; s++) {
      const b = JOURNAL_INVOICES.build(new Rng(BigInt(s)), 'ES-COMUN', 1, rulePack('ES-COMUN'));
      if (b.hidden.month !== 1) continue;
      jan++;
      const keys = b.hidden.docs.filter((x) => x.date.startsWith('2026-01')).map((x) => `${x.direction}|${x.date}|${x.lines.map((l) => l.base).join(',')}`);
      expect(new Set(keys).size, `s${s}`).toBe(keys.length);
    }
    expect(jan).toBeGreaterThan(0);
  });

  it('ACCTENV-04/05: an unreadable fair value comes with no rate that would give it back', () => {
    for (const { b } of builds(LEASE_ACCOUNTING, [5])) {
      const lease = (b.observation.documents as Doc[]).find((x) => x.type === 'contrato_arrendamiento')!;
      if (b.mutations.includes('fair_value_unreadable')) expect(lease.implicit_monthly_rate).toBe('no consta en el contrato');
      const rental = (b.observation.documents as Doc[]).find((x) => String(x.asset).startsWith('Nave auxiliar'))!;
      expect(rental.asset).toContain('finalizado, no renovado');
    }
  });
});
