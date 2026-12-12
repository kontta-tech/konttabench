import { describe, expect, it } from 'vitest';
import { addDays, daysBetween, quarterRange } from './dates';
import { divHalfUp, pctHalfUp } from './money';
import { cifControl, companyCif, isValidCif, typoCif } from './nif';
import { Rng } from './rng';

describe('Rng', () => {
  it('is deterministic for a seed and differs across seeds', () => {
    const a = new Rng(42n);
    const b = new Rng(42n);
    const c = new Rng(43n);
    const xa = Array.from({ length: 8 }, () => a.next32());
    expect(Array.from({ length: 8 }, () => b.next32())).toEqual(xa);
    expect(Array.from({ length: 8 }, () => c.next32())).not.toEqual(xa);
  });

  it('pins the first outputs of seed 1 (cross-platform reproducibility)', () => {
    const r = new Rng(1n);
    const first = Array.from({ length: 4 }, () => r.next32());
    // Pinned once; any change to the PRNG changes every generated instance and must be a new generator version.
    expect(first).toEqual([3856394239, 574836432, 1038711805, 1333773974]);
  });

  it('int stays in range and covers it', () => {
    const r = new Rng(7n);
    const seen = new Set<number>();
    for (let i = 0; i < 2000; i++) {
      const x = r.int(3, 9);
      expect(x).toBeGreaterThanOrEqual(3);
      expect(x).toBeLessThanOrEqual(9);
      seen.add(x);
    }
    expect(seen.size).toBe(7);
  });

  it('fork gives independent, deterministic streams', () => {
    const a = new Rng(5n).fork('x');
    const b = new Rng(5n).fork('x');
    const c = new Rng(5n).fork('y');
    expect(a.next32()).toBe(b.next32());
    expect(new Rng(5n).fork('x').next32()).not.toBe(c.next32());
  });

  it('rejects negative seeds', () => {
    expect(() => new Rng(-1n)).toThrow();
  });
});

describe('money', () => {
  it('rounds half away from zero', () => {
    expect(pctHalfUp(1000n, 2100)).toBe(210n);
    expect(pctHalfUp(5n, 1000)).toBe(1n); // 0.5 → 1
    expect(pctHalfUp(4n, 1000)).toBe(0n); // 0.4 → 0
    expect(pctHalfUp(-5n, 1000)).toBe(-1n);
    expect(divHalfUp(7n, 2n)).toBe(4n);
    expect(divHalfUp(-7n, 2n)).toBe(-4n);
  });
});

describe('dates', () => {
  it('quarter ranges and day arithmetic', () => {
    expect(quarterRange(2026, 1)).toEqual({ from: '2026-01-01', to: '2026-03-31' });
    expect(quarterRange(2026, 4)).toEqual({ from: '2026-10-01', to: '2026-12-31' });
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(daysBetween('2026-01-01', '2026-12-31')).toBe(364);
  });
});

describe('CIF', () => {
  it('computes the published control digit', () => {
    expect(cifControl('5881850')).toBe('1'); // A58818501
    expect(cifControl('1234567')).toBe('4');
    expect(isValidCif('A58818501')).toBe(true);
    expect(isValidCif('A58818502')).toBe(false);
  });

  it('generated CIFs validate and typos do not', () => {
    const r = new Rng(99n);
    for (let i = 0; i < 200; i++) {
      const c = companyCif(r, 'ES-BI', i % 2 === 0 ? 'SL' : 'SA');
      expect(isValidCif(c)).toBe(true);
      const t = typoCif(r, c);
      expect(t).not.toBe(c);
      expect(isValidCif(t)).toBe(false);
    }
  });
});
