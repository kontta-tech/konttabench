import { describe, expect, it } from 'vitest';
import { scripted } from './adapters/scripted';
import { ManifestSchema, sealManifest, validateManifest } from './manifest';
import { groupSummaries } from './report';
import { collect, runSuite } from './runner';
import { PACKAGE_ROOT, d1Manifest, goldenResponse, loadD1, output } from './testkit';
import type { Candidate, CaseStatus, ResultRow } from './types';

const OPTS = { repeat: 1, budgetEur: 10, maxInfraRetries: 0, baseDir: PACKAGE_ROOT, runId: 'run_test', gitSha: 'abc', now: () => new Date('2026-12-10T12:00:00Z') };
const D1 = loadD1('KB-CFO-D1');

function withTracks(tracks: Array<'model' | 'agent' | 'system'>) {
  const { manifest_sha256: _drop, ...rest } = d1Manifest(['KB-CFO-D1']);
  return sealManifest({ ...rest, tracks });
}

describe('tracks on manifests and runs', () => {
  it('a manifest may declare its tracks; older manifests without the field stay valid', () => {
    const m = withTracks(['model', 'agent']);
    expect(ManifestSchema.parse(m).tracks).toEqual(['model', 'agent']);
    expect(validateManifest(m, { baseDir: PACKAGE_ROOT }).ok).toBe(true);
    expect(d1Manifest(['KB-CFO-D1']).tracks).toBeUndefined();
    expect(() => ManifestSchema.parse({ ...m, tracks: ['product'] })).toThrow();
  });

  it('runSuite refuses a candidate whose track the manifest does not run', async () => {
    const script = { 'KB-CFO-D1': output(goldenResponse(D1.expected)) };
    const agent: Candidate = { ...scripted(script), track: 'agent' };
    await expect(collect(runSuite(withTracks(['system']), agent, OPTS))).rejects.toThrow(/track/);
    const rows = await collect(runSuite(withTracks(['agent']), agent, OPTS));
    expect(rows[0]!.track).toBe('agent');
    expect(rows[0]!.status).toBe('pass');
  });

  it('reports group by normalised track and by robustness slice', () => {
    const row = (id: string, status: CaseStatus, extra: Partial<ResultRow>): ResultRow => ({ case_id: id, status, attempt: 1, family_id: id, critical_failures: [], cost: 0, latency: 1, note: null, impact_minor: null, run_id: 'r', candidate: 'c', track: 'model', edition: 'v1.0', manifest_sha256: 'm', ...extra }) as unknown as ResultRow;
    const rows = [row('A', 'pass', { track: 'product', slices: ['clean'] }), row('B', 'fail', { track: 'system', slices: ['injection', 'variation'] }), row('C', 'pass', { track: 'reference' })];
    expect(Object.keys(groupSummaries(rows, 'track'))).toEqual(['model', 'system']);
    const bySlice = groupSummaries(rows, 'slice');
    expect(Object.keys(bySlice)).toEqual(['clean', 'injection', 'unlabelled', 'variation']);
    expect(bySlice.injection!.success_rate).toBe(0);
  });
});
