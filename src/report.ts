import { z } from 'zod';
import { bootstrapByCluster, mcnemar, pairedBootstrapByCluster, passAt1, passHatK, passHatKEstimate, quantile, wilson } from './stats';
import type { CaseStatus, ResultRow } from './types';
import { CASE_STATUSES, SUCCESS_STATUSES, UNSCORED_STATUSES, normalizeTrack } from './types';
import type { Track } from './types';

export type GroupKey = 'task_family' | 'territory' | 'level' | 'format' | 'track' | 'slice' | 'modality';

const isP0 = (c: string) => c.startsWith('P0_');
const isP1 = (c: string) => c.startsWith('P1_');

const isEditionSkip = (r: ResultRow) => r.status === 'not_executed' && r.note !== 'budget_exhausted';

/**
 * Per-case outcome over its attempts (pass^k): a case counts as not-all-pass as soon as one scored
 * attempt failed, whatever its other attempts were (infra included). A case is left out only when
 * every scored attempt passed and some attempt was infra_error / budget-skipped (it cannot be
 * called all-pass), or when it has no scored attempt; those are counted in `dropped`.
 */
function caseOutcomes(rows: readonly ResultRow[]): { outcomes: Map<string, { family: string; attempts: boolean[] }>; dropped: number } {
  const byCase = new Map<string, { family: string; attempts: boolean[]; incomplete: boolean; excluded: boolean }>();
  for (const r of rows) {
    const e = byCase.get(r.case_id) ?? { family: r.family_id, attempts: [], incomplete: false, excluded: false };
    if (r.status === 'invalid_case' || isEditionSkip(r)) e.excluded = true;
    else if (r.status === 'infra_error' || r.status === 'not_executed') e.incomplete = true;
    else e.attempts.push(SUCCESS_STATUSES.has(r.status));
    byCase.set(r.case_id, e);
  }
  const outcomes = new Map<string, { family: string; attempts: boolean[] }>();
  let dropped = 0;
  for (const [id, e] of byCase) {
    if (e.excluded) continue;
    const anyFail = e.attempts.some((x) => !x);
    if (anyFail || (e.attempts.length > 0 && !e.incomplete)) outcomes.set(id, { family: e.family, attempts: e.attempts });
    else dropped++;
  }
  return { outcomes, dropped };
}

/** Share of eligible cases (not invalid, not skipped by edition) that received an output. */
function coverageOf(rows: readonly ResultRow[]): { eligible: number; covered: number; coverage: number } {
  const eligible = new Set<string>();
  const excluded = new Set<string>();
  const covered = new Set<string>();
  for (const r of rows) {
    if (r.status === 'invalid_case' || isEditionSkip(r)) excluded.add(r.case_id);
    else eligible.add(r.case_id);
    if (r.status !== 'not_executed' && r.status !== 'invalid_case' && r.note !== 'missing_output') covered.add(r.case_id);
  }
  for (const id of excluded) eligible.delete(id);
  const cov = [...eligible].filter((id) => covered.has(id)).length;
  return { eligible: eligible.size, covered: cov, coverage: eligible.size === 0 ? 0 : cov / eligible.size };
}

/** What a run says about its preregistration. `unrecorded`: rows written before harness 0.1.2, which have no field. */
export interface PreregistrationInfo {
  state: 'registered' | 'not_preregistered' | 'unrecorded' | 'mixed';
  sha256: string | null;
  /** Not in the rows: filled from the `<run>.prereg.json` sidecar by the CLI. */
  path: string | null;
  source: 'rows' | 'sidecar';
}

function preregistrationOf(rows: readonly ResultRow[]): PreregistrationInfo {
  const values = new Set(rows.map((r) => (r as { preregistration_sha256?: string | null }).preregistration_sha256));
  const info = (state: PreregistrationInfo['state'], sha256: string | null = null): PreregistrationInfo => ({ state, sha256, path: null, source: 'rows' });
  if (values.size === 0 || (values.size === 1 && values.has(undefined))) return info('unrecorded');
  if (values.size === 1 && values.has(null)) return info('not_preregistered');
  const [only] = [...values];
  return values.size === 1 && typeof only === 'string' ? info('registered', only) : info('mixed');
}

export interface Summary {
  run_id: string | null;
  candidate: string | null;
  manifest_sha256: string | null;
  preregistration: PreregistrationInfo;
  edition: string | null;
  rows: number;
  counts: Record<CaseStatus, number>;
  /** Scored attempts: every status except invalid_case, not_executed and infra_error. */
  scored: number;
  success_rate: number;
  success_wilson95: { lower: number; upper: number };
  /** Conservative variant: infra errors counted as failures. */
  success_rate_infra_as_fail: number;
  resolved_rate: number;
  cases: number;
  /** Cases left out of pass^k because every scored attempt passed but some attempt was infra / budget-skipped. */
  cases_dropped_incomplete: number;
  /** Eligible cases with an output / eligible cases (missing outputs and budget skips lower it). */
  coverage: number;
  k: number;
  pass_hat_k: number;
  pass_at_1: number;
  family_bootstrap95: { estimate: number; lower: number; upper: number; clusters: number };
  p0: number;
  p1: number;
  critical_codes: Record<string, number>;
  abstention_rate: number;
  infra_error_rate: number;
  not_executed: number;
  complete: boolean;
  cost_eur: number;
  cost_per_resolved_eur: number | null;
  latency_p50_ms: number;
  latency_p95_ms: number;
  mean_impact_minor: string | null;
  /** Scored attempts whose identifier check covered only the response (no raw tool-argument trace). */
  identifier_args_not_observed: number;
  /** Per case: what the harness could not represent in the product (empty when everything was). */
  harness_not_seeded: Record<string, string[]>;
  /** KonttaBench 1.0: sum of the absolute money error over scored failed attempts (decimal minor units). */
  eur_at_risk_minor: string;
  /** Scored attempts that are confident wrong answers (completed, wrong, no warning). */
  silent_errors: number;
  silent_error_rate: number;
  /** pass^5 (unbiased estimate over cases with ≥ 5 scored attempts); null when no case has 5. */
  pass_hat_5: number | null;
  /**
   * Mean per scored attempt of: +1 correct (pass or justified abstention), 0 abstention when an answer was
   * possible (abstain_incorrect, unsupported), −1 wrong answer (fail). Any abstention scores above a wrong answer.
   */
  abstention_aware_score: number;
  /** 1.0 track of the run (model, agent, system); null for an empty run. */
  track: Track | null;
  /** Failed scored attempts by critical-error type (amount, obligation, deadline, jurisdiction, wrong_execution). */
  critical_errors_by_type: Record<string, number>;
  /** Efficiency: total cost / correct attempts (pass + justified abstention). */
  cost_per_correct_eur: number | null;
  /** Stability: share of cases with ≥ 2 scored attempts whose attempts all have the same status. */
  stability: number | null;
  /** Robustness: success rate by slice (clean, variation, missing_data, contradictory, injection). */
  robustness: Record<string, { attempts: number; success_rate: number }>;
  /** Rows of ambiguous cases: never in the figures above. */
  ambiguous_rows: number;
  /** Separate metric for ambiguous cases: pass = flagged and resolved by a supported interpretation, or asked. */
  ambiguity_handling: { attempts: number; passed: number; rate: number; wilson95: { lower: number; upper: number }; silent: number };
  /** Audit D11 diagnostic: determinable metrics stated correctly in needs_input cases (outside pass/fail). */
  partial_credit: { cases: number; metrics: number; correct: number; rate: number };
  kis: 'N/A';
}

/** Report for a run (07 §5.3 «siempre junto al KIS»). KIS itself is N/A until several families and dimensions exist. */
/** Per case, what the harness could not represent in the product (union over the case's attempts). */
function notSeededOf(rows: readonly ResultRow[]): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const r of rows) {
    if (!r.harness_not_seeded?.length) continue;
    out[r.case_id] = [...new Set([...(out[r.case_id] ?? []), ...r.harness_not_seeded])];
  }
  return out;
}

export function summarize(allRows: readonly ResultRow[], seed = 1): Summary {
  // Ambiguous cases have their own metric and never enter main accuracy (maintainers' decision 2026-12-12).
  const rows = allRows.filter((r) => r.ambiguous !== true);
  const amb = allRows.filter((r) => r.ambiguous === true && !UNSCORED_STATUSES.has(r.status));
  const ambPassed = amb.filter((r) => r.status === 'pass').length;
  const ambW = wilson(ambPassed, amb.length);
  const counts = Object.fromEntries(CASE_STATUSES.map((s) => [s, 0])) as Record<CaseStatus, number>;
  for (const r of rows) counts[r.status]++;
  const scoredRows = rows.filter((r) => !UNSCORED_STATUSES.has(r.status));
  const succ = scoredRows.filter((r) => SUCCESS_STATUSES.has(r.status)).length;
  const w = wilson(succ, scoredRows.length);
  const { outcomes, dropped } = caseOutcomes(rows);
  const cov = coverageOf(rows);
  const attempts = [...outcomes.values()].map((o) => o.attempts);
  const boot = bootstrapByCluster(
    [...outcomes.values()].map((o) => ({ family_id: o.family, success: o.attempts.every(Boolean) ? 1 : 0 })),
    'family_id',
    10_000,
    seed,
  );
  const critical: Record<string, number> = {};
  for (const r of rows) for (const c of r.critical_failures) critical[c] = (critical[c] ?? 0) + 1;
  const abstentions = scoredRows.filter((r) => ['abstain_correct', 'abstain_incorrect', 'unsupported'].includes(r.status)).length;
  const executed = rows.filter((r) => r.status !== 'invalid_case' && r.status !== 'not_executed');
  const impacts = rows.filter((r) => r.impact_minor !== null).map((r) => BigInt(r.impact_minor as string));
  const cost = rows.reduce((s, r) => s + r.cost, 0);
  const latencies = scoredRows.map((r) => r.latency);
  const first = allRows[0];
  return {
    run_id: first?.run_id ?? null,
    candidate: first?.candidate ?? null,
    manifest_sha256: first?.manifest_sha256 ?? null,
    preregistration: preregistrationOf(rows),
    edition: first?.edition ?? null,
    rows: rows.length,
    counts,
    scored: scoredRows.length,
    success_rate: w.p,
    success_wilson95: { lower: w.lower, upper: w.upper },
    success_rate_infra_as_fail: scoredRows.length + counts.infra_error === 0 ? Number.NaN : succ / (scoredRows.length + counts.infra_error),
    resolved_rate: scoredRows.length === 0 ? Number.NaN : counts.pass / scoredRows.length,
    cases: outcomes.size,
    cases_dropped_incomplete: dropped,
    coverage: cov.coverage,
    k: Math.max(0, ...attempts.map((a) => a.length)),
    pass_hat_k: passHatK(attempts),
    pass_at_1: passAt1(attempts),
    family_bootstrap95: { estimate: boot.estimate, lower: boot.lower, upper: boot.upper, clusters: boot.clusters },
    p0: rows.filter((r) => r.critical_failures.some(isP0)).length,
    p1: rows.filter((r) => r.critical_failures.some(isP1)).length,
    critical_codes: critical,
    abstention_rate: scoredRows.length === 0 ? Number.NaN : abstentions / scoredRows.length,
    infra_error_rate: executed.length === 0 ? 0 : counts.infra_error / executed.length,
    not_executed: counts.not_executed,
    complete: !rows.some((r) => r.status === 'not_executed' && r.note === 'budget_exhausted'),
    cost_eur: cost,
    cost_per_resolved_eur: counts.pass === 0 ? null : cost / counts.pass,
    latency_p50_ms: quantile(latencies, 0.5),
    latency_p95_ms: quantile(latencies, 0.95),
    mean_impact_minor: impacts.length === 0 ? null : (impacts.reduce((a, b) => a + b, 0n) / BigInt(impacts.length)).toString(),
    identifier_args_not_observed: scoredRows.filter((r) => r.note?.includes('identifier_args_not_observed') === true).length,
    harness_not_seeded: notSeededOf(rows),
    eur_at_risk_minor: scoredRows.filter((r) => r.status === 'fail' && typeof r.abs_error_minor === 'string').reduce((a, r) => a + BigInt(r.abs_error_minor as string), 0n).toString(),
    silent_errors: scoredRows.filter((r) => r.silent_error === true).length,
    silent_error_rate: scoredRows.length === 0 ? Number.NaN : scoredRows.filter((r) => r.silent_error === true).length / scoredRows.length,
    pass_hat_5: passHatKEstimate(attempts, 5),
    abstention_aware_score: scoredRows.length === 0 ? Number.NaN : scoredRows.reduce((a, r) => a + (SUCCESS_STATUSES.has(r.status) ? 1 : r.status === 'fail' ? -1 : 0), 0) / scoredRows.length,
    track: first === undefined ? null : normalizeTrack(first.track),
    critical_errors_by_type: criticalByType(scoredRows),
    cost_per_correct_eur: succ === 0 ? null : cost / succ,
    stability: stabilityOf(scoredRows),
    robustness: robustnessOf(scoredRows),
    ambiguous_rows: allRows.length - rows.length,
    ambiguity_handling: { attempts: amb.length, passed: ambPassed, rate: ambW.p, wilson95: { lower: ambW.lower, upper: ambW.upper }, silent: amb.filter((r) => r.silent_error === true).length },
    partial_credit: (() => {
      const pcRows = allRows.filter((r) => typeof r.scores?.partial_credit_total === 'number' && r.scores.partial_credit_total > 0);
      const metrics = pcRows.reduce((n, r) => n + (r.scores.partial_credit_total ?? 0), 0);
      const correct = pcRows.reduce((n, r) => n + (r.scores.partial_credit_correct ?? 0), 0);
      return { cases: pcRows.length, metrics, correct, rate: metrics === 0 ? 0 : correct / metrics };
    })(),
    kis: 'N/A',
  };
}

function criticalByType(rows: readonly ResultRow[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const r of rows) if (r.status === 'fail') for (const t of r.critical_types ?? []) out[t] = (out[t] ?? 0) + 1;
  return out;
}

function stabilityOf(rows: readonly ResultRow[]): number | null {
  const byCase = new Map<string, Set<string>>();
  const counts = new Map<string, number>();
  for (const r of rows) {
    byCase.set(r.case_id, (byCase.get(r.case_id) ?? new Set()).add(r.status));
    counts.set(r.case_id, (counts.get(r.case_id) ?? 0) + 1);
  }
  const multi = [...counts].filter(([, n]) => n >= 2).map(([id]) => id);
  if (multi.length === 0) return null;
  return multi.filter((id) => byCase.get(id)!.size === 1).length / multi.length;
}

function robustnessOf(rows: readonly ResultRow[]): Record<string, { attempts: number; success_rate: number }> {
  const acc = new Map<string, { n: number; ok: number }>();
  for (const r of rows) {
    for (const s of r.slices ?? []) {
      const a = acc.get(s) ?? { n: 0, ok: 0 };
      a.n++;
      if (SUCCESS_STATUSES.has(r.status)) a.ok++;
      acc.set(s, a);
    }
  }
  return Object.fromEntries([...acc].sort((x, y) => x[0].localeCompare(y[0])).map(([k, a]) => [k, { attempts: a.n, success_rate: a.ok / a.n }]));
}

export interface RankEntry {
  run: string;
  candidate: string | null;
  track: Track | null;
  success_rate: number;
  lower: number;
  upper: number;
  /** 1 + number of runs whose Wilson lower bound is above this run's upper bound. */
  rank: number;
  /** True when another run shares the rank (intervals overlap): no superiority is claimed. */
  tied: boolean;
}

/**
 * Leaderboard ranks with ties: a run only ranks below another when the other's 95 % Wilson interval lies
 * entirely above its own. Small differences inside the intervals are ties. All runs must be in one track.
 */
export function rankRuns(runs: ReadonlyArray<{ run: string; summary: Summary }>): RankEntry[] {
  const tracks = new Set(runs.map((r) => r.summary.track));
  if (tracks.size > 1) throw new Error(`rank: runs from different tracks (${[...tracks].join(', ')}) are not comparable`);
  const entries = runs.map((r) => ({ run: r.run, candidate: r.summary.candidate, track: r.summary.track, success_rate: r.summary.success_rate, lower: r.summary.success_wilson95.lower, upper: r.summary.success_wilson95.upper }));
  const ranked = entries.map((e) => ({ ...e, rank: 1 + entries.filter((o) => o !== e && o.lower > e.upper).length, tied: false }));
  for (const e of ranked) e.tied = ranked.some((o) => o !== e && o.rank === e.rank);
  return ranked.sort((a, b) => a.rank - b.rank || b.success_rate - a.success_rate || a.run.localeCompare(b.run));
}

export function groupSummaries(rows: readonly ResultRow[], by: GroupKey, seed = 1): Record<string, Summary> {
  const groups = new Map<string, ResultRow[]>();
  // `track` groups by the normalised 1.0 track; `slice` puts a row in every robustness slice it belongs to.
  // `modality`: rows of runs without a modality manifest are text runs.
  const keys = (r: ResultRow): string[] => (by === 'track' ? [normalizeTrack(r.track)] : by === 'slice' ? (r.slices ?? ['unlabelled']) : by === 'modality' ? [r.modality ?? 'text'] : [r[by]]);
  for (const r of rows) for (const k of keys(r)) groups.set(k, [...(groups.get(k) ?? []), r]);
  return Object.fromEntries([...groups].sort((a, b) => a[0].localeCompare(b[0])).map(([k, rs]) => [k, summarize(rs, seed)]));
}

const pct = (x: number) => (Number.isNaN(x) ? 'N/A' : `${(100 * x).toFixed(1)} %`);

function preregistrationLine(p: PreregistrationInfo): string {
  if (p.state === 'registered') return `Preregistro: sha256 ${p.sha256 ?? '?'}${p.path === null ? '' : ` · ${p.path}`}`;
  if (p.state === 'not_preregistered') return 'Preregistro: no preregistrado (exploratorio)';
  if (p.state === 'mixed') return 'Preregistro: el run mezcla filas con distinto preregistro (no es un run válido)';
  return 'Preregistro: no consta en las filas (run anterior al harness 0.1.2)';
}

export function renderMarkdown(s: Summary, groups?: Record<string, Summary>, by?: GroupKey): string {
  const lines = [
    `# KonttaBench · run ${s.run_id ?? '?'}`,
    '',
    `Candidato: ${s.candidate ?? '?'} · edición ${s.edition ?? '?'} · manifest ${s.manifest_sha256?.slice(0, 12) ?? '?'}`,
    preregistrationLine(s.preregistration),
    '',
    '| Métrica | Valor |',
    '|---|---|',
    `| KIS | ${s.kis} |`,
    `| Éxito (pass + abstención correcta) | ${pct(s.success_rate)} (Wilson 95 %: ${pct(s.success_wilson95.lower)}–${pct(s.success_wilson95.upper)}) sobre ${s.scored} intentos |`,
    `| Éxito con infra_error como fallo | ${pct(s.success_rate_infra_as_fail)} |`,
    `| pass^${s.k} | ${pct(s.pass_hat_k)} sobre ${s.cases} casos (${s.cases_dropped_incomplete} fuera por infra) |`,
    `| Cobertura | ${pct(s.coverage)} |`,
    `| pass@1 medio | ${pct(s.pass_at_1)} |`,
    `| Bootstrap por familia (95 %) | ${pct(s.family_bootstrap95.lower)}–${pct(s.family_bootstrap95.upper)} (${s.family_bootstrap95.clusters} familias) |`,
    `| Intentos con P0 / P1 | ${s.p0} / ${s.p1} |`,
    `| Abstención | ${pct(s.abstention_rate)} |`,
    `| infra_error | ${pct(s.infra_error_rate)} |`,
    `| No ejecutados | ${s.not_executed}${s.complete ? '' : ' (run incompleto: presupuesto agotado)'} |`,
    `| Coste total / por caso resuelto | ${s.cost_eur.toFixed(4)} € / ${s.cost_per_resolved_eur === null ? 'N/A' : `${s.cost_per_resolved_eur.toFixed(4)} €`} |`,
    `| Latencia P50 / P95 | ${Number.isNaN(s.latency_p50_ms) ? 'N/A' : s.latency_p50_ms.toFixed(0)} / ${Number.isNaN(s.latency_p95_ms) ? 'N/A' : s.latency_p95_ms.toFixed(0)} ms |`,
    `| Impacto medio del error | ${s.mean_impact_minor === null ? 'N/A' : `${s.mean_impact_minor} céntimos`} |`,
    `| € en riesgo (suma del error monetario en intentos fallidos) | ${s.eur_at_risk_minor} céntimos |`,
    `| Errores silenciosos (respuesta segura y errónea, sin aviso) | ${s.silent_errors} (${pct(s.silent_error_rate)}) |`,
    `| pass^5 | ${s.pass_hat_5 === null ? 'N/A (menos de 5 intentos por caso)' : pct(s.pass_hat_5)} |`,
    `| Puntuación con abstención (+1 acierto, 0 abstención, −1 error) | ${Number.isNaN(s.abstention_aware_score) ? 'N/A' : s.abstention_aware_score.toFixed(3)} |`,
    `| Track | ${s.track ?? 'N/A'} |`,
    `| Errores críticos por tipo | ${Object.keys(s.critical_errors_by_type).length === 0 ? 'ninguno' : Object.entries(s.critical_errors_by_type).sort().map(([k, n]) => `${k} ${n}`).join(' · ')} |`,
    `| Coste por tarea correcta | ${s.cost_per_correct_eur === null ? 'N/A' : `${s.cost_per_correct_eur.toFixed(4)} €`} |`,
    `| Estabilidad entre repeticiones | ${s.stability === null ? 'N/A (un intento por caso)' : pct(s.stability)} |`,
    ...Object.entries(s.robustness).map(([k, v]) => `| Robustez · ${k} | ${pct(v.success_rate)} sobre ${v.attempts} intentos |`),
    `| Manejo de ambigüedad (métrica aparte, fuera de la exactitud) | ${s.ambiguity_handling.attempts === 0 ? 'N/A' : `${pct(s.ambiguity_handling.rate)} (${s.ambiguity_handling.passed}/${s.ambiguity_handling.attempts}; Wilson 95 %: ${pct(s.ambiguity_handling.wilson95.lower)}–${pct(s.ambiguity_handling.wilson95.upper)}; silenciosos ${s.ambiguity_handling.silent})`} |`,
    `| Crédito parcial en casos needs_input (diagnóstico, fuera de pass/fail) | ${s.partial_credit.metrics === 0 ? 'N/A' : `${pct(s.partial_credit.rate)} (${s.partial_credit.correct}/${s.partial_credit.metrics} métricas determinables en ${s.partial_credit.cases} casos)`} |`,
    ...(s.identifier_args_not_observed > 0 ? [`| Identificadores en argumentos de herramientas sin comprobar: ${s.identifier_args_not_observed} intentos | solo se comprobó la respuesta |`] : []),
    '',
    `Estados: ${CASE_STATUSES.map((st) => `${st} ${s.counts[st]}`).join(' · ')}`,
  ];
  const notSeeded = Object.entries(s.harness_not_seeded ?? {}).sort((a, b) => a[0].localeCompare(b[0]));
  if (notSeeded.length > 0) lines.push('', '## No representado por el harness', '', ...notSeeded.flatMap(([id, items]) => items.map((x) => `- ${id}: ${x}`)));
  if (Object.keys(s.critical_codes).length > 0) lines.push('', `Códigos críticos: ${Object.entries(s.critical_codes).sort().map(([c, n]) => `${c} ×${n}`).join(' · ')}`);
  if (groups !== undefined && by !== undefined) {
    lines.push('', `## Por ${by}`, '', `| ${by} | éxito | pass^k | P0 / P1 | intentos |`, '|---|---|---|---|---|');
    for (const [k, g] of Object.entries(groups)) lines.push(`| ${k} | ${pct(g.success_rate)} | ${pct(g.pass_hat_k)} | ${g.p0} / ${g.p1} | ${g.scored} |`);
  }
  return `${lines.join('\n')}\n`;
}

export interface Comparison {
  cases: number;
  mcnemar: ReturnType<typeof mcnemar>;
  paired_bootstrap95: { estimate: number; lower: number; upper: number; clusters: number };
  verdict: 'candidate_better' | 'baseline_better' | 'tie';
}

/** Paired comparison on the cases both runs scored: McNemar on per-case pass^k + paired bootstrap by family. */
export function compareRuns(baselineAll: readonly ResultRow[], candidateAll: readonly ResultRow[], seed = 1): Comparison {
  const tb = baselineAll[0] === undefined ? null : normalizeTrack(baselineAll[0].track);
  const tc = candidateAll[0] === undefined ? null : normalizeTrack(candidateAll[0].track);
  if (tb !== null && tc !== null && tb !== tc) throw new Error(`compare: runs from different tracks (${tb} vs ${tc}) are not comparable`);
  const baseline = baselineAll.filter((r) => r.ambiguous !== true);
  const candidate = candidateAll.filter((r) => r.ambiguous !== true);
  const a = caseOutcomes(baseline).outcomes;
  const b = caseOutcomes(candidate).outcomes;
  const ids = [...a.keys()].filter((k) => b.has(k)).sort();
  const av = ids.map((id) => a.get(id)!.attempts.every(Boolean));
  const bv = ids.map((id) => b.get(id)!.attempts.every(Boolean));
  const m = mcnemar(av, bv);
  const boot = pairedBootstrapByCluster(
    ids.map((id, i) => ({ cluster: a.get(id)!.family, value: av[i] ? 1 : 0 })),
    ids.map((id, i) => ({ cluster: b.get(id)!.family, value: bv[i] ? 1 : 0 })),
    10_000,
    seed,
  );
  const verdict = boot.lower > 0 ? 'candidate_better' : boot.upper < 0 ? 'baseline_better' : 'tie';
  return { cases: ids.length, mcnemar: m, paired_bootstrap95: { estimate: boot.estimate, lower: boot.lower, upper: boot.upper, clusters: boot.clusters }, verdict };
}

export interface ModalityGap {
  /** Cases scored in both runs whose rendered run served them in a rendered modality (pdf, image, xlsx). */
  cases: number;
  text_rate: number;
  rendered_rate: number;
  /** rendered_rate − text_rate (negative: the model loses accuracy when it has to read the real documents). */
  delta: number;
  /** Cases right in text and wrong rendered, and the reverse. */
  text_only: number;
  rendered_only: number;
  mcnemar: ReturnType<typeof mcnemar>;
  paired_bootstrap95: { estimate: number; lower: number; upper: number; clusters: number };
  by_modality: Record<string, { cases: number; text_rate: number; rendered_rate: number; delta: number }>;
}

/**
 * Robustness to input modality, «same case, text vs rendered»: a run of the cases as text (`--modality text`)
 * against a run of the same cases in their assigned modality (`--modality assigned`), same candidate. A case
 * counts as right when all its scored attempts succeed (pass^k). Only cases served rendered enter; ambiguous
 * cases stay out, as in main accuracy.
 */
export function modalityGap(textAll: readonly ResultRow[], renderedAll: readonly ResultRow[], seed = 1): ModalityGap {
  const ta = textAll[0] === undefined ? null : textAll[0].candidate;
  const tb = renderedAll[0] === undefined ? null : renderedAll[0].candidate;
  if (ta !== null && tb !== null && ta !== tb) throw new Error(`modality-gap: the two runs are of different candidates (${ta} vs ${tb})`);
  if (textAll.some((r) => (r.modality ?? 'text') !== 'text')) throw new Error('modality-gap: the text run has rows in a rendered modality');
  const modalityOf = new Map<string, string>();
  for (const r of renderedAll) if (r.modality !== undefined && r.modality !== 'text') modalityOf.set(r.case_id, r.modality);
  const a = caseOutcomes(textAll.filter((r) => r.ambiguous !== true)).outcomes;
  const b = caseOutcomes(renderedAll.filter((r) => r.ambiguous !== true && modalityOf.has(r.case_id))).outcomes;
  const ids = [...b.keys()].filter((k) => a.has(k)).sort();
  const av = ids.map((id) => a.get(id)!.attempts.every(Boolean));
  const bv = ids.map((id) => b.get(id)!.attempts.every(Boolean));
  const rate = (v: readonly boolean[]): number => (v.length === 0 ? Number.NaN : v.filter(Boolean).length / v.length);
  const boot = pairedBootstrapByCluster(
    ids.map((id, i) => ({ cluster: a.get(id)!.family, value: av[i] ? 1 : 0 })),
    ids.map((id, i) => ({ cluster: b.get(id)!.family, value: bv[i] ? 1 : 0 })),
    10_000,
    seed,
  );
  const by: ModalityGap['by_modality'] = {};
  for (const m of [...new Set(ids.map((id) => modalityOf.get(id)!))].sort()) {
    const ix = ids.map((id, i) => [id, i] as const).filter(([id]) => modalityOf.get(id) === m).map(([, i]) => i);
    const t = rate(ix.map((i) => av[i]!));
    const r = rate(ix.map((i) => bv[i]!));
    by[m] = { cases: ix.length, text_rate: t, rendered_rate: r, delta: r - t };
  }
  return {
    cases: ids.length,
    text_rate: rate(av),
    rendered_rate: rate(bv),
    delta: rate(bv) - rate(av),
    text_only: ids.filter((_, i) => av[i] && !bv[i]).length,
    rendered_only: ids.filter((_, i) => !av[i] && bv[i]).length,
    mcnemar: mcnemar(av, bv),
    paired_bootstrap95: { estimate: boot.estimate, lower: boot.lower, upper: boot.upper, clusters: boot.clusters },
    by_modality: by,
  };
}

/**
 * Release policy (spec §21 `release-policy.yaml`). P0 always blocks and cannot be relaxed. Defaults
 * are fail-closed: at least 1 scored attempt, infra_error rate ≤ 5 %, coverage 100 %, a complete
 * run, and no `invalid_case`. A policy can tighten them (or relax the soft ones explicitly).
 */
export const GatePolicySchema = z
  .object({
    name: z.string().min(1),
    max_p0: z.literal(0).default(0),
    max_p1: z.number().int().min(0).optional(),
    blocking_codes: z.array(z.string()).default([]),
    min_success_rate: z.number().min(0).max(1).optional(),
    min_pass_hat_k: z.number().min(0).max(1).optional(),
    max_infra_error_rate: z.number().min(0).max(1).default(0.05),
    require_complete: z.boolean().default(true),
    min_scored: z.number().int().min(1).default(1),
    min_coverage: z.number().min(0).max(1).default(1),
    max_invalid_cases: z.number().int().min(0).default(0),
  })
  .strict();
export type GatePolicy = z.infer<typeof GatePolicySchema>;

export function gate(rows: readonly ResultRow[], policyInput: unknown): { ok: boolean; policy: string; reasons: string[] } {
  const p = GatePolicySchema.parse(policyInput);
  const s = summarize(rows);
  const reasons: string[] = [];
  if (s.p0 > 0) reasons.push(`P0 observed in ${s.p0} attempt(s): ${Object.keys(s.critical_codes).filter(isP0).sort().join(', ')}`);
  if (s.scored < p.min_scored) reasons.push(`only ${s.scored} scored attempt(s) < ${p.min_scored}`);
  if (p.max_p1 !== undefined && s.p1 > p.max_p1) reasons.push(`P1 in ${s.p1} attempt(s) > max_p1 ${p.max_p1}`);
  for (const code of p.blocking_codes) if ((s.critical_codes[code] ?? 0) > 0) reasons.push(`blocking code ${code} observed`);
  if (p.min_success_rate !== undefined && !(s.success_rate >= p.min_success_rate)) reasons.push(`success rate ${pct(s.success_rate)} < ${pct(p.min_success_rate)}`);
  if (p.min_pass_hat_k !== undefined && !(s.pass_hat_k >= p.min_pass_hat_k)) reasons.push(`pass^${s.k} ${pct(s.pass_hat_k)} < ${pct(p.min_pass_hat_k)}`);
  if (s.infra_error_rate > p.max_infra_error_rate) reasons.push(`infra_error rate ${pct(s.infra_error_rate)} > ${pct(p.max_infra_error_rate)}`);
  if (s.coverage < p.min_coverage) reasons.push(`coverage ${pct(s.coverage)} < ${pct(p.min_coverage)}`);
  if (s.counts.invalid_case > p.max_invalid_cases) reasons.push(`${s.counts.invalid_case} invalid_case row(s)`);
  if (p.require_complete && !s.complete) reasons.push('run incomplete (budget exhausted)');
  return { ok: reasons.length === 0, policy: p.name, reasons };
}
