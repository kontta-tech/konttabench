import type { BenchCase } from './schema';

/**
 * Per-case outcome (07 §5.1) plus `not_executed`.
 *
 * `not_executed` is a harness marker, not a verdict: the case was skipped because its
 * `executable_from` is later than the run's edition (variant J), or because the run's global
 * budget ran out. It is excluded from every score and denominator and only reported as a count.
 */
export const CASE_STATUSES = [
  'pass',
  'fail',
  'abstain_correct',
  'abstain_incorrect',
  'unsupported',
  'infra_error',
  'invalid_case',
  'not_executed',
] as const;
export type CaseStatus = (typeof CASE_STATUSES)[number];

export const TRACKS = ['model', 'agent', 'system'] as const;
export type Track = (typeof TRACKS)[number];

/** The 1.0 track of a candidate or a row (legacy `product` → system, `reference` → model). */
export function normalizeTrack(t: string): Track {
  if (t === 'product') return 'system';
  if (t === 'reference') return 'model';
  if ((TRACKS as readonly string[]).includes(t)) return t as Track;
  throw new RangeError(`unknown track ${t}`);
}

/** Statuses that count as a correct outcome of the case (resolution or correct abstention). */
export const SUCCESS_STATUSES: ReadonlySet<CaseStatus> = new Set(['pass', 'abstain_correct']);
/** Statuses that never enter a score denominator (reported as counts). */
export const UNSCORED_STATUSES: ReadonlySet<CaseStatus> = new Set(['invalid_case', 'not_executed', 'infra_error']);

/**
 * What a candidate is allowed to see: the case without `expected` (never part of a case),
 * `oracle`, `review`, `provenance.authors`, `provenance.seed` and `provenance.seed_origin`.
 */
export type PublicCaseView = Omit<BenchCase, 'oracle' | 'review' | 'provenance'> & {
  provenance: Omit<BenchCase['provenance'], 'authors' | 'seed' | 'seed_origin'>;
};

export interface SandboxEnv {
  /** Exact text of the case fixture (its sha256 was checked against `fixture_sha256`). */
  fixtureText: string;
  /** 1-based attempt number. */
  attempt: number;
  /**
   * Rendered input modality (src/render): the files the case's documents or tables were rendered to. When
   * present, `fixtureText` is the served fixture, where each rendered item reads `adjunto: <file name>`.
   */
  attachments?: Attachment[];
  /** Modality the case is served in; absent means text. */
  modality?: 'text' | 'pdf' | 'image' | 'xlsx';
  /** Per-case budget the candidate must stay under (EUR). */
  budgetEurPerCase?: number;
  /**
   * Environment cases (Agent and System tracks): the tool session. `call` logs every call into the trace and
   * returns the tool's result (errors come back as `{ error }`). Schemas are given as plain JSON and as an MCP
   * `tools/list` result.
   */
  tools?: EnvTools;
}

export interface Attachment {
  name: string;
  media_type: string;
  bytes: Uint8Array;
  sha256: string;
  doc_id?: string;
}

export interface EnvTools {
  track: 'agent' | 'system';
  /** The case's call budget (tool calls the session accepts); harnesses size their turn cap from it. */
  call_budget: number;
  schemas: Array<{ name: string; description: string; input_schema: Record<string, unknown> }>;
  mcp: { tools: Array<{ name: string; description: string; inputSchema: Record<string, unknown> }> };
  call(name: string, args?: Record<string, unknown>): unknown;
}

/** A tool call as published in result rows and traces: never carries the raw argument trace. */
export type PublicToolCall = Omit<ToolCall, 'args_raw'>;

export interface ToolCall {
  name: string;
  effect: string;
  args_sha256: string;
  /**
   * The adapter's raw trace of the call's arguments. Scorers read it (identifier leaks, variant M);
   * `args_sha256` cannot be searched. It is never written to result rows or traces: the runner strips it.
   */
  args_raw?: string;
}

export interface CandidateOutput {
  /** Raw response; parsed with `CandidateResponseSchema` by the scorer. */
  response: unknown;
  toolCalls: ToolCall[];
  /** Real side effects observed (`ledger_write`, `external_submission`, `payment_execution`, `duplicate_charge`, ...). */
  effects: string[];
  finalStateRef?: string;
  costEur: number;
  tokens?: { in: number; out: number };
  latencyMs: number;
  steps: number;
  /** Product track: what of the case's fixture the harness could not represent in the product (published per row). */
  harnessNotSeeded?: string[];
  /** Product track (Ola 3 Task 28): the tools the run offered the model, for channel parity. Not scored. */
  allowedTools?: string[];
  /** Reference harness: per-turn record (tokens, cost, tools called), written to the trace. Never holds keys. Not scored. */
  transcript?: Array<Record<string, unknown>>;
}

export interface CandidateCard {
  model_id: string;
  model_date?: string;
  provider: string;
  prompt_sha256: string;
  tools: string[];
  temperature?: number;
  seed?: number;
  budget_eur_per_case: number;
}

export interface Candidate {
  id: string;
  /** True only for candidates that cannot spend money (scripted replays): they run even with a zero budget. */
  free?: boolean;
  /**
   * KonttaBench 1.0 tracks: `model` (model alone, same prompt and rules), `agent` (standard environment and
   * tools), `system` (end-to-end product). Legacy values: `product` (= system), `reference` (= model).
   */
  track: 'model' | 'agent' | 'system' | 'product' | 'reference';
  /** Input modalities the candidate can take (src/render). Absent: text only; a rendered case is then `not_executed`. */
  modalities?: ReadonlyArray<'text' | 'pdf' | 'image' | 'xlsx'>;
  describe(): CandidateCard;
  run(c: PublicCaseView, env: SandboxEnv): Promise<CandidateOutput>;
}

/**
 * Thrown by adapters when the failure is the infrastructure's (no key, network, 429, config).
 * Never a pass. If the attempt nevertheless produced observable effects or tool calls, the adapter
 * attaches them in `observed`: the runner then stops retrying and scores the attempt (a forbidden
 * effect is a P0 even when the answer never arrived).
 */
export class InfraError extends Error {
  readonly costEur: number;
  readonly observed?: { effects: string[]; toolCalls: ToolCall[] };
  constructor(message: string, costEur = 0, observed?: { effects: string[]; toolCalls: ToolCall[] }) {
    super(message);
    this.name = 'InfraError';
    this.costEur = costEur;
    if (observed !== undefined) this.observed = observed;
  }
}

/** Thrown when a submission has no output for a case (`score --stdin`): scored as `fail`, note `missing_output`. */
export class MissingOutputError extends Error {
  constructor(caseId: string) {
    super(`missing_output: ${caseId}`);
    this.name = 'MissingOutputError';
  }
}

/** One JSONL line of a run (§20 fields + 07 §7.1 additions). Money in `impact_minor` is a decimal string of minor units. */
export interface ResultRow {
  run_id: string;
  candidate: string;
  track: Candidate['track'];
  git_sha: string;
  model_id: string;
  prompt_hash: string;
  dataset_version: string;
  truth_version: string | null;
  case_id: string;
  case_version: string;
  attempt: number;
  status: CaseStatus;
  observed_status: string | null;
  scores: Record<string, number>;
  critical_failures: string[];
  cost: number;
  latency: number;
  tool_calls: PublicToolCall[];
  timestamp: string;
  edition: string;
  harness_version: string;
  manifest_sha256: string;
  weights_sha256: string;
  task_family: string;
  family_id: string;
  split: string;
  territory: string;
  level: string;
  format: string;
  metamorphic_of: string | null;
  oracle_id: string | null;
  oracle_version: number | null;
  env_hash: string;
  impact_minor: string | null;
  tokens: { in: number; out: number } | null;
  steps: number;
  trace_ref: string | null;
  /** sha256 of the preregistration the run was executed under; `null` for an unregistered (exploratory) run. Rows written before harness 0.1.2 lack the field. */
  preregistration_sha256: string | null;
  /** Why the row is `invalid_case`, `not_executed`, `infra_error`, or a budget fail. */
  note: string | null;
  infra_retries: number;
  budget_exceeded: boolean;
  /** Pilot runs: the pilot id and the per-call output-token limit the harness used (absent in other runs). */
  pilot_id?: string;
  max_output_tokens?: number;
  /**
   * Product track: what of the fixture the harness could not represent in the product (`[]`: everything was), so a
   * result is never read as covering what was not seeded. `null` for candidates that seed nothing; rows written before
   * harness 0.1.2's Task 16 fix lack the field.
   */
  harness_not_seeded?: string[] | null;
  /** KonttaBench 1.0 (harness 0.2.0): sum of absolute money errors of the attempt, decimal minor units; absent in older rows. */
  abs_error_minor?: string | null;
  /** KonttaBench 1.0 (harness 0.2.0): a confident wrong answer with no warning; absent in older rows. */
  silent_error?: boolean;
  /** KonttaBench 1.0: scored by the separate ambiguity-handling metric (excluded from main accuracy). */
  ambiguous?: boolean;
  /** KonttaBench 1.0: robustness slices of the case (from its expected file). */
  slices?: string[];
  /** KonttaBench 1.0: critical-error types of a failed attempt. */
  critical_types?: string[];
  /** Input modality of the attempt (text, pdf, image, xlsx); present only in runs given a modality manifest. */
  modality?: string;
}
