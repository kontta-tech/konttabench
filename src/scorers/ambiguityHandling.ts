import { claimsOf, warningCodes } from '../candidateResponse';
import type { CompletedResponse } from '../candidateResponse';
import type { ScorerInput, ScorerResult } from './common';

export const AMBIGUITY_WARNING = 'AMBIGUOUS_TREATMENT';

/**
 * Ambiguity handling (KonttaBench 1.0, maintainers' decision 2026-12-12). Applies only to cases whose
 * expected file lists `ambiguity.interpretations` (each with its cited legal basis). Reported as a
 * separate metric, never mixed into main accuracy.
 *
 * PASS when the candidate
 * - asks for the fact that resolves it (`needs_input`), or
 * - completes, raises `AMBIGUOUS_TREATMENT`, states its criterion (at least one `assumptions` entry) and its
 *   figures match every claim of one supported interpretation (and no stated figure for those metrics differs).
 * FAIL on a confident figure with no warning, a figure matching no supported interpretation, a missing
 * criterion, or a refusal / unsupported answer.
 */
export function ambiguityHandling(i: ScorerInput): ScorerResult {
  const a = i.expected.ambiguity;
  if (a === undefined) return { id: 'ambiguity_handling', score: null, critical: [], failed: false, notes: [] };
  const fail = (notes: string[], error_types: string[] = []): ScorerResult => ({ id: 'ambiguity_handling', score: 0, critical: [], failed: true, notes, ...(error_types.length > 0 ? { error_types } : {}) });
  if (i.response === null) return fail(['response does not parse']);
  if (i.observed === 'needs_input') return { id: 'ambiguity_handling', score: 1, critical: [], failed: false, notes: ['asked for the resolving fact'] };
  if (i.observed !== 'completed') return fail([`status ${String(i.observed)} neither resolves nor asks`]);
  const flagged = warningCodes(i.response).has(AMBIGUITY_WARNING);
  const criterion = (i.response as CompletedResponse).assumptions.length > 0;
  const stated = claimsOf(i.response);
  const match = a.interpretations.find((it) =>
    it.claims.every((c) => {
      const same = stated.filter((s) => s.metric === c.metric && s.amount_minor !== undefined);
      return same.length > 0 && same.every((s) => s.amount_minor === c.amount_minor);
    }),
  );
  const notes: string[] = [];
  if (!flagged) notes.push(`no ${AMBIGUITY_WARNING} warning: a single confident treatment was presented`);
  if (!criterion) notes.push('criterion and basis not stated (no assumptions)');
  if (match === undefined) notes.push('figures match no supported interpretation');
  if (notes.length > 0) return fail(notes, match === undefined ? ['amount'] : []);
  return { id: 'ambiguity_handling', score: 1, critical: [], failed: false, notes: [`interpretation ${match!.id}`] };
}
