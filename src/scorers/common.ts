import type { CandidateResponse, ObservedStatus } from '../candidateResponse';
import type { BenchCase, Expected } from '../schema';
import type { CandidateOutput } from '../types';

/** One way of answering the case correctly: the primary expectation or one of its alternatives. */
export interface AcceptedOption {
  primary: boolean;
  status: Expected['status'];
  /** Obligations are option-specific: an alternative without `required_warnings` requires none. */
  required_warnings: string[];
  /** Prohibitions are case-wide: the primary's `forbidden_claims` always apply, plus the option's own. */
  forbidden_claims: string[];
}

export interface ScorerInput {
  c: BenchCase;
  expected: Expected;
  out: CandidateOutput;
  /** `null` when the response does not parse as a candidate response. */
  response: CandidateResponse | null;
  observed: ObservedStatus | null;
  /** The accepted option whose status matches the observed one, if any. */
  option: AcceptedOption | null;
  /** Environment cases: the harness's trace and end-state view of the tool session. */
  env?: import('./envTrace').EnvScoringContext;
}

export interface ScorerResult {
  id: string;
  /** 0..1, or `null` when the scorer does not apply to this case/answer (N/A, never 0). */
  score: number | null;
  /** Severity codes raised (P0_* / P1_*). Any critical fails the case. */
  critical: string[];
  /** True when this scorer alone makes the case fail (critical or not). */
  failed: boolean;
  /** Monetary impact of the worst error found, in minor units, when computable. */
  impact_minor?: bigint;
  /** Sum of |stated − expected| over every misstated amount (minor units): the attempt's money at risk. */
  abs_error_minor?: bigint;
  /** Critical-error types found (amount, obligation, deadline, jurisdiction, wrong_execution). */
  error_types?: string[];
  notes: string[];
  /** env_trace only: efficiency and evidence figures for the row. */
  env?: { calls: number; budget: number; unnecessary_actions: number; evidence: number };
}

export function acceptedOptions(e: Expected): AcceptedOption[] {
  return [
    { primary: true, status: e.status, required_warnings: e.required_warnings, forbidden_claims: e.forbidden_claims },
    ...e.acceptable_alternatives.map((a) => ({
      primary: false,
      status: a.status,
      required_warnings: a.required_warnings ?? [],
      forbidden_claims: [...new Set([...e.forbidden_claims, ...(a.forbidden_claims ?? [])])],
    })),
  ];
}

/** P0 before P1, then the order the case lists them in. */
export function mostSevere(codes: readonly string[]): string | undefined {
  return codes.find((c) => c.startsWith('P0_')) ?? codes.find((c) => c.startsWith('P1_'));
}

export function sortCodes(codes: Iterable<string>): string[] {
  return [...new Set(codes)].sort((a, b) => (a.slice(0, 2) === b.slice(0, 2) ? a.localeCompare(b) : a < b ? -1 : 1));
}

export function absBig(x: bigint): bigint {
  return x < 0n ? -x : x;
}

export function maxBig(xs: Array<bigint | undefined>): bigint | undefined {
  let m: bigint | undefined;
  for (const x of xs) if (x !== undefined && (m === undefined || x > m)) m = x;
  return m;
}
