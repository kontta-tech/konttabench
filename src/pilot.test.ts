/** pilot-1.0-cost: sample, projection-before-calls, budget guards and the zero-network dry run. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadManifest, sealManifest } from './manifest';
import { PILOT_CASE_IDS, PILOT_MANIFEST, PilotRefused, fakeModelFetch, pilotManifest, pilotSelection, runPilot } from './pilot';
import type { PilotOptions } from './pilot';

const PKG = join(import.meta.dirname, '..');
const manifest = loadManifest(join(PKG, PILOT_MANIFEST));
const KEY = 'sk-or-v1-TEST-SECRET-DO-NOT-LOG';

function opts(over: Partial<PilotOptions> & { log?: string[]; factor?: number } = {}): PilotOptions {
  const log = over.log ?? [];
  return {
    models: ['fake/model-a'],
    manifest,
    baseDir: PKG,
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
    expect(pilotSelection(loadManifest(join(PKG, 'manifests', 'v1.0', 'public.json'))).map((c) => c.case_id)).toEqual([...PILOT_CASE_IDS]);
    expect(manifest.cases.map((c) => c.case_id)).toEqual([...PILOT_CASE_IDS]);
    expect(pilotManifest(PKG).manifest_sha256).toBe(manifest.manifest_sha256);
    expect(typeof pilotSelection).toBe('function');
  });

  it('the committed manifest is the published stratified sample: 40 cases, every level L2–L7', () => {
    expect(readFileSync(join(PKG, PILOT_MANIFEST), 'utf8')).toBe(`${JSON.stringify(pilotManifest(PKG), null, 2)}\n`);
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
});
