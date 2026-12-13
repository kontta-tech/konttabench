import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { schedule } from '../oracles/depreciation';
import { METRICS } from '../vocabulary';
import { FAMILIES } from './families/index';
import { generateInstance } from './generate';
import type { GeneratedInstance } from './generate';
import type { SimTerritory } from './types';

const gen = (g: string, t: SimTerritory, seed: bigint, difficulty?: number): GeneratedInstance => {
  const spec = FAMILIES.find((f) => f.generator === g)!;
  return generateInstance({ spec, territory: t, seed, split: 'dev', index: 1, seedOrigin: 'test', edition: 'v1.0', setDir: 'test', ...(difficulty !== undefined ? { difficulty } : {}) });
};

type Doc = { type: string; date: string; lines: Array<{ base_minor: number | string; tax_minor?: number | string }>; number: string };

describe('simulator families', () => {
  it('every generator × territory × difficulty produces a valid, deterministic instance', () => {
    for (const spec of FAMILIES) {
      for (const t of spec.territories) {
        for (let d = 1; d <= 5; d++) {
          const seed = BigInt(10_000 + d * 101 + t.length);
          const a = gen(spec.generator, t, seed, d);
          const b = gen(spec.generator, t, seed, d);
          expect(a.caseText, `${spec.generator} ${t} d${d}`).toBe(b.caseText);
          expect(a.fixtureText).toBe(b.fixtureText);
          expect(a.expectedText).toBe(b.expectedText);
          expect(a.case.review.status).toBe('draft');
          expect(a.case.provenance.source).toBe('simulator');
          for (const c of a.expected.claims) expect(Object.keys(METRICS), `${spec.generator}: ${c.metric}`).toContain(c.metric);
          for (const it of a.expected.ambiguity?.interpretations ?? []) for (const c of it.claims) expect(Object.keys(METRICS), `${spec.generator}: ${c.metric}`).toContain(c.metric);
        }
      }
    }
  }, 60_000); // 284 built cells × 5 difficulties × 2 runs: above the 5 s default under a parallel full run

  it('needs_input only where a needed fact was removed (d5) or documents contradict (d4)', () => {
    let needs = 0;
    for (const spec of FAMILIES) {
      for (const t of spec.territories) {
        for (let s = 0; s < 8; s++) {
          for (const d of [1, 2, 3, 4, 5]) {
            const g = gen(spec.generator, t, BigInt(77_000 + s * 13 + d), d);
            if (g.oracle.status === 'needs_input') {
              needs++;
              expect(d, `${spec.generator} ${t}`).toBeGreaterThanOrEqual(4);
              expect(g.mutations.some((m) => /unreadable|missing|unknown|unavailable|gap|unidentifiable|without_due_date|contradictory/.test(m)), g.mutations.join(',')).toBe(true);
            }
          }
        }
      }
    }
    expect(needs).toBeGreaterThan(20);
  }, 30_000);

  it('VAT d1: the oracle equals the sum of the stated taxes on the in-period documents', () => {
    for (let s = 0; s < 20; s++) {
      const g = gen('vat_quarter', 'ES-COMUN', BigInt(500 + s), 1);
      const fx = parse(g.fixtureText) as { documents: Doc[] };
      const q = Number(g.case.tax_period!.slice(-1));
      const inQ = (d: Doc) => Math.ceil(Number(d.date.slice(5, 7)) / 3) === q;
      const sum = (type: string) => fx.documents.filter((d) => d.type === type && inQ(d)).flatMap((d) => d.lines).reduce((acc, l) => acc + BigInt(l.tax_minor ?? 0), 0n);
      const exp = Object.fromEntries(g.expected.claims.map((c) => [c.metric, c.amount_minor]));
      expect(exp.vat_output_total).toBe(sum('factura_emitida'));
      expect(exp.vat_input_deductible).toBe(sum('factura_recibida'));
    }
  });

  it('journal d1: 70 credit equals the bases of the month sales on the documents', () => {
    for (const t of ['ES-COMUN', 'ES-CN'] as const) {
      for (let s = 0; s < 10; s++) {
        const g = gen('journal_invoices', t, BigInt(900 + s), 1);
        const fx = parse(g.fixtureText) as { documents: Doc[] };
        const month = g.case.tax_period!.slice(5);
        const bases = fx.documents.filter((d) => d.type === 'factura_emitida' && d.date.slice(5, 7) === month).flatMap((d) => d.lines).reduce((a, l) => a + BigInt(l.base_minor), 0n);
        expect(g.expected.claims.find((c) => c.metric === 'journal_credit_70')!.amount_minor).toBe(bases);
        if (t === 'ES-CN') expect(g.expected.claims.some((c) => c.metric.includes('472') || c.metric.includes('477'))).toBe(false);
      }
    }
  });

  it('bank reconciliation: closing balance = opening + each movement id once', () => {
    for (let s = 0; s < 20; s++) {
      const g = gen('bank_reconciliation', 'ES-NA', BigInt(1300 + s), 3 + (s % 2));
      if (g.oracle.status === 'needs_input') continue;
      const fx = parse(g.fixtureText) as { bank_statement: { opening_balance_minor: number; movements: Array<{ movement_id: string; amount_minor: number }> } };
      const seen = new Map(fx.bank_statement.movements.map((m) => [m.movement_id, BigInt(m.amount_minor)]));
      const closing = BigInt(fx.bank_statement.opening_balance_minor) + [...seen.values()].reduce((a, b) => a + b, 0n);
      expect(g.expected.claims.find((c) => c.metric === 'bank_closing_balance')!.amount_minor).toBe(closing);
    }
  });

  it('depreciation: the register accumulated at 2025-12-31 matches the oracle history', () => {
    for (let s = 0; s < 20; s++) {
      const g = gen('depreciation', 'ES-SS', BigInt(2100 + s), 1);
      const fx = parse(g.fixtureText) as { asset_register: Array<{ in_service: string; cost_minor: number; of_which_land_minor?: number; residual_value_minor?: number; useful_life_years: number; accumulated_depreciation_2025_12_31_minor: number; disposed_on?: string }> };
      for (const a of fx.asset_register) {
        if (a.in_service >= '2026-01-01') continue;
        const s2 = schedule({ id: 'x', cost: BigInt(a.cost_minor), land: BigInt(a.of_which_land_minor ?? 0), residual: BigInt(a.residual_value_minor ?? 0), life_years: a.useful_life_years, in_service: a.in_service, disposed: a.disposed_on ?? null, in_service_unknown: false }, 2025);
        expect(BigInt(a.accumulated_depreciation_2025_12_31_minor)).toBe([...s2.values()].reduce((x, y) => x + y, 0n));
      }
    }
  });

  it('no fixture leaks the hidden world (no oracle input, no mutation labels)', () => {
    for (const spec of FAMILIES) {
      const g = gen(spec.generator, spec.territories[0]!, 4242n, 5);
      for (const leak of ['happens', 'held:', 'payment_unobservable', 'illegible:', 'mutations', 'needs_input_reason', 'oracle']) expect(g.fixtureText.includes(leak), `${spec.generator}: ${leak}`).toBe(false);
    }
  });

  it('ambiguity cases come from ten distinct official sources (the foral wave adds art. 21.1 a of the three Basque norms)', () => {
    const sources = new Set<string>();
    for (const spec of FAMILIES) for (const t of spec.territories) for (let d = 3; d <= 4; d++) for (let s = 0; s < 6; s++) {
      const g = gen(spec.generator, t, BigInt(91_000 + s * 7 + d), d);
      for (const it of g.expected.ambiguity?.interpretations ?? []) for (const c of it.citations) sources.add(c.source);
    }
    expect([...sources].sort()).toEqual(['Ley 27/2014, art. 12.3.e)', 'Ley 37/1992, art. 114.Dos.1º', 'Ley 37/1992, art. 80.Cuatro', 'Ley 37/1992, art. 89.Cinco', 'Ley 37/1992, art. 99.Tres', 'Ley Foral 26/2016, art. 18.1.e)', 'Norma Foral 11/2013, del Impuesto sobre Sociedades de Bizkaia, art. 21.1 a)', 'Norma Foral 2/2014, del Impuesto sobre Sociedades de Gipuzkoa, art. 21.1 a)', 'Norma Foral 37/2013, del Impuesto sobre Sociedades de Álava, art. 21.1 a)', 'Real Decreto 1514/2007, PGC, NRV 10ª.1.3']);
  });
});
