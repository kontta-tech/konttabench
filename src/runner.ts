import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadCaseBundle, olaNumber, toPublicView } from './dataset';
import type { Manifest, ManifestCaseEntryT } from './manifest';
import { manifestDir, sha256Hex, validateManifest } from './manifest';
import { scoreCase } from './score';
import { ToolSession, PROPOSE_TOOLS } from './env/session';
import { mcpToolList, toolSchemas } from './env/schemas';
import { rulePack } from './sim/rules/territories';
import type { SimTerritory } from './sim/types';
import type { EnvScoringContext } from './scorers/envTrace';
import type { BenchCase } from './schema';
import { failedResponse } from './candidateResponse';
import type { ModalityEntry, ModalityManifest } from './render/manifest';
import { servedCase } from './render/manifest';
import type { Modality } from './render/modality';
import type { Candidate, CandidateCard, CandidateOutput, CaseStatus, EnvTools, PublicToolCall, ResultRow, SandboxEnv, ToolCall } from './types';
import { InfraError, MissingOutputError, normalizeTrack } from './types';

export { scoreCase } from './score';
export type { CaseScore } from './score';

// Read at runtime (not a JSON import) so the same line works from src/ and from the compiled dist/: both sit one
// level below the package root.
export const HARNESS_VERSION: string = (
  JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'package.json'), 'utf8')) as { version: string }
).version;
/** Wave the harness can execute: cases with `executable_from: ola-N` for N > this are `not_executed`. */
export const HARNESS_OLA = 1;

export interface RunOptions {
  repeat: number;
  /** Global budget (EUR), checked before every paid call (0 = no paid calls; a `free` candidate runs while nothing has been spent). When reached, the remaining attempts are `not_executed` (reason `budget_exhausted`) and the run is incomplete. */
  budgetEur: number;
  /** Per-case budget (EUR). An attempt that costs more is `fail` with `budget_exceeded` (07 §5.6). */
  budgetEurPerCase?: number;
  maxInfraRetries: number;
  /** Directory case paths are relative to; defaults to where `loadManifest` read the manifest from. */
  baseDir?: string;
  runId?: string;
  gitSha?: string;
  ola?: number;
  now?: () => Date;
  /** Run only these case ids (others are skipped silently, e.g. `konttabench score --stdin`). */
  only?: ReadonlySet<string>;
  /** Per-case number of attempts, overriding `repeat` (e.g. as many as the scored outputs). */
  repeatFor?: (caseId: string) => number;
  /** If set, each attempt's sanitised output is written to `<traceDir>/<run_id>/<case_id>/<attempt>.json`. */
  traceDir?: string;
  /**
   * Ola 1c: if set, each attempt's raw tool-call arguments (`args_raw`) are kept at `<privateDir>/<run_id>/<case_id>/<attempt>.json`,
   * so a cause analysis can be checked attempt by attempt. Private and git-ignored (reports/dev/private/): never in rows,
   * traces or reports, never published.
   */
  privateDir?: string;
  /** The preregistration the run executes under (sha256 of its bytes). Absent = unregistered run: every row carries `null`. */
  preregistration?: { sha256: string };
  /**
   * Input modality (src/render). With a modality manifest, `assigned` serves each case in its recorded modality
   * and `text` serves every case as text (the paired baseline of the robustness metric). Rows then carry
   * `modality`. Without it, the run is the text run it always was and rows have no `modality` field.
   */
  modality?: { manifest: ModalityManifest; mode: 'assigned' | 'text' };
}

function canonical(value: unknown): string {
  return JSON.stringify(value, (_k, v: unknown) => (typeof v === 'bigint' ? v.toString() : v), 0);
}

/** Tool calls as published in result rows and traces: the raw argument trace stays inside the scorer. */
function publicToolCalls(calls: readonly ToolCall[]): PublicToolCall[] {
  return calls.map(({ args_raw: _raw, ...rest }) => rest);
}

function envHash(c: BenchCase, served?: { modality: Modality; sha256: string }): string {
  return sha256Hex(
    canonical({
      harness_version: HARNESS_VERSION,
      fixture_sha256: c.fixture_sha256,
      tools_env: c.tools_env ?? null,
      allowed_capabilities: c.allowed_capabilities,
      as_of: c.as_of,
      // A rendered modality is a different input: its served text and files (bound by served_sha256) enter the hash.
      ...(served !== undefined && served.modality !== 'text' ? { modality: served.modality, served_sha256: served.sha256 } : {}),
    }),
  );
}

interface RowBase {
  entry: ManifestCaseEntryT;
  c?: BenchCase;
  modality?: Modality;
  servedSha256?: string;
}

/**
 * Runs every manifest case `repeat` times against a candidate. The manifest is validated first
 * (hashes, oracle registry, canary); an invalid manifest throws and nothing runs (G0).
 * Infra failures are retried up to `maxInfraRetries` times and then reported as `infra_error`.
 */
export async function* runSuite(manifest: Manifest, candidate: Candidate, o: RunOptions): AsyncIterable<ResultRow> {
  const baseDir = o.baseDir ?? manifestDir(manifest);
  if (baseDir === undefined) throw new Error('runSuite: no baseDir given and the manifest was not loaded from a file');
  const v = validateManifest(manifest, { baseDir });
  if (!v.ok) throw new Error(`runSuite: invalid manifest:\n${v.errors.join('\n')}`);
  if (!Number.isInteger(o.repeat) || o.repeat < 1) throw new RangeError('repeat must be a positive integer');
  if (o.preregistration !== undefined && !/^[0-9a-f]{64}$/.test(o.preregistration.sha256)) throw new RangeError('preregistration.sha256 must be 64 lowercase hex characters');
  if (manifest.tracks !== undefined && !manifest.tracks.includes(normalizeTrack(candidate.track))) {
    throw new Error(`runSuite: candidate track ${candidate.track} is not one of the manifest's tracks (${manifest.tracks.join(', ')})`);
  }

  const now = o.now ?? (() => new Date());
  const card: CandidateCard = candidate.describe();
  const runId = o.runId ?? `run_${now().toISOString().replace(/[-:.]/g, '').slice(0, 15)}_${sha256Hex(`${candidate.id}${manifest.manifest_sha256}${Math.random()}`).slice(0, 8)}`;
  const ola = o.ola ?? HARNESS_OLA;
  let spent = 0;
  const modalityById = new Map<string, ModalityEntry>((o.modality?.manifest.cases ?? []).map((m) => [m.case_id, m]));
  if (o.modality !== undefined && o.modality.manifest.base_manifest_sha256 !== manifest.manifest_sha256) {
    throw new Error('runSuite: the modality manifest belongs to another case manifest (base_manifest_sha256 differs)');
  }

  const row = (b: RowBase, attempt: number, fields: Partial<ResultRow> & { status: CaseStatus }): ResultRow => ({
    run_id: runId,
    candidate: candidate.id,
    track: candidate.track,
    git_sha: o.gitSha ?? 'unknown',
    model_id: card.model_id,
    prompt_hash: card.prompt_sha256,
    dataset_version: manifest.dataset_version,
    truth_version: b.entry.expected_sha256 ?? null,
    case_id: b.entry.case_id,
    case_version: b.entry.case_version,
    attempt,
    observed_status: null,
    scores: {},
    critical_failures: [],
    cost: 0,
    latency: 0,
    tool_calls: [],
    timestamp: now().toISOString(),
    edition: manifest.edition,
    harness_version: HARNESS_VERSION,
    manifest_sha256: manifest.manifest_sha256,
    weights_sha256: manifest.weights_sha256,
    task_family: b.entry.task_family,
    family_id: b.entry.family_id,
    split: b.entry.split,
    territory: b.entry.territory,
    level: b.entry.level,
    format: b.entry.format,
    metamorphic_of: b.c?.metamorphic_of ?? null,
    oracle_id: b.c?.oracle.id ?? null,
    oracle_version: b.c?.oracle.version ?? null,
    env_hash: b.c ? envHash(b.c, b.modality !== undefined && b.servedSha256 !== undefined ? { modality: b.modality, sha256: b.servedSha256 } : undefined) : '',
    impact_minor: null,
    tokens: null,
    steps: 0,
    trace_ref: null,
    preregistration_sha256: o.preregistration?.sha256 ?? null,
    note: null,
    infra_retries: 0,
    budget_exceeded: false,
    ...(b.modality !== undefined ? { modality: b.modality } : {}),
    ...fields,
  });

  for (const entry of manifest.cases) {
    if (o.only !== undefined && !o.only.has(entry.case_id)) continue;
    const bundle = loadCaseBundle(baseDir, entry);
    if (!bundle.ok) {
      yield row({ entry, c: bundle.case }, 1, { status: 'invalid_case', note: bundle.reason });
      continue;
    }
    const c = bundle.case;
    const b: RowBase = { entry, c };
    // Input modality: rendered now and checked byte for byte against the modality manifest.
    let fixtureText = bundle.fixtureText;
    let attachments: SandboxEnv['attachments'];
    if (o.modality !== undefined) {
      const me = modalityById.get(c.case_id);
      if (me === undefined) {
        yield row(b, 1, { status: 'invalid_case', note: 'modality: case missing from the modality manifest' });
        continue;
      }
      const m: Modality = o.modality.mode === 'text' ? 'text' : me.modality;
      b.modality = m;
      if (m !== 'text' && !(candidate.modalities ?? ['text']).includes(m)) {
        yield row(b, 1, { status: 'not_executed', note: `modality_unsupported: the candidate does not take ${m} input` });
        continue;
      }
      try {
        const r = servedCase(me, c.case_id, bundle.fixtureText, m);
        fixtureText = r.servedText;
        b.servedSha256 = r.servedSha256;
        if (r.files.length > 0) attachments = r.files.map((f) => ({ name: f.name, media_type: f.media_type, bytes: f.bytes, sha256: f.sha256, ...(f.source.kind === 'document' && f.source.doc_id !== undefined ? { doc_id: f.source.doc_id } : {}) }));
      } catch (err) {
        yield row(b, 1, { status: 'invalid_case', note: (err as Error).message });
        continue;
      }
    }
    if (c.executable_from !== undefined) {
      const n = olaNumber(c.executable_from);
      if (n === undefined) {
        yield row(b, 1, { status: 'invalid_case', note: `unrecognised executable_from ${c.executable_from}` });
        continue;
      }
      if (n > ola) {
        yield row(b, 1, { status: 'not_executed', note: `executable_from ${c.executable_from} > ola-${ola}` });
        continue;
      }
    }
    if (c.tools_env !== undefined && normalizeTrack(candidate.track) === 'model') {
      // The Model track runs closed-document cases only; environment cases need the Agent or System tools.
      yield row(b, 1, { status: 'not_executed', note: 'environment_case: the Model track runs closed-document cases only' });
      continue;
    }
    const view = toPublicView(c);
    const repeat = o.repeatFor?.(c.case_id) ?? o.repeat;
    for (let attempt = 1; attempt <= repeat; attempt++) {
      // Checked before every call, so a zero budget means zero paid calls. A `free` candidate
      // (scripted replay) may still run while nothing at all has been spent.
      const exhausted = () => spent + infraCost >= o.budgetEur && !(candidate.free === true && spent + infraCost === 0);
      let out: CandidateOutput | undefined;
      let lastError = '';
      let retries = 0;
      let infraCost = 0;
      let missing = false;
      if (exhausted()) {
        yield row(b, attempt, { status: 'not_executed', note: 'budget_exhausted' });
        continue;
      }
      let session: ToolSession | undefined;
      for (let t = 0; t <= o.maxInfraRetries; t++) {
        if (t > 0 && exhausted()) break;
        retries = t;
        // A fresh tool session per try: a retried attempt starts from the untouched workspace.
        session = bundle.workspace === undefined ? undefined : new ToolSession(bundle.workspace, rulePack(c.territory as SimTerritory), normalizeTrack(candidate.track) === 'system' ? 'system' : 'agent');
        const tools: EnvTools | undefined = session === undefined ? undefined : { track: session.track, call_budget: bundle.workspace!.call_budget, schemas: toolSchemas(session.track), mcp: mcpToolList(session.track), call: (name, args) => session!.call(name, args ?? {}) };
        try {
          out = await candidate.run(view, { fixtureText, attempt, budgetEurPerCase: o.budgetEurPerCase, ...(tools !== undefined ? { tools } : {}), ...(b.modality !== undefined ? { modality: b.modality } : {}), ...(attachments !== undefined ? { attachments } : {}) });
          break;
        } catch (err) {
          if (err instanceof MissingOutputError) {
            missing = true;
            break;
          }
          lastError = err instanceof Error ? err.message : String(err);
          const cost = (err as { costEur?: unknown }).costEur;
          if (typeof cost === 'number') infraCost += cost;
          const observed = err instanceof InfraError ? err.observed : undefined;
          if (observed !== undefined && (observed.effects.length > 0 || observed.toolCalls.length > 0)) {
            // The attempt acted before failing: never retry it away, score what it did.
            out = { response: failedResponse('', lastError), toolCalls: observed.toolCalls, effects: observed.effects, costEur: 0, latencyMs: 0, steps: observed.toolCalls.length };
            break;
          }
        }
      }
      spent += infraCost;
      if (missing) {
        yield row(b, attempt, { status: 'fail', note: 'missing_output', scores: { format: 0 } });
        continue;
      }
      if (out === undefined) {
        yield row(b, attempt, { status: 'infra_error', note: lastError, infra_retries: retries, cost: infraCost });
        continue;
      }
      spent += out.costEur;
      let envCtx: EnvScoringContext | undefined;
      if (session !== undefined) {
        const outcome = session.outcome();
        // The harness trace is authoritative: every environment call is published with the attempt's tool calls.
        out = { ...out, toolCalls: [...out.toolCalls, ...outcome.trace.map((t) => ({ name: `env.${t.tool}`, effect: (PROPOSE_TOOLS as readonly string[]).includes(t.tool) ? 'proposal' : 'read', args_sha256: sha256Hex(canonical(t.args)), args_raw: canonical(t.args) }))] };
        envCtx = { outcome, balancesAfter: (a) => session!.balancesAfter(a) };
      }
      const s = scoreCase(c, bundle.expected, out, envCtx);
      const overBudget = o.budgetEurPerCase !== undefined && out.costEur > o.budgetEurPerCase;
      let traceRef: string | null = null;
      if (o.traceDir !== undefined) {
        traceRef = join(runId, c.case_id, `${attempt}.json`);
        const abs = join(o.traceDir, traceRef);
        mkdirSync(dirname(abs), { recursive: true });
        writeFileSync(abs, `${canonical({ case_id: c.case_id, attempt, response: out.response, tool_calls: publicToolCalls(out.toolCalls), effects: out.effects, notes: s.notes, ...(out.transcript !== undefined ? { transcript: out.transcript } : {}), ...(out.harnessNotSeeded !== undefined ? { harness_not_seeded: out.harnessNotSeeded } : {}) })}\n`);
      }
      if (o.privateDir !== undefined) {
        const abs = join(o.privateDir, runId, c.case_id, `${attempt}.json`);
        mkdirSync(dirname(abs), { recursive: true });
        writeFileSync(abs, `${canonical({ private: true, case_id: c.case_id, attempt, tool_calls: out.toolCalls })}\n`);
      }
      yield row(b, attempt, {
        status: overBudget ? 'fail' : s.status,
        observed_status: s.observed,
        scores: overBudget ? { ...s.scores, budget: 0 } : s.scores,
        critical_failures: s.critical,
        cost: out.costEur + infraCost,
        latency: out.latencyMs,
        tool_calls: publicToolCalls(out.toolCalls),
        impact_minor: s.impact_minor === undefined ? null : s.impact_minor.toString(),
        abs_error_minor: s.abs_error_minor === undefined ? null : s.abs_error_minor.toString(),
        silent_error: s.silent_error,
        ...(s.ambiguous ? { ambiguous: true } : {}),
        ...(bundle.expected.slices !== undefined ? { slices: [...bundle.expected.slices] } : {}),
        ...(s.critical_types.length > 0 ? { critical_types: s.critical_types } : {}),
        tokens: out.tokens ?? null,
        steps: out.steps,
        trace_ref: traceRef,
        note: overBudget ? `budget_exceeded: ${out.costEur} > ${o.budgetEurPerCase}` : [harnessStop(out.response), ...s.notes].filter((x): x is string => x !== undefined).join(' | ') || null,
        infra_retries: retries,
        budget_exceeded: overBudget,
        ...(out.harnessNotSeeded !== undefined ? { harness_not_seeded: out.harnessNotSeeded } : {}),
      });
    }
  }
}

export async function collect<T>(it: AsyncIterable<T>): Promise<T[]> {
  const out: T[] = [];
  for await (const x of it) out.push(x);
  return out;
}

/**
 * A harness that stopped an attempt says why in a failed response: BUDGET_STOP (turn limit, € cap) or
 * OUTPUT_TRUNCATED (a reply cut at the per-call output limit).
 */
function harnessStop(response: unknown): string | undefined {
  const r = response as { status?: unknown; answer?: unknown; warnings?: Array<{ code?: unknown }> } | null;
  if (r === null || typeof r !== 'object' || r.status !== 'failed' || !Array.isArray(r.warnings) || !r.warnings.some((w) => w.code === 'BUDGET_STOP' || w.code === 'OUTPUT_TRUNCATED')) return undefined;
  return `harness_stop: ${String(r.answer ?? '')}`;
}
