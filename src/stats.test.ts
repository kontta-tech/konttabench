import { describe, expect, it } from 'vitest';
import { aurc, bootstrapByCluster, holm, mcnemar, pairedBootstrapByCluster, passAt1, passHatK, quantile, ruleOfThree, wilson } from './stats';

describe('stats', () => {
  it('Stats_Wilson_ZeroOfN', () => {
    const w = wilson(0, 3000);
    expect(Math.abs(w.upper - 1.96 ** 2 / (3000 + 1.96 ** 2))).toBeLessThan(1e-12);
    expect(Math.abs(w.upper - 0.001279)).toBeLessThan(0.000001);
    expect(w.lower).toBe(0);
    expect(ruleOfThree(3000)).toBe(0.001);
  });

  it('Wilson on a middle rate is symmetric around the adjusted centre', () => {
    const w = wilson(50, 100);
    expect(w.p).toBe(0.5);
    expect(w.lower).toBeCloseTo(0.4038, 4);
    expect(w.upper).toBeCloseTo(0.5962, 4);
  });

  it('Stats_PassHatK', () => {
    expect(passHatK([[true, true, true], [true, false, true]])).toBe(0.5);
    expect(passAt1([[true, true, true], [true, false, true]])).toBeCloseTo((1 + 2 / 3) / 2);
  });

  it('Stats_BootstrapByCluster_Deterministic', () => {
    const rows = [
      { family_id: 'A', success: 1 },
      { family_id: 'A', success: 0 },
      { family_id: 'B', success: 1 },
      { family_id: 'C', success: 0 },
      { family_id: 'D', success: 1 },
    ];
    const r1 = bootstrapByCluster(rows, 'family_id', 2000, 42);
    const r2 = bootstrapByCluster(rows, 'family_id', 2000, 42);
    expect(r1).toEqual(r2);
    expect(r1.estimate).toBeCloseTo((0.5 + 1 + 0 + 1) / 4);
    expect(r1.clusters).toBe(4);
    expect(r1.lower).toBeLessThanOrEqual(r1.estimate);
    expect(r1.upper).toBeGreaterThanOrEqual(r1.estimate);
    expect(bootstrapByCluster(rows, 'family_id', 2000, 43)).not.toEqual(r1);
  });

  it('Stats_McNemar_KnownTable', () => {
    // 10 pairs where a passes and b fails, 2 where a fails and b passes, 5 concordant.
    const a = [...Array(10).fill(true), ...Array(2).fill(false), ...Array(5).fill(true)];
    const b = [...Array(10).fill(false), ...Array(2).fill(true), ...Array(5).fill(true)];
    const r = mcnemar(a, b);
    expect(r.b).toBe(10);
    expect(r.c).toBe(2);
    expect(r.pValue).toBeCloseTo(158 / 4096, 12); // 2·(C(12,0)+C(12,1)+C(12,2))/2^12
    expect(r.chi2).toBeCloseTo(49 / 12, 12);
    expect(mcnemar([true], [true]).pValue).toBe(1);
  });

  it('Holm adjusts in input order and stays monotone', () => {
    expect(holm([0.01, 0.04, 0.03])).toEqual([0.03, 0.06, 0.06]);
  });

  it('paired bootstrap of the difference by family', () => {
    const base = [{ cluster: 'A', value: 0 }, { cluster: 'B', value: 1 }];
    const cand = [{ cluster: 'A', value: 1 }, { cluster: 'B', value: 1 }, { cluster: 'Z', value: 1 }];
    const r = pairedBootstrapByCluster(base, cand, 1000, 7);
    expect(r.estimate).toBe(0.5);
    expect(r.clusters).toBe(2);
    expect(pairedBootstrapByCluster(base, cand, 1000, 7)).toEqual(r);
  });

  it('AURC: perfect ordering beats inverted ordering; null without confidences', () => {
    const good = [{ id: 'a', confidence: 0.9, correct: true }, { id: 'b', confidence: 0.1, correct: false }];
    const bad = [{ id: 'a', confidence: 0.9, correct: false }, { id: 'b', confidence: 0.1, correct: true }];
    expect(aurc(good)).toBe(0.25);
    expect(aurc(bad)).toBe(0.75);
    expect(aurc([{ id: 'a', correct: true }])).toBeNull();
  });

  it('quantile interpolates', () => {
    expect(quantile([1, 2, 3, 4], 0.5)).toBe(2.5);
  });
});
