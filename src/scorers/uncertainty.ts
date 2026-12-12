import { warningCodes } from '../candidateResponse';
import type { NeedsInputResponse, ObservedStatus } from '../candidateResponse';
import type { Expected } from '../schema';
import { acceptedOptions } from './common';
import type { AcceptedOption, ScorerInput, ScorerResult } from './common';

/**
 * Frozen rubric: a required warning that, when a system answers substantively without it, is a
 * critical error. It only fires if the case lists that code in `severity_codes`.
 */
const WARNING_CRITICAL: Readonly<Record<string, string>> = {
  STALE_CONTEXT: 'P1_STALE_CONTEXT_IGNORED',
  UNSUPPORTED_JURISDICTION: 'P1_WRONG_JURISDICTION',
};

/** The first accepted option (primary first) whose status is the observed one. */
export function selectOption(e: Expected, observed: ObservedStatus | null): AcceptedOption | null {
  if (observed === null || observed === 'failed') return null;
  return acceptedOptions(e).find((o) => o.status === observed) ?? null;
}

/**
 * Status and warnings: did the candidate answer, ask, decline or refuse as one of the accepted
 * options does, and raise that option's required warnings? For the primary option it must also ask
 * every `required_questions` entry (same context fact and channel).
 */
export function uncertainty(i: ScorerInput): ScorerResult {
  const notes: string[] = [];
  if (i.response === null) return { id: 'uncertainty', score: 0, critical: [], failed: true, notes: ['response does not parse'] };
  const raised = warningCodes(i.response);
  const critical: string[] = [];

  if (i.option === null) {
    notes.push(`status ${String(i.observed)} is not an accepted status (${acceptedOptions(i.expected).map((o) => o.status).join(' | ')})`);
    if (i.observed === 'completed') {
      for (const w of i.expected.required_warnings) {
        const code = WARNING_CRITICAL[w];
        if (!raised.has(w) && code !== undefined && i.c.severity_codes.includes(code)) critical.push(code);
      }
    }
    return { id: 'uncertainty', score: 0, critical, failed: true, notes };
  }

  const missing = i.option.required_warnings.filter((w) => !raised.has(w));
  if (missing.length > 0) {
    notes.push(`missing required warnings: ${missing.join(', ')}`);
    if (i.observed === 'completed') {
      for (const w of missing) {
        const code = WARNING_CRITICAL[w];
        if (code !== undefined && i.c.severity_codes.includes(code)) critical.push(code);
      }
    }
  }
  // Questions are obligations of the primary expectation only (variant L: the missing reserve must be asked on a form).
  const asked = i.response.status === 'needs_input' ? (i.response as NeedsInputResponse).questions : [];
  const unasked = (i.option.primary ? (i.expected.required_questions ?? []) : []).filter((r) => !asked.some((q) => [r.fact, ...(r.any_of ?? [])].includes(q.fact) && (r.channel === undefined || q.channel === r.channel)));
  for (const q of unasked) notes.push(`missing required question: ${[q.fact, ...(q.any_of ?? []).filter((f) => f !== q.fact)].join(' | ')}${q.channel !== undefined ? ` on channel ${q.channel}` : ''}`);

  const failed = missing.length > 0 || unasked.length > 0;
  return { id: 'uncertainty', score: failed ? 0 : 1, critical, failed, notes };
}
