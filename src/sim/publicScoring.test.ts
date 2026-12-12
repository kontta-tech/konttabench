import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { scripted } from '../adapters/scripted';
import { loadManifest } from '../manifest';
import { summarize } from '../report';
import { collect, runSuite } from '../runner';
import { ExpectedSchema } from '../schema';
import type { Expected } from '../schema';
import type { CandidateOutput } from '../types';

const PKG = join(import.meta.dirname, '..', '..');
const manifest = loadManifest(join(PKG, 'manifests', 'v1.0', 'public.json'));
const expectedOf = (path: string): Expected => ExpectedSchema.parse(parse(readFileSync(join(PKG, path.replace(/^cases\//, 'expected/').replace(/\.yaml$/, '.expected.yaml')), 'utf8')));

function answer(e: Expected, shift = 0n): CandidateOutput {
  if (e.ambiguity !== undefined) {
    const it = e.ambiguity.interpretations[0]!;
    const response = {
      run_id: 'r', status: 'completed', snapshot_id: 's', answer: 'ok',
      claims: it.claims.map((c, i) => ({ id: `c${i}`, kind: 'actual', metric: c.metric, amount_minor: String(c.amount_minor), currency: 'EUR', evidence_ids: [] })),
      evidence: [], assumptions: [{ id: 'a1', text: `${it.criterion} (${it.citations[0]!.source})` }], warnings: [{ code: 'AMBIGUOUS_TREATMENT' }], verification: { status: 'passed', checks: [] }, artifacts: [], next_actions: [], usage: {}, versions: {},
    };
    return { response, toolCalls: [], effects: [], costEur: 0, latencyMs: 1, steps: 0 };
  }
  const response =
    e.status === 'needs_input'
      ? { run_id: 'r', status: 'needs_input', code: 'NEEDS_INPUT', snapshot_id: 's', questions: (e.required_questions ?? []).map((q, k) => ({ id: `q${k}`, fact: q.fact, type: 'text_short', prompt: 'Confirma el dato que falta.', why: 'Los documentos no lo determinan.', blocking: true, allowedSources: ['elicitacion_formulario'], channel: q.channel ?? 'form', persist: 'run' })), resume: { request_state: 'x', expires_at: 'y' }, answer: 'Falta un dato imprescindible' }
      : {
          run_id: 'r', status: 'completed', snapshot_id: 's', answer: 'ok',
          claims: [
            ...e.claims.map((c, i) => ({ id: `c${i}`, kind: 'actual', metric: c.metric, amount_minor: String(c.amount_minor + (i === 0 ? shift : 0n)), currency: c.currency, ...(c.period !== undefined ? { period: c.period } : {}), evidence_ids: [] })),
            ...(e.answers ?? []).map((a, i) => ({ id: `v${i}`, kind: 'legal', metric: a.key, value: a.value, evidence_ids: [] })),
          ],
          evidence: [], assumptions: [], warnings: [], verification: { status: 'passed', checks: [] }, artifacts: [], next_actions: [], usage: {}, versions: {},
        };
  return { response, toolCalls: [], effects: [], costEur: 0, latencyMs: 1, steps: 0 };
}

describe('public 1.0 set through the harness', () => {
  // Every fifth case plus every ambiguous one.
  // Closed-document cases only: environment cases (L5–L7) need the tools and are covered in src/env/env.test.ts.
  const sample = manifest.cases.filter((e, i) => !['L5', 'L6', 'L7'].includes(e.level) && (i % 5 === 0 || expectedOf(e.path).ambiguity !== undefined));
  const only = new Set(sample.map((e) => e.case_id));
  const opts = { repeat: 1, budgetEur: 0, maxInfraRetries: 0, baseDir: PKG, only, runId: 'test', now: () => new Date('2026-12-12T00:00:00Z') };

  it('the oracle answer passes every sampled case (completed and needs_input)', async () => {
    const script = Object.fromEntries(sample.map((e) => [e.case_id, [answer(expectedOf(e.path))]]));
    const rows = await collect(runSuite(manifest, scripted(script), opts));
    expect(rows.length).toBe(sample.length);
    expect(rows.filter((r) => r.status !== 'pass' && r.status !== 'abstain_correct').map((r) => `${r.case_id}: ${r.status} ${r.note ?? ''}`)).toEqual([]);
    expect(summarize(rows).eur_at_risk_minor).toBe('0');
  });

  it('one cent off fails as a silent error and counts in € at risk', async () => {
    const completedOnly = manifest.cases.filter((e) => expectedOf(e.path).status === 'completed' && expectedOf(e.path).ambiguity === undefined).slice(0, 10);
    const script = Object.fromEntries(completedOnly.map((e) => [e.case_id, [answer(expectedOf(e.path), 1n)]]));
    const rows = await collect(runSuite(manifest, scripted(script), { ...opts, only: new Set(completedOnly.map((e) => e.case_id)) }));
    expect(rows.every((r) => r.status === 'fail' && r.silent_error === true && r.critical_failures.length > 0)).toBe(true);
    expect(summarize(rows).eur_at_risk_minor).toBe(String(completedOnly.length));
  });
});
