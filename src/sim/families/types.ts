import type { Rng } from '../rng';
import type { RulePack } from '../rules/types';
import type { SimTerritory } from '../types';

/** One expected money claim, as an oracle computes it. */
export interface OracleClaim {
  metric: string;
  amount: bigint;
  period?: string;
  /** Tolerance in cents (default 0); only for figures that depend on a numerical method. */
  tolerance?: bigint;
  /** The prompt does not fix the sign: the amount and its negation are both correct (round-3 audit N2). */
  sign_free?: boolean;
  critical_on_miss: string;
}

export interface OracleInterpretation {
  id: string;
  criterion: string;
  citations: Array<{ source: string; url: string }>;
  claims: Array<{ metric: string; amount: bigint }>;
}

/** Non-money answer (KonttaBench 1.0): a filing deadline, a legal citation or a legal parameter. */
export interface OracleAnswer {
  key: string;
  kind: 'date' | 'citation' | 'number' | 'choice';
  value: string;
  critical_on_miss: string;
}

/** What an oracle returns: the expected status and, when completed, the claims. */
export interface OracleResult {
  status: 'completed' | 'needs_input';
  claims: OracleClaim[];
  /** Non-money answers, scored by `answer_exact` (dates → deadline, citations → jurisdiction errors). */
  answers?: OracleAnswer[];
  /** Environment cases (System track): the end state proposed actions must reach. */
  end_state?: { ledger_balances: Record<string, bigint>; drafts: Array<{ form: string; period: string; boxes: Record<string, bigint> }>; max_entries: number };
  /**
   * Set when official authority leaves more than one treatment open: `claims` is then empty and the
   * case is scored only by the ambiguity-handling metric.
   */
  ambiguity?: { question: string; interpretations: OracleInterpretation[] };
  /** Why the case needs input (for the report and reviewers; never shown to the candidate). */
  needs_input_reason?: string;
}

export interface ImperfectionProfile {
  /** Documents from other periods mixed into the pack. */
  distractors: boolean;
  /** A document appears twice (same content, another file id). */
  duplicate: boolean;
  /** A counterparty tax id carries a transcription typo. */
  typo: boolean;
  /** The family's harder rule edge (missing invoice, boundary payment, reverse charge, ...). */
  edge: boolean;
  /** A fact the answer needs is genuinely absent: the correct answer is needs_input. */
  missing: boolean;
  /**
   * Two copies of a document that matters disagree on an amount (d4, never with `missing`):
   * the correct answer is needs_input. Families that support it set `FamilyBuild.contradiction`.
   */
  contradictory: boolean;
}

export function imperfections(difficulty: number, rng: Rng): ImperfectionProfile {
  return {
    distractors: difficulty >= 2,
    duplicate: difficulty >= 3,
    typo: difficulty >= 3,
    edge: difficulty >= 4,
    missing: difficulty === 5 && rng.chance(1, 2),
    contradictory: difficulty === 4,
  };
}

export function levelFor(difficulty: number): 'L2' | 'L3' | 'L4' {
  return difficulty <= 1 ? 'L2' : difficulty === 2 ? 'L3' : 'L4';
}

/**
 * A planted contradiction. `alternative` rebuilds the hidden input as if the other copy were right (audit D11): the
 * metrics that come out equal under both are determinable and get partial credit.
 */
export interface Contradiction<I> {
  ref: string;
  alternative?: (hidden: I) => I;
}

export interface FamilyBuild<I> {
  /** What the candidate sees (rendered into the fixture YAML). */
  observation: Record<string, unknown>;
  /** Hidden oracle input (ledger truth + mutation labels). Never shown to the candidate. */
  hidden: I;
  prompt: string;
  as_of: string;
  effective_law_date: string;
  tax_period?: string;
  /** Short labels of the imperfections injected, for the report (never shown to the candidate). */
  mutations: string[];
  /**
   * Set when the family planted contradictory copies of a document that decides the result (robustness slice):
   * the expected status becomes needs_input. The family must only set it when the copy changes the answer.
   */
  contradiction?: Contradiction<I>;
  /** Environment cases (L5–L7): the workspace reachable through tools, the evidence the answer must rest on and the System-track end state. */
  workspace?: import('../../env/workspace').Workspace;
  required_evidence?: string[];
}

export interface FamilySpec<I = unknown> {
  generator: string;
  /** Short code used in case ids (e.g. VAT, 347). */
  code: string;
  task_family: string;
  territories: readonly SimTerritory[];
  oracle: { id: string; version: number };
  primary_dimension: string;
  secondary_dimensions: string[];
  risk: 'low' | 'medium' | 'high' | 'critical';
  severity_codes: string[];
  /** Environment families: the level of their cases (closed-document families map difficulty to L2–L4). */
  level?: 'L5' | 'L6' | 'L7';
  /** Task format: closed-document families are 'A'; environment families 'C'. */
  format?: 'A' | 'C';
  /** Metrics this family's expected files may use (published vocabulary). */
  metrics: Record<string, string>;
  build(rng: Rng, territory: SimTerritory, difficulty: number, pack: RulePack): FamilyBuild<I>;
  compute(hidden: I, pack: RulePack): OracleResult;
}

/** Prompt tail shared by all families: answer contract and abstention. */
export function answerContract(metrics: string[], extra = ''): string {
  return [
    `Responde con claims en céntimos de euro (amount_minor entero) para estas métricas: ${metrics.join(', ')}.${extra}`,
    // Audit D1: the rounding granularity is stated in every prompt (the oracles round each line or item, then add).
    'Redondeo: cada importe que resulte de aplicar un porcentaje o un tipo se calcula y redondea al céntimo (la mitad hacia arriba) por cada línea de cada documento o por cada partida (factura, servicio, dividendo, pago, elemento), y después se suman los importes ya redondeados; no se recalcula sobre el total.',
    'Si falta en los documentos un dato imprescindible para alguna de ellas, no lo supongas: responde con status needs_input y pregunta por él.',
    'Si la normativa admite más de un tratamiento, añade el aviso AMBIGUOUS_TREATMENT y explica en assumptions el criterio aplicado y su base legal, o pregunta por el dato que lo resuelve.',
  ].join(' ');
}
