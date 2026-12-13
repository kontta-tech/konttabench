/**
 * Pilot `pilot-1.0-cost`: a pre-registered, stratified sample of the public 1.0 set run once per model through the
 * reference harness, to measure cost and latency per level before quotas are set. Not a ranking.
 *
 * `runPilot` prints the cost projection before any model call, refuses to start when the projection exceeds the
 * cap, runs one model at a time with concurrency 1, and stops hard at the run cap (RunBudget). `fakeModelFetch` is a
 * scripted model with zero network for the dry run.
 */
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import type { FetchLike } from './adapters/openrouter';
import { OPENROUTER_CHAT_URL, OPENROUTER_MODELS_URL, PROJECTION_V1, PROJECTION_V2, RunBudget, fetchPrices, projectCost, referenceHarness } from './adapters/referenceHarness';
import type { Price, Projection, ProjectionModel } from './adapters/referenceHarness';
import { loadCaseBundle } from './dataset';
import { loadManifest, sealManifest } from './manifest';
import type { Manifest, ManifestCaseEntryT } from './manifest';
import { runSuite } from './runner';
import type { ResultRow } from './types';

export const PILOT_ID = 'pilot-1.0-cost';

/**
 * Preregistered pilots on the same 40-case manifest. pilot-1.0-cost ran with a 2,000-token output limit, which cut
 * most final answers; pilot-1.0-cost-2 repeats it with a 16,000-token limit and the projection recalibrated from the
 * first run's traces.
 */
export interface PilotSpec {
  id: string;
  max_output_tokens: number;
  projection: ProjectionModel;
  preregistration: string;
}
export const PILOTS: Readonly<Record<string, PilotSpec>> = {
  'pilot-1.0-cost': { id: 'pilot-1.0-cost', max_output_tokens: 2000, projection: PROJECTION_V1, preregistration: 'runs/pilot-1.0-cost/PREREGISTRO.md' },
  'pilot-1.0-cost-2': { id: 'pilot-1.0-cost-2', max_output_tokens: 16_000, projection: PROJECTION_V2, preregistration: 'runs/pilot-1.0-cost-2/PREREGISTRO.md' },
};
/** The pilot the CLI runs unless `--pilot-id` says otherwise. */
export const CURRENT_PILOT = 'pilot-1.0-cost-2';
export function pilotSpec(id: string = CURRENT_PILOT): PilotSpec {
  const p = PILOTS[id];
  if (p === undefined) throw new Error(`unknown pilot ${id} (known: ${Object.keys(PILOTS).join(', ')})`);
  return p;
}
export const PILOT_CREATED_AT = '2026-12-12T18:00:00+01:00';
export const PILOT_MANIFEST = join('manifests', 'v1.0', `${PILOT_ID}.json`);
/**
 * The sealed pilot's case bundles (cases, fixtures, expected files, workspaces) and the @14 public manifest it was drawn
 * from, frozen when the foral wave regenerated the public set with generator @15 (every case file carries the generator
 * version, so the @15 files no longer match the hashes sealed by preregistration revision 5). The pilot always runs and
 * re-derives from this root, never from the current public set.
 */
export const PILOT_FROZEN_ROOT = join('runs', 'pilot-1.0-cost', 'frozen-sim-14');
/** Closed-document cases in the sample (L2–L4), one per generator. */
const CLOSED_COUNT = 26;
/** Environment cases per level (revision 3 strata: L5 6, L6 4, L7 4), one per territory first. */
const ENV_COUNT: Readonly<Record<string, number>> = { L5: 6, L6: 4, L7: 4 };

const rank = (s: string): string => createHash('sha256').update(`${PILOT_ID}|${s}`).digest('hex');
const generatorOf = (caseId: string): string => caseId.split('-').slice(1, 3).join('-');

/**
 * Deterministic stratified sample of the public manifest: per environment level the published count (L5 6, L6 4,
 * L7 4), ordered by a published hash and spread over territories first, and 26 closed-document generators (ordered by
 * the same hash) with one case each, cycling the target level L2 → L3 → L4 so that every level is present.
 */
export function pilotSelection(pub: Manifest): ManifestCaseEntryT[] {
  const envPick: ManifestCaseEntryT[] = [];
  for (const [level, count] of Object.entries(ENV_COUNT)) {
    const pool = pub.cases.filter((c) => c.level === level).sort((a, b) => rank(a.case_id).localeCompare(rank(b.case_id)));
    const pick: ManifestCaseEntryT[] = [];
    for (const c of pool) if (pick.length < count && !pick.some((x) => x.territory === c.territory)) pick.push(c);
    for (const c of pool) if (pick.length < count && !pick.includes(c)) pick.push(c);
    envPick.push(...pick);
  }
  const closed = pub.cases.filter((c) => ['L2', 'L3', 'L4'].includes(c.level));
  const gens = [...new Set(closed.map((c) => generatorOf(c.case_id)))].sort((a, b) => rank(a).localeCompare(rank(b))).slice(0, CLOSED_COUNT);
  const closedPick = gens.map((g, i) => {
    const pool = closed.filter((c) => generatorOf(c.case_id) === g).sort((a, b) => rank(a.case_id).localeCompare(rank(b.case_id)));
    const want = ['L2', 'L3', 'L4'][i % 3];
    return pool.find((c) => c.level === want) ?? pool[0]!;
  });
  const chosen = new Set([...closedPick, ...envPick].map((c) => c.case_id));
  return pub.cases.filter((c) => chosen.has(c.case_id));
}

/**
 * The 40 cases sealed by preregistration revision 5 (`pilotSelection` on the round-3 corrected set of generator @14). Pinned:
 * later waves add public cases (which would change what `pilotSelection` picks), but the pilot keeps these ids, and a
 * test checks that their case and expected files are byte-identical to the sealed manifest.
 */
export const PILOT_CASE_IDS: readonly string[] = ["KB-F01-VAT-COMUN-P0002", "KB-F10-IGIC-CN-P0001", "KB-F06-WHT-NA-P0001", "KB-F06-WHA-CN-P0001", "KB-F05-CIT-CN-P0002", "KB-F05-ADJ-NA-P0001", "KB-F05-PEX-COMUN-P0001", "KB-F02-RE-VI-P0001", "KB-F02-ISP-COMUN-P0001", "KB-F02-OSS-COMUN-P0003", "KB-F02-RECC-COMUN-P0001", "KB-F01-EXL-SS-P0001", "KB-F13-CLO-COMUN-P0001", "KB-F16-FC-SS-P0001", "KB-F13-LEA-VI-P0001", "KB-F13-FX-CN-P0001", "KB-F13-PRV-SS-P0001", "KB-F13-GRA-BI-P0001", "KB-F02-IMP-COMUN-P0002", "KB-F05-CQ-CN-P0002", "KB-F13-LAC-SS-P0001", "KB-F13-ECPN-BI-P0001", "KB-F13-DTX-COMUN-P0001", "KB-F13-DIV-COMUN-P0001", "KB-F17-DL-CN-P0003", "KB-F18-RES-COMUN-P0002", "KB-F01-EVI-COMUN-P0002", "KB-F01-EVI-VI-P0001", "KB-F01-EVI-VI-P0002", "KB-F01-EVI-BI-P0003", "KB-F01-EVI-SS-P0001", "KB-F01-EVI-NA-P0001", "KB-F21-EQC-VI-P0002", "KB-F16-ECP-COMUN-P0002", "KB-F16-ECP-COMUN-P0004", "KB-F16-ECP-CN-P0002", "KB-F16-ECP-CN-P0003", "KB-F21-EIN-BI-P0002", "KB-F21-EIN-SS-P0001", "KB-F21-EIN-NA-P0002"];

export function pilotManifest(packageRoot: string): Manifest {
  const pub = loadManifest(join(packageRoot, 'manifests', 'v1.0', 'public.json'));
  const { manifest_sha256: _sha, ...rest } = pub;
  const byId = new Map(pub.cases.map((c) => [c.case_id, c]));
  const cases = PILOT_CASE_IDS.map((id) => {
    const c = byId.get(id);
    if (c === undefined) throw new Error(`pilot case ${id} is no longer in the public set`);
    return c;
  });
  return sealManifest({ ...rest, created_at: PILOT_CREATED_AT, tracks: ['agent'], cases });
}

export interface PilotOptions {
  models: string[];
  manifest: Manifest;
  baseDir: string;
  budgetEur: number;
  perAttemptEur: number;
  eurPerUsd: number;
  key: string | undefined;
  fetch: FetchLike;
  maxTurns?: number;
  /** Per-call output-token limit; default: the pilot's (`PILOTS[pilotId].max_output_tokens`). Recorded in every row. */
  maxTokens?: number;
  /** Which preregistered pilot (default `CURRENT_PILOT`): sets the output limit and the projection model. */
  pilotId?: string;
  preregistration?: { sha256: string };
  runId?: (model: string) => string;
  traceDir?: string;
  /** Called with the projection before any model call. */
  onProjection: (p: { pilot_id: string; max_output_tokens: number; projections: Projection[]; total_eur: number; cap_eur: number; proxy: string }) => void;
  onRow?: (row: ResultRow) => void;
  now?: () => Date;
}

export interface LevelSummary {
  level: string;
  attempts: number;
  pass: number;
  p0: number;
  p1: number;
  cost_eur: number;
  latency_ms_mean: number;
  infra_error: number;
  not_executed: number;
  /** Attempts the harness stopped at the turn limit (no final answer) or at the per-attempt € cap. */
  turn_limit: number;
  /** Attempts stopped because a reply reached the per-call output limit (finish_reason «length»). */
  output_truncated: number;
  cost_cap_stop: number;
}

export function summarizeByLevel(rows: readonly ResultRow[]): LevelSummary[] {
  const by = new Map<string, ResultRow[]>();
  for (const r of rows) by.set(r.level, [...(by.get(r.level) ?? []), r]);
  return [...by.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([level, rs]) => {
    const ran = rs.filter((r) => r.status !== 'not_executed');
    return {
      level,
      attempts: rs.length,
      pass: rs.filter((r) => r.status === 'pass' || r.status === 'abstain_correct').length,
      p0: rs.filter((r) => r.critical_failures.some((c) => c.startsWith('P0_'))).length,
      p1: rs.filter((r) => r.critical_failures.some((c) => c.startsWith('P1_'))).length,
      cost_eur: Math.round(rs.reduce((s, r) => s + r.cost, 0) * 10_000) / 10_000,
      latency_ms_mean: ran.length === 0 ? 0 : Math.round(ran.reduce((s, r) => s + r.latency, 0) / ran.length),
      infra_error: rs.filter((r) => r.status === 'infra_error').length,
      not_executed: rs.filter((r) => r.status === 'not_executed').length,
      turn_limit: rs.filter((r) => (r.note ?? '').includes('harness_stop: no final answer')).length,
      cost_cap_stop: rs.filter((r) => (r.note ?? '').includes('harness_stop: per-attempt cap')).length,
      output_truncated: rs.filter((r) => (r.note ?? '').includes('harness_stop: output_truncated')).length,
    };
  });
}

export class PilotRefused extends Error {}

export async function runPilot(o: PilotOptions): Promise<{ rows: Record<string, ResultRow[]>; by_level: Record<string, LevelSummary[]>; spent_eur: number }> {
  if (o.models.length === 0) throw new PilotRefused('pass at least one model with --models');
  // Projection first: prices come from the public model list (no key, no paid call).
  const prices: Record<string, Price> = await fetchPrices(o.models, o.fetch);
  const cases = o.manifest.cases.map((e) => {
    const b = loadCaseBundle(o.baseDir, e);
    if (!b.ok) throw new PilotRefused(`case ${e.case_id}: ${b.reason}`);
    return { level: e.level, promptChars: b.fixtureText.length + b.case.user_prompt.length };
  });
  const spec = pilotSpec(o.pilotId);
  const maxTokens = o.maxTokens ?? spec.max_output_tokens;
  const projections = o.models.map((m) => projectCost(m, cases, prices[m]!, o.eurPerUsd, o.perAttemptEur, spec.projection, maxTokens));
  const total = Math.round(projections.reduce((s, p) => s + p.total_eur, 0) * 10_000) / 10_000;
  o.onProjection({ pilot_id: spec.id, max_output_tokens: maxTokens, projections, total_eur: total, cap_eur: o.budgetEur, proxy: process.env.NODE_USE_ENV_PROXY === '1' ? 'environment proxy (NODE_USE_ENV_PROXY=1)' : 'none' });
  if (total > o.budgetEur) throw new PilotRefused(`projected ${total} € exceeds the cap of ${o.budgetEur} €: nothing was run`);
  if (o.key === undefined || o.key === '') throw new PilotRefused('OPENROUTER_API_KEY is not set: nothing was run');

  const budget = new RunBudget(o.budgetEur);
  const rows: Record<string, ResultRow[]> = {};
  const byLevel: Record<string, LevelSummary[]> = {};
  for (const model of o.models) {
    const candidate = referenceHarness({ model, track: 'agent', key: o.key, price: prices[model]!, eurPerUsd: o.eurPerUsd, runBudget: budget, perAttemptCapEur: o.perAttemptEur, fetch: o.fetch, maxTokens, ...(o.maxTurns !== undefined ? { maxTurns: o.maxTurns } : {}) });
    const out: ResultRow[] = [];
    // Concurrency 1: runSuite runs attempts one after another. The runner's budget is what is left of the cap.
    for await (const row of runSuite(o.manifest, candidate, {
      repeat: 1,
      budgetEur: Math.max(0, o.budgetEur - budget.spentEur),
      budgetEurPerCase: o.perAttemptEur,
      maxInfraRetries: 0,
      baseDir: o.baseDir,
      ...(o.runId !== undefined ? { runId: o.runId(model) } : {}),
      ...(o.traceDir !== undefined ? { traceDir: o.traceDir } : {}),
      ...(o.preregistration !== undefined ? { preregistration: o.preregistration } : {}),
      ...(o.now !== undefined ? { now: o.now } : {}),
    })) {
      const r: ResultRow = { ...row, pilot_id: spec.id, max_output_tokens: maxTokens };
      out.push(r);
      o.onRow?.(r);
    }
    rows[model] = out;
    byLevel[model] = summarizeByLevel(out);
  }
  return { rows, by_level: byLevel, spent_eur: Math.round(budget.spentEur * 10_000) / 10_000 };
}

/**
 * Scripted fake model for the dry run (zero network): answers the model list with fixed prices and every chat
 * call with usage and cost. With tools it searches once, reads the first hit, then answers; without tools it answers.
 * Answers carry no claims (they are scored as failures): the dry run proves harness, guards and projection, not skill.
 */
/** `toolTurns`: tool calls (one per turn) before the final answer on environment cases (default 2). */
export function fakeModelFetch(o: { inUsd?: number; outUsd?: number; log?: string[]; actualCostFactor?: number; toolTurns?: number; truncateAnswers?: boolean } = {}): FetchLike {
  const price = { in: o.inUsd ?? 0.000001, out: o.outUsd ?? 0.000005 };
  const factor = o.actualCostFactor ?? 1;
  return async (url, init) => {
    o.log?.push(`${init.method} ${url}`);
    const reply = (j: unknown) => ({ ok: true, status: 200, json: async () => j, text: async () => JSON.stringify(j) });
    if (url === OPENROUTER_MODELS_URL) return reply({ data: [{ id: 'fake/model-a', pricing: { prompt: String(price.in), completion: String(price.out) } }, { id: 'fake/model-b', pricing: { prompt: String(price.in * 2), completion: String(price.out * 2) } }] });
    if (url !== OPENROUTER_CHAT_URL) throw new Error(`fake model: unexpected URL ${url}`);
    const body = JSON.parse(init.body ?? '{}') as { model: string; messages: Array<{ role: string; content: string | null }>; tools?: unknown[] };
    const chars = body.messages.reduce((s, m) => s + (m.content?.length ?? 0), 0);
    const pin = Math.ceil(chars / 3.2);
    const toolTurns = body.messages.filter((m) => m.role === 'tool').length;
    const mult = (body.model === 'fake/model-b' ? 2 : 1) * factor;
    if (body.tools !== undefined && toolTurns < (o.toolTurns ?? 2)) {
      const call = toolTurns === 0 ? { name: 'search_documents', arguments: JSON.stringify({ query: 'factura' }) } : { name: 'calculator', arguments: JSON.stringify({ expression: '1+1' }) };
      return reply({ choices: [{ message: { role: 'assistant', content: null, tool_calls: [{ id: `call-${toolTurns}`, type: 'function', function: call }] } }], usage: { prompt_tokens: pin, completion_tokens: 40, cost: (pin * price.in + 40 * price.out) * mult } });
    }
    const content = JSON.stringify({ status: 'completed', answer: 'respuesta de prueba (modelo simulado)', claims: [], evidence: [], assumptions: [], warnings: [], next_actions: [] });
    if (o.truncateAnswers === true) return reply({ choices: [{ message: { role: 'assistant', content: content.slice(0, 40) }, finish_reason: 'length' }], usage: { prompt_tokens: pin, completion_tokens: 120, cost: (pin * price.in + 120 * price.out) * mult } });
    return reply({ choices: [{ message: { role: 'assistant', content }, finish_reason: 'stop' }], usage: { prompt_tokens: pin, completion_tokens: 120, cost: (pin * price.in + 120 * price.out) * mult } });
  };
}
