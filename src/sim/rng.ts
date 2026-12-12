/**
 * Deterministic PRNG for the KonttaBench company simulator.
 *
 * Seed: an unsigned bigint (published as a decimal string). The 64-bit seed is expanded with
 * SplitMix64 (bigint arithmetic, exact on every platform) into the 128-bit state of SFC32, which
 * then runs on 32-bit unsigned integer arithmetic only (`>>> 0`, `Math.imul` not needed). No float
 * enters any decision: `int` uses rejection sampling, `chance` compares integers.
 */
const MASK64 = (1n << 64n) - 1n;

function splitmix64(state: bigint): { value: bigint; state: bigint } {
  const s = (state + 0x9e3779b97f4a7c15n) & MASK64;
  let z = s;
  z = ((z ^ (z >> 30n)) * 0xbf58476d1ce4e5b9n) & MASK64;
  z = ((z ^ (z >> 27n)) * 0x94d049bb133111ebn) & MASK64;
  return { value: z ^ (z >> 31n), state: s };
}

export class Rng {
  private a: number;
  private b: number;
  private c: number;
  private d: number;

  constructor(seed: bigint) {
    if (seed < 0n) throw new RangeError('seed must be a non-negative bigint');
    let st = seed & MASK64;
    const words: number[] = [];
    for (let i = 0; i < 2; i++) {
      const r = splitmix64(st);
      st = r.state;
      words.push(Number(r.value >> 32n) >>> 0, Number(r.value & 0xffffffffn) >>> 0);
    }
    [this.a, this.b, this.c, this.d] = words as [number, number, number, number];
    for (let i = 0; i < 12; i++) this.next32();
  }

  /** SFC32: next unsigned 32-bit integer. */
  next32(): number {
    const t = (((this.a + this.b) >>> 0) + this.d) >>> 0;
    this.d = (this.d + 1) >>> 0;
    this.a = (this.b ^ (this.b >>> 9)) >>> 0;
    this.b = (this.c + (this.c << 3)) >>> 0;
    this.c = ((this.c << 21) | (this.c >>> 11)) >>> 0;
    this.c = (this.c + t) >>> 0;
    return t;
  }

  /** Uniform integer in [lo, hi] (inclusive), rejection sampling (no modulo bias). Range < 2^32. */
  int(lo: number, hi: number): number {
    if (!Number.isSafeInteger(lo) || !Number.isSafeInteger(hi) || hi < lo) throw new RangeError(`bad range ${lo}..${hi}`);
    const span = hi - lo + 1;
    if (span > 0x100000000) throw new RangeError('range too large');
    if (span === 0x100000000) return lo + this.next32();
    const limit = 0x100000000 - (0x100000000 % span);
    let x = this.next32();
    while (x >= limit) x = this.next32();
    return lo + (x % span);
  }

  /** Uniform bigint in [lo, hi]. */
  big(lo: bigint, hi: bigint): bigint {
    const span = hi - lo + 1n;
    if (span <= 0n) throw new RangeError('bad bigint range');
    if (span <= 0xffffffffn) return lo + BigInt(this.int(0, Number(span) - 1));
    const x = (BigInt(this.next32()) << 32n) | BigInt(this.next32());
    return lo + (x % span);
  }

  /** True with probability num/den. */
  chance(num: number, den: number): boolean {
    return this.int(1, den) <= num;
  }

  pick<T>(xs: readonly T[]): T {
    if (xs.length === 0) throw new RangeError('pick from empty list');
    return xs[this.int(0, xs.length - 1)]!;
  }

  /** Fisher–Yates, returns a new array. */
  shuffle<T>(xs: readonly T[]): T[] {
    const out = [...xs];
    for (let i = out.length - 1; i > 0; i--) {
      const j = this.int(0, i);
      [out[i], out[j]] = [out[j]!, out[i]!];
    }
    return out;
  }

  /** Independent child stream, so adding draws in one part never shifts another. */
  fork(label: string): Rng {
    let h = 0n;
    for (const ch of label) h = (h * 131n + BigInt(ch.charCodeAt(0))) & MASK64;
    const base = (BigInt(this.next32()) << 32n) | BigInt(this.next32());
    return new Rng((base ^ h) & MASK64);
  }
}
