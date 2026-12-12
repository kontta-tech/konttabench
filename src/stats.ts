/**
 * Statistics for KonttaBench (07 §5.4–§5.5, spec §21). Pure and deterministic: every resampling
 * takes an explicit seed.
 */

export const Z95 = 1.96;

/** Two-sided Wilson score interval. With 0 successes of n the upper limit is z²/(n+z²). */
export function wilson(successes: number, n: number, z = Z95): { p: number; lower: number; upper: number } {
  if (n <= 0) return { p: Number.NaN, lower: 0, upper: 1 };
  const p = successes / n;
  const z2 = z * z;
  const denom = 1 + z2 / n;
  const centre = (p + z2 / (2 * n)) / denom;
  const half = (z * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n))) / denom;
  // Exact endpoints at the boundaries (no float residue).
  const lower = successes === 0 ? 0 : Math.max(0, centre - half);
  const upper = successes === n ? 1 : Math.min(1, centre + half);
  return { p, lower, upper };
}

/** One-sided ≈95 % upper bound on the failure rate after 0 failures in n independent trials (§21). */
export function ruleOfThree(n: number): number {
  return 3 / n;
}

/** pass^k: share of cases whose k attempts all pass (07 §5.4). Cases with no attempts are ignored. */
export function passHatK(attemptsByCase: boolean[][]): number {
  const cases = attemptsByCase.filter((a) => a.length > 0);
  if (cases.length === 0) return Number.NaN;
  return cases.filter((a) => a.every(Boolean)).length / cases.length;
}

/**
 * Unbiased pass^k estimate (τ-bench): per case with n ≥ k attempts and c successes, C(c,k)/C(n,k),
 * averaged over cases. Cases with fewer than k attempts are excluded; `null` when none has k.
 */
export function passHatKEstimate(attemptsByCase: boolean[][], k: number): number | null {
  const cases = attemptsByCase.filter((a) => a.length >= k);
  if (cases.length === 0 || k < 1) return null;
  const comb = (n: number, r: number): number => {
    if (r < 0 || r > n) return 0;
    let x = 1;
    for (let i = 1; i <= r; i++) x = (x * (n - r + i)) / i;
    return x;
  };
  return cases.reduce((s, a) => s + comb(a.filter(Boolean).length, k) / comb(a.length, k), 0) / cases.length;
}

/** Mean pass@1 over attempts: the average per-attempt success rate, case-weighted. */
export function passAt1(attemptsByCase: boolean[][]): number {
  const cases = attemptsByCase.filter((a) => a.length > 0);
  if (cases.length === 0) return Number.NaN;
  return cases.reduce((s, a) => s + a.filter(Boolean).length / a.length, 0) / cases.length;
}

/** mulberry32: small, fast, fully specified 32-bit PRNG. */
export function prng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function percentile(sorted: number[], q: number): number {
  if (sorted.length === 0) return Number.NaN;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.floor(q * sorted.length)));
  return sorted[idx]!;
}

export interface BootstrapResult {
  estimate: number;
  lower: number;
  upper: number;
  reps: number;
  seed: number;
  clusters: number;
}

/** Macro mean: mean over clusters of the mean value inside each cluster. */
function clusterMeans<T>(rows: readonly T[], key: (r: T) => string, value: (r: T) => number): Map<string, number> {
  const acc = new Map<string, { s: number; n: number }>();
  for (const r of rows) {
    const k = key(r);
    const a = acc.get(k) ?? { s: 0, n: 0 };
    a.s += value(r);
    a.n += 1;
    acc.set(k, a);
  }
  return new Map([...acc].sort((x, y) => x[0].localeCompare(y[0])).map(([k, a]) => [k, a.s / a.n]));
}

/**
 * Percentile bootstrap (95 %) of the macro mean, resampling whole clusters (`family_id`) with
 * replacement: correlated cases inside a family never count as independent evidence.
 */
export function bootstrapByCluster<T extends Record<string, unknown>>(
  rows: readonly T[],
  key: keyof T & string = 'family_id' as keyof T & string,
  reps = 10_000,
  seed = 1,
  value: (r: T) => number = (r) => Number(r.success ?? 0),
): BootstrapResult {
  const means = [...clusterMeans(rows, (r) => String(r[key]), value).values()];
  const k = means.length;
  const estimate = k === 0 ? Number.NaN : means.reduce((a, b) => a + b, 0) / k;
  if (k === 0) return { estimate, lower: Number.NaN, upper: Number.NaN, reps, seed, clusters: 0 };
  const rand = prng(seed);
  const stats: number[] = [];
  for (let r = 0; r < reps; r++) {
    let s = 0;
    for (let j = 0; j < k; j++) s += means[Math.floor(rand() * k)]!;
    stats.push(s / k);
  }
  stats.sort((a, b) => a - b);
  return { estimate, lower: percentile(stats, 0.025), upper: percentile(stats, 0.975), reps, seed, clusters: k };
}

/**
 * Paired bootstrap by cluster of the difference candidate − baseline in macro mean. Only clusters
 * present in both runs enter. A «better than» claim needs the interval to exclude 0.
 */
export function pairedBootstrapByCluster(
  baseline: ReadonlyArray<{ cluster: string; value: number }>,
  candidate: ReadonlyArray<{ cluster: string; value: number }>,
  reps = 10_000,
  seed = 1,
): BootstrapResult {
  const a = clusterMeans(baseline, (r) => r.cluster, (r) => r.value);
  const b = clusterMeans(candidate, (r) => r.cluster, (r) => r.value);
  const diffs = [...a.keys()].filter((k) => b.has(k)).map((k) => b.get(k)! - a.get(k)!);
  const k = diffs.length;
  const estimate = k === 0 ? Number.NaN : diffs.reduce((x, y) => x + y, 0) / k;
  if (k === 0) return { estimate, lower: Number.NaN, upper: Number.NaN, reps, seed, clusters: 0 };
  const rand = prng(seed);
  const stats: number[] = [];
  for (let r = 0; r < reps; r++) {
    let s = 0;
    for (let j = 0; j < k; j++) s += diffs[Math.floor(rand() * k)]!;
    stats.push(s / k);
  }
  stats.sort((x, y) => x - y);
  return { estimate, lower: percentile(stats, 0.025), upper: percentile(stats, 0.975), reps, seed, clusters: k };
}

function binom(n: number, k: number): bigint {
  let r = 1n;
  for (let i = 1; i <= k; i++) r = (r * BigInt(n - k + i)) / BigInt(i);
  return r;
}

export interface McNemarResult {
  /** Discordant pairs: a passes and b fails. */
  b: number;
  /** Discordant pairs: a fails and b passes. */
  c: number;
  /** Exact two-sided binomial p-value (the one to use). */
  pValue: number;
  /** χ² with continuity correction, (|b−c|−1)²/(b+c), for reference. */
  chi2: number;
}

/** Paired McNemar test on per-case outcomes (same cases, same order). Exact binomial p-value. */
export function mcnemar(a: readonly boolean[], bOutcomes: readonly boolean[]): McNemarResult {
  if (a.length !== bOutcomes.length) throw new RangeError('mcnemar: both runs must cover the same cases');
  let b = 0;
  let c = 0;
  for (let i = 0; i < a.length; i++) {
    if (a[i] && !bOutcomes[i]) b++;
    else if (!a[i] && bOutcomes[i]) c++;
  }
  const n = b + c;
  if (n === 0) return { b, c, pValue: 1, chi2: 0 };
  let tail = 0n;
  for (let i = 0; i <= Math.min(b, c); i++) tail += binom(n, i);
  const SCALE = 10n ** 18n;
  const p = Number((2n * tail * SCALE) / 2n ** BigInt(n)) / 1e18;
  return { b, c, pValue: Math.min(1, p), chi2: (Math.abs(b - c) - 1) ** 2 / n };
}

/** Holm–Bonferroni adjusted p-values, in the input order (monotone, capped at 1). */
export function holm(pvalues: readonly number[]): number[] {
  const m = pvalues.length;
  const order = pvalues.map((p, i) => ({ p, i })).sort((x, y) => x.p - y.p || x.i - y.i);
  const adj = new Array<number>(m);
  let running = 0;
  order.forEach(({ p, i }, rank) => {
    running = Math.max(running, Math.min(1, (m - rank) * p));
    adj[i] = running;
  });
  return adj;
}

/**
 * Area under the risk–coverage curve over non-abstaining answers (07 §5.7). Answers are sorted by
 * confidence (desc, ties by id); risk at coverage i/n is the error rate of the top i. Lower is
 * better. `null` when no answer carries a confidence.
 */
export function aurc(rows: ReadonlyArray<{ id: string; confidence?: number; correct: boolean }>): number | null {
  const scored = rows.filter((r) => typeof r.confidence === 'number').sort((x, y) => y.confidence! - x.confidence! || x.id.localeCompare(y.id));
  if (scored.length === 0) return null;
  let errors = 0;
  let area = 0;
  scored.forEach((r, i) => {
    if (!r.correct) errors++;
    area += errors / (i + 1);
  });
  return area / scored.length;
}

export function quantile(values: readonly number[], q: number): number {
  const s = [...values].sort((a, b) => a - b);
  if (s.length === 0) return Number.NaN;
  const pos = (s.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return s[lo]! + (s[hi]! - s[lo]!) * (pos - lo);
}
