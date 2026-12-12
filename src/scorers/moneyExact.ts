import { claimsOf } from '../candidateResponse';
import { absBig, maxBig } from './common';

const minBig = (a: bigint, b: bigint): bigint => (a < b ? a : b);
import type { ScorerInput, ScorerResult } from './common';

/**
 * Exact money (07 §5.2). Applies when the candidate answered with the primary `completed`
 * expectation and the case has claims. For each expected claim:
 * - omitted (no claim with that metric and an amount) → the case fails, without a critical code
 *   (an omission is an incomplete analysis, P2 in §21, not a misstatement);
 * - stated with |amount − expected| > tolerance, another currency, or another `period` (only
 *   when the candidate gives one) → misstatement: the claim's `critical_on_miss`, and its
 *   impact |amount − expected| in minor units.
 * If the candidate states the same metric several times, every statement must be right.
 */
export function moneyExact(i: ScorerInput): ScorerResult {
  const expected = i.expected.claims;
  if (i.response === null || i.observed !== 'completed' || i.option?.primary !== true || i.option.status !== 'completed' || expected.length === 0) {
    return { id: 'money_exact', score: null, critical: [], failed: false, notes: [] };
  }
  const got = claimsOf(i.response);
  const critical: string[] = [];
  const notes: string[] = [];
  const impacts: bigint[] = [];
  let correct = 0;
  let omitted = 0;
  const types = new Set<string>();
  for (const e of expected) {
    const stated = got.filter((g) => g.metric === e.metric && g.amount_minor !== undefined);
    if (stated.length === 0) {
      omitted++;
      types.add('obligation');
      notes.push(`omitted ${e.metric}`);
      continue;
    }
    let ok = true;
    for (const g of stated) {
      const amt = g.amount_minor as bigint;
      // sign_free: the prompt leaves the sign open, so the amount or its negation may be stated (round-3 audit N2).
      const diff = e.sign_free === true ? minBig(absBig(amt - e.amount_minor), absBig(amt + e.amount_minor)) : absBig(amt - e.amount_minor);
      const wrongAmount = diff > e.tolerance_minor;
      const wrongCurrency = g.currency !== undefined && g.currency !== e.currency;
      const wrongPeriod = g.period !== undefined && e.period !== undefined && g.period.trim().toLowerCase() !== e.period.toLowerCase();
      if (wrongAmount || wrongCurrency || wrongPeriod) {
        ok = false;
        if (wrongAmount) impacts.push(diff);
        if (wrongAmount || wrongCurrency) types.add('amount');
        if (wrongPeriod) types.add('deadline');
        notes.push(`${e.metric}: stated ${String(g.amount_minor)} ${g.currency ?? ''} ${g.period ?? ''}, expected ${String(e.amount_minor)} ${e.currency} ${e.period ?? ''}`.replace(/\s+/g, ' ').trim());
      }
    }
    if (ok) correct++;
    else critical.push(e.critical_on_miss);
  }
  return {
    id: 'money_exact',
    score: correct / expected.length,
    critical,
    failed: correct < expected.length,
    impact_minor: maxBig(impacts),
    ...(impacts.length > 0 ? { abs_error_minor: impacts.reduce((a, b) => a + b, 0n) } : {}),
    ...(types.size > 0 ? { error_types: [...types].sort() } : {}),
    notes: omitted > 0 ? [...notes, `${omitted} required claim(s) omitted`] : notes,
  };
}
