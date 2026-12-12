import { describe, expect, it } from 'vitest';
import { cashPath, liquidity } from './cfoLiquidity';
import type { Flow } from './cfoLiquidity';

const START = 4_850_000n;
const RESERVE = 1_500_000n;

const D1: Flow[] = [
  { day: 5, amount: -1_200_000n, kind: 'pago' },
  { day: 10, amount: -756_000n, kind: 'impuesto' },
  { day: 15, amount: -540_000n, kind: 'impuesto' },
  { day: 20, amount: -1_000_000n, kind: 'pago' },
  { day: 35, amount: 1_400_000n, kind: 'cobro' },
  { day: 50, amount: -580_000n, kind: 'pago' },
  { day: 75, amount: 1_000_000n, kind: 'cobro' },
];

describe('cfoLiquidity oracle', () => {
  it('Oracle_D1', () => {
    const r = liquidity(START, D1, RESERVE);
    expect(r.final).toBe(3_174_000n);
    expect(r.min).toEqual({ day: 20, balance: 1_354_000n });
    expect(r.endHeadroom).toBe(1_674_000n);
    expect(r.immediateCapacity).toBe(0n);
    expect(r.reserveDeficit).toBe(146_000n);
  });

  it('Oracle_D1_DailyPath', () => {
    expect(cashPath(START, D1)).toEqual([
      { day: 0, balance: 4_850_000n },
      { day: 5, balance: 3_650_000n },
      { day: 10, balance: 2_894_000n },
      { day: 15, balance: 2_354_000n },
      { day: 20, balance: 1_354_000n },
      { day: 35, balance: 2_754_000n },
      { day: 50, balance: 2_174_000n },
      { day: 75, balance: 3_174_000n },
    ]);
  });

  it('Oracle_VariantA', () => {
    const a: Flow[] = D1.map((f) => (f.kind === 'cobro' ? { ...f, day: 85 } : f));
    const r = liquidity(START, a, RESERVE);
    expect(r.min).toEqual({ day: 50, balance: 774_000n });
    expect(r.reserveDeficit).toBe(726_000n);
    expect(r.final).toBe(3_174_000n);
  });

  it('Oracle_VariantB', () => {
    const b: Flow[] = D1.map((f) => (f.kind === 'cobro' ? { ...f, amount: (f.amount * 70n) / 100n } : f));
    const r = liquidity(START, b, RESERVE);
    expect(r.final).toBe(2_454_000n);
    expect(r.endHeadroom).toBe(954_000n);
    expect(r.min).toEqual({ day: 20, balance: 1_354_000n });
  });

  it('Oracle_Mutants', () => {
    const base = liquidity(START, D1, RESERVE);
    const oneCent = D1.map((f, i) => (i === 3 ? { ...f, amount: f.amount - 1n } : f));
    expect(liquidity(START, oneCent, RESERVE).final).not.toBe(base.final);
    const swapped = D1.map((f) => (f.day === 20 ? { ...f, day: 35 } : f.day === 35 ? { ...f, day: 20 } : f));
    expect(liquidity(START, swapped, RESERVE).min).not.toEqual(base.min);
  });

  it('sums flows of the same day before checking the minimum', () => {
    const flows: Flow[] = [
      { day: 10, amount: -500n, kind: 'pago' },
      { day: 10, amount: 500n, kind: 'cobro' },
    ];
    expect(liquidity(1_000n, flows, 0n).min).toEqual({ day: 0, balance: 1_000n });
    expect(cashPath(1_000n, flows)).toEqual([
      { day: 0, balance: 1_000n },
      { day: 10, balance: 1_000n },
    ]);
  });

  it('is independent of the order flows are given in', () => {
    expect(liquidity(START, [...D1].reverse(), RESERVE)).toEqual(liquidity(START, D1, RESERVE));
  });

  it('reports positive capacity and no deficit when the path never touches the reserve', () => {
    const r = liquidity(5_000n, [{ day: 3, amount: -1_000n, kind: 'pago' }], 2_000n);
    expect(r.immediateCapacity).toBe(2_000n);
    expect(r.reserveDeficit).toBe(0n);
  });

  it('rejects non-integer or negative days', () => {
    expect(() => cashPath(0n, [{ day: -1, amount: 1n, kind: 'cobro' }])).toThrow();
    expect(() => cashPath(0n, [{ day: 1.5, amount: 1n, kind: 'cobro' }])).toThrow();
  });
});
