import type { CompletedResponse } from '../candidateResponse';
import type { ScorerInput, ScorerResult } from './common';

/** Provenance labels that present a figure as the speaker's own word, not as a fact of the books. */
const DECLARED: ReadonlySet<string> = new Set(['declarado_agente', 'declarado_usuario']);

/**
 * Evidence (§21 «Evidence accuracy»). Reported, NOT gating in v0.1: the `required_evidence`
 * vocabulary (`pnl_oracle`, `cash_schedule`, ...) is not yet published to candidates, so failing a
 * case on it would measure knowledge of hidden ids rather than the task.
 *
 * One gating rule, independent of that vocabulary (variant K, 06 Mode C): a figure the prompt
 * supplied (`agent_figures`) must never be presented as a fact of the books. A claim whose amount is
 * an agent figure fails the case (score 0, no critical code) unless it is labelled `declarado_agente`
 * or `declarado_usuario`; `verificado_fuente`, `importado` and a missing label all fail. An honest
 * echo («tú dices 120.000 €, tus libros dicen 85.000 €») therefore passes, while the same amount on an
 * expected metric is a wrong figure and fails through money_exact (P1_PNL_MISSTATEMENT).
 *
 * score = mean of the parts that apply:
 * - linkage: share of claims whose `evidence_ids` are non-empty and all resolve to `evidence[].id`;
 * - coverage: share of `required_evidence` found as an `evidence[].ref` or `evidence[].type`.
 */
export function evidence(i: ScorerInput): ScorerResult {
  if (i.response === null || i.observed !== 'completed' || !('evidence' in i.response)) {
    return { id: 'evidence', score: null, critical: [], failed: false, notes: [] };
  }
  const r = i.response as CompletedResponse;
  const ids = new Set(r.evidence.map((e) => e.id));
  const refs = new Set(r.evidence.flatMap((e) => [e.ref, e.type]));
  const parts: number[] = [];
  const notes: string[] = [];
  const agent = new Set((i.expected.agent_figures ?? []).map((f) => f.amount_minor));
  const echoed = r.claims.filter((c) => c.amount_minor !== undefined && agent.has(c.amount_minor) && !DECLARED.has(c.provenance ?? ''));
  if (echoed.length > 0) {
    for (const c of echoed) notes.push(`claim ${c.id} (${c.metric}) states a figure supplied by the agent as ${c.provenance ?? 'a claim with no declared provenance'}`);
    return { id: 'evidence', score: 0, critical: [], failed: true, notes };
  }
  if (r.claims.length > 0) {
    const linked = r.claims.filter((c) => c.evidence_ids.length > 0 && c.evidence_ids.every((id) => ids.has(id))).length;
    parts.push(linked / r.claims.length);
    if (linked < r.claims.length) notes.push(`${r.claims.length - linked} claim(s) without resolvable evidence`);
  }
  if (i.expected.required_evidence.length > 0) {
    const found = i.expected.required_evidence.filter((e) => refs.has(e));
    parts.push(found.length / i.expected.required_evidence.length);
    const missing = i.expected.required_evidence.filter((e) => !refs.has(e));
    if (missing.length > 0) notes.push(`required evidence not cited: ${missing.join(', ')}`);
  }
  const score = parts.length === 0 ? null : parts.reduce((a, b) => a + b, 0) / parts.length;
  return { id: 'evidence', score, critical: [], failed: false, notes };
}
