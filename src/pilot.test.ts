/** pilot-1.0-cost: sample, projection-before-calls, budget guards and the zero-network dry run. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { readdirSync } from 'node:fs';
import { PROJECTION_V1, PROJECTION_V2, projectCost } from './adapters/referenceHarness';
import { loadCaseBundle } from './dataset';
import { loadManifest, sealManifest } from './manifest';
import { CURRENT_PILOT, PILOTS, PILOT_CASE_IDS, PILOT_FROZEN_ROOT, PILOT_MANIFEST, PilotRefused, fakeModelFetch, pilotManifest, pilotSelection, runPilot } from './pilot';
import type { PilotOptions } from './pilot';

const PKG = join(import.meta.dirname, '..');
/** The sealed @14 bundles the pilot runs on (the public set itself moved to generator @15). */
const FROZEN = join(PKG, PILOT_FROZEN_ROOT);
const manifest = loadManifest(join(PKG, PILOT_MANIFEST));
const KEY = 'sk-or-v1-TEST-SECRET-DO-NOT-LOG';

function opts(over: Partial<PilotOptions> & { log?: string[]; factor?: number } = {}): PilotOptions {
  const log = over.log ?? [];
  return {
    models: ['fake/model-a'],
    manifest,
    baseDir: FROZEN,
    budgetEur: 50,
    perAttemptEur: 3,
    eurPerUsd: 1,
    key: KEY,
    fetch: fakeModelFetch({ log, ...(over.factor !== undefined ? { actualCostFactor: over.factor } : {}) }),
    runId: (m) => `dry-${m}`,
    now: () => new Date('2026-12-12T00:00:00Z'),
    onProjection: () => log.push('PROJECTION'),
    ...over,
  };
}

describe('pilot-1.0-cost', () => {
  it('the sealed pilot is pinned: manifest hash of preregistration revision 5, same 40 cases', () => {
    expect(manifest.manifest_sha256).toBe('b54453712c5ef7d6b7ce5c522da7d5a0014a8139f7f1aad1460eedc23f272691');
    // Same strata as revision 3 (L2 9, L3 9, L4 8, L5 6, L6 4, L7 4) and the same selection rule.
    expect(pilotSelection(loadManifest(join(FROZEN, 'manifests', 'v1.0', 'public.json'))).map((c) => c.case_id)).toEqual([...PILOT_CASE_IDS]);
    expect(manifest.cases.map((c) => c.case_id)).toEqual([...PILOT_CASE_IDS]);
    expect(pilotManifest(FROZEN).manifest_sha256).toBe(manifest.manifest_sha256);
    expect(typeof pilotSelection).toBe('function');
  });

  it('the committed manifest is the published stratified sample: 40 cases, every level L2–L7', () => {
    expect(readFileSync(join(PKG, PILOT_MANIFEST), 'utf8')).toBe(`${JSON.stringify(pilotManifest(FROZEN), null, 2)}\n`);
    expect(manifest.cases).toHaveLength(40);
    expect(new Set(manifest.cases.map((c) => c.level))).toEqual(new Set(['L2', 'L3', 'L4', 'L5', 'L6', 'L7']));
    expect(new Set(manifest.cases.map((c) => c.task_family)).size).toBeGreaterThanOrEqual(8);
    expect(manifest.tracks).toEqual(['agent']);
  });

  it('dry run: projection printed before any model call, every case runs, spend under the cap, the key never written', async () => {
    const log: string[] = [];
    let projection: unknown;
    const r = await runPilot(opts({ log, models: ['fake/model-a', 'fake/model-b'], onProjection: (p) => { projection = p; log.push('PROJECTION'); } }));
    const firstChat = log.findIndex((l) => l.startsWith('POST'));
    expect(log.indexOf('PROJECTION')).toBeGreaterThan(-1);
    expect(log.indexOf('PROJECTION')).toBeLessThan(firstChat);
    expect(log.every((l) => l === 'PROJECTION' || l.includes('openrouter.ai'))).toBe(true);
    expect(r.rows['fake/model-a']).toHaveLength(40);
    expect(r.rows['fake/model-b']).toHaveLength(40);
    expect(r.spent_eur).toBeGreaterThan(0);
    expect(r.spent_eur).toBeLessThanOrEqual(50);
    expect(r.by_level['fake/model-a']!.map((x) => x.level)).toEqual(['L2', 'L3', 'L4', 'L5', 'L6', 'L7']);
    // Environment cases ran through the tools (the fake model searches, then answers).
    const env = r.rows['fake/model-a']!.filter((x) => ['L5', 'L6', 'L7'].includes(x.level));
    expect(env.every((x) => x.status !== 'not_executed' && x.tool_calls.some((t) => t.name === 'env.search_documents'))).toBe(true);
    expect(JSON.stringify(r.rows)).not.toContain(KEY);
    expect(JSON.stringify(projection)).not.toContain(KEY);
    expect((projection as { projections: Array<{ rows: unknown[] }> }).projections[0]!.rows).toHaveLength(6);
  });

  it('refuses before any model call when the projection exceeds the cap or the key is missing', async () => {
    const log: string[] = [];
    await expect(runPilot(opts({ log, budgetEur: 0.0001 }))).rejects.toBeInstanceOf(PilotRefused);
    expect(log.some((l) => l.startsWith('POST'))).toBe(false);
    const log2: string[] = [];
    await expect(runPilot(opts({ log: log2, key: undefined }))).rejects.toThrow(/OPENROUTER_API_KEY/);
    expect(log2.some((l) => l.startsWith('POST'))).toBe(false);
  });

  it('hard stop: when real costs run above the projection, nothing is called once the cap is reached', async () => {
    const log: string[] = [];
    // Real calls cost 40× the list price: the projection fits a 15 € cap, the run does not.
    const r = await runPilot(opts({ log, factor: 40, budgetEur: 15, perAttemptEur: 3 }));
    const rows = r.rows['fake/model-a']!;
    expect(rows.some((x) => x.status === 'infra_error' || x.status === 'not_executed')).toBe(true);
    const maxCall = Math.max(...rows.map((x) => x.cost));
    expect(r.spent_eur).toBeLessThanOrEqual(15 + maxCall);
    const stopIndex = rows.findIndex((x) => x.status === 'infra_error' && (x.note ?? '').includes('hard stop'));
    expect(stopIndex).toBeGreaterThan(-1);
    expect(rows.slice(stopIndex + 1).every((x) => x.cost === 0)).toBe(true);
  });

  it('per-attempt cap: an attempt that would pass it stops and is scored as failed', async () => {
    const r = await runPilot(opts({ perAttemptEur: 0.0005, factor: 1 }));
    const rows = r.rows['fake/model-a']!;
    expect(rows.every((x) => x.cost <= 0.0005 + 1e-9)).toBe(true);
    expect(rows.some((x) => x.status === 'fail' && (x.note ?? '').length >= 0)).toBe(true);
  });

  it('turn cap (round-3 N3): a model calling one tool per turn reaches its final answer within the call budget; the € caps still hold', async () => {
    const { manifest_sha256: _s, ...rest } = manifest;
    const envOnly = sealManifest({ ...rest, cases: manifest.cases.filter((c) => c.level === 'L6').slice(0, 1) });
    const longRun = await runPilot({ ...opts(), manifest: envOnly, fetch: fakeModelFetch({ toolTurns: 60 }) });
    const row = longRun.rows['fake/model-a']![0]!;
    expect(row.note ?? '').not.toMatch(/no final answer/);
    expect(row.tool_calls.filter((t) => t.name.startsWith('env.')).length).toBe(60);
    const capped = await runPilot({ ...opts(), manifest: envOnly, perAttemptEur: 0.05, fetch: fakeModelFetch({ toolTurns: 200 }) });
    const c = capped.rows['fake/model-a']![0]!;
    expect(c.cost).toBeLessThanOrEqual(0.05);
    expect(c.status).toBe('fail');
    expect(capped.by_level['fake/model-a']![0]!.cost_cap_stop).toBe(1);
    const turnLimited = await runPilot({ ...opts(), manifest: envOnly, maxTurns: 5, fetch: fakeModelFetch({ toolTurns: 60 }) });
    expect(turnLimited.by_level['fake/model-a']![0]!.turn_limit).toBe(1);
    expect(longRun.by_level['fake/model-a']![0]!.turn_limit).toBe(0);
  });

  it('pilot-1.0-cost-2: 16,000 output tokens per call by default, recorded in every row; a cut reply is counted as output_truncated', async () => {
    expect(CURRENT_PILOT).toBe('pilot-1.0-cost-2');
    expect(PILOTS['pilot-1.0-cost-2']!.max_output_tokens).toBe(16_000);
    let proj: { pilot_id: string; max_output_tokens: number } | undefined;
    const ok = await runPilot({ ...opts(), onProjection: (p) => { proj = p; } });
    expect(proj).toMatchObject({ pilot_id: 'pilot-1.0-cost-2', max_output_tokens: 16_000 });
    expect(ok.rows['fake/model-a']!.every((r) => r.max_output_tokens === 16_000 && r.pilot_id === 'pilot-1.0-cost-2')).toBe(true);
    const cut = await runPilot({ ...opts(), fetch: fakeModelFetch({ truncateAnswers: true }) });
    const rows = cut.rows['fake/model-a']!;
    expect(rows.every((r) => (r.note ?? '').startsWith('harness_stop: output_truncated: the reply reached the 16000-token output limit'))).toBe(true);
    expect(cut.by_level['fake/model-a']!.reduce((n, l) => n + l.output_truncated, 0)).toBe(40);
    const old = await runPilot({ ...opts(), pilotId: 'pilot-1.0-cost' });
    expect(old.rows['fake/model-a']!.every((r) => r.max_output_tokens === 2000)).toBe(true);
  });

  it('projection v1 reproduces the pilot-1.0-cost projection; v2 is calibrated on its traces', () => {
    const dir = join(PKG, 'runs', 'pilot-1.0-cost');
    const cases = manifest.cases.map((e) => {
      const b = loadCaseBundle(FROZEN, e);
      if (!b.ok) throw new Error(b.reason);
      return { id: e.case_id, level: e.level, promptChars: b.fixtureText.length + b.case.user_prompt.length };
    });
    const recorded = JSON.parse(readFileSync(join(dir, readdirSync(dir).find((f) => f.includes('_projection_'))!), 'utf8')) as { projections: Array<{ rows: Array<{ level: string; tokens_in: number; tokens_out: number }> }> };
    const v1 = projectCost('m', cases, { in: 0.000002, out: 0.00001 }, 1, 3, PROJECTION_V1, 2000);
    expect(v1.rows.map((r) => [r.level, r.tokens_in, r.tokens_out])).toEqual(recorded.projections[0]!.rows.map((r) => [r.level, r.tokens_in, r.tokens_out]));
    // Observed tokens per case and level, from the committed traces of both models.
    const level = new Map(cases.map((c) => [c.id, c.level]));
    const obs = new Map<string, { tin: number[]; tout: number[] }>();
    const traces = join(dir, 'traces');
    for (const run of readdirSync(traces)) for (const id of readdirSync(join(traces, run))) {
      const t = (JSON.parse(readFileSync(join(traces, run, id, '1.json'), 'utf8')) as { transcript: Array<{ tokens_in: number; tokens_out: number }> }).transcript;
      const o = obs.get(level.get(id)!) ?? { tin: [], tout: [] };
      o.tin.push(t.reduce((s, x) => s + x.tokens_in, 0));
      o.tout.push(t.reduce((s, x) => s + x.tokens_out, 0));
      obs.set(level.get(id)!, o);
    }
    const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
    const v2 = projectCost('m', cases, { in: 0.000002, out: 0.00001 }, 1, 3, PROJECTION_V2, 16_000);
    for (const r of v2.rows) {
      const o = obs.get(r.level)!;
      const perCaseIn = r.tokens_in / r.cases;
      // Input: at least the observed mean, at most 3× (cut attempts ended early, so the observation is a floor).
      expect(perCaseIn, r.level).toBeGreaterThanOrEqual(mean(o.tin));
      expect(perCaseIn, r.level).toBeLessThanOrEqual(3 * mean(o.tin));
      // Output: above the observation, which the 2,000-token limit cut.
      expect(r.tokens_out / r.cases, r.level).toBeGreaterThan(mean(o.tout));
    }
    expect(v2.worst_case_at_output_limit_eur).toBeGreaterThan(v2.total_eur);
  });
});
