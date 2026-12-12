/** Integer-cent helpers for the simulator (generator side). Oracles keep their own copy (independence). */

/** amount × basisPoints / 10000, rounded half away from zero to the cent. */
export function pctHalfUp(amountMinor: bigint, basisPoints: number): bigint {
  const num = amountMinor * BigInt(basisPoints);
  const neg = num < 0n;
  const a = neg ? -num : num;
  const q = a / 10000n;
  const r = a % 10000n;
  const rounded = r * 2n >= 10000n ? q + 1n : q;
  return neg ? -rounded : rounded;
}

/** Round a rational amount num/den (den > 0) half away from zero. */
export function divHalfUp(num: bigint, den: bigint): bigint {
  if (den <= 0n) throw new RangeError('den must be positive');
  const neg = num < 0n;
  const a = neg ? -num : num;
  const q = a / den;
  const r = a % den;
  const rounded = r * 2n >= den ? q + 1n : q;
  return neg ? -rounded : rounded;
}

export function sum(xs: Iterable<bigint>): bigint {
  let s = 0n;
  for (const x of xs) s += x;
  return s;
}
