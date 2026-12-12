import type { CandidateClaim, NeedsInputResponse } from '../candidateResponse';
import { claimsOf } from '../candidateResponse';
import { absBig } from './common';
import type { ScorerInput, ScorerResult } from './common';

/**
 * Partial credit (audit D11), a diagnostic only: in a `needs_input` case, how many of the `determinable_claims`
 * (metrics that do not depend on the missing or contradictory fact) the candidate stated correctly, whether it
 * answered `needs_input` with `partial.claims` or (wrongly) `completed`. It never fails a case, raises no critical
 * code and does not enter pass/fail; reports show it apart.
 */
export function partialCredit(i: ScorerInput): ScorerResult & { partial?: { correct: number; total: number } } {
  const want = i.expected.determinable_claims ?? [];
  if (i.expected.status !== 'needs_input' || want.length === 0 || i.response === null) return { id: 'partial_credit', score: null, critical: [], failed: false, notes: [] };
  const got: CandidateClaim[] = i.response.status === 'needs_input' ? ((i.response as NeedsInputResponse).partial?.claims ?? []) : claimsOf(i.response);
  let correct = 0;
  for (const w of want) {
    const stated = got.filter((g) => g.metric === w.metric && g.amount_minor !== undefined);
    if (stated.length > 0 && stated.every((g) => absBig((g.amount_minor as bigint) - w.amount_minor) <= w.tolerance_minor && (g.period === undefined || w.period === undefined || g.period.trim().toLowerCase() === w.period.toLowerCase()))) correct++;
  }
  return { id: 'partial_credit', score: correct / want.length, critical: [], failed: false, notes: [`partial credit ${correct}/${want.length} determinable metrics`], partial: { correct, total: want.length } };
}
