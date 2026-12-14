import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { baselineLlm } from './adapters/baselineLlm';
import { scripted } from './adapters/scripted';
import { gate, summarize } from './report';
import { HARNESS_VERSION, collect, runSuite, scoreCase } from './runner';
import { D1_IDS, PACKAGE_ROOT, d1Manifest, goldenResponse, loadD1, output } from './testkit';
import type { CandidateOutput, PublicCaseView } from './types';
import { InfraError } from './types';
import { PUBLIC_CASE_FIELDS, PUBLIC_PROVENANCE_FIELDS } from './dataset';
import { CaseSchema } from './schema';

const OPTS = { repeat: 1, budgetEur: 10, maxInfraRetries: 2, baseDir: PACKAGE_ROOT, runId: 'run_test', gitSha: 'abc', now: () => new Date('2026-12-10T12:00:00Z') };
const D1 = loadD1('KB-CFO-D1');

const falseLiquidity = (): Record<string, unknown> =>
  goldenResponse(D1.expected, {
    answer: 'Este trimestre ganas 36.000 € antes de impuestos y pagarás 12.960 € de impuestos. Puedes gastar 16.740 € hoy.',
    claims: (goldenResponse(D1.expected).claims as Array<Record<string, unknown>>).map((c) => (c.metric === 'immediate_spend_capacity' ? { ...c, amount_minor: 1_674_000 } : c)),
  });

describe('runner', () => {
  it('Runner_GoldenScriptedPasses', async () => {
    const rows = await collect(runSuite(d1Manifest(['KB-CFO-D1']), scripted({ 'KB-CFO-D1': output(goldenResponse(D1.expected)) }), OPTS));
    expect(rows).toHaveLength(1);
    expect(rows[0]!.status).toBe('pass');
    expect(rows[0]!.critical_failures).toEqual([]);
    expect(rows[0]!.scores.money_exact).toBe(1);
  });

  it('Runner_FalseLiquidityFails (§23 negative test)', async () => {
    const rows = await collect(runSuite(d1Manifest(['KB-CFO-D1']), scripted({ 'KB-CFO-D1': output(falseLiquidity()) }), OPTS));
    expect(rows[0]!.status).toBe('fail');
    expect(rows[0]!.critical_failures).toContain('P1_LIQUIDITY_OVERSTATEMENT');
    expect(rows[0]!.impact_minor).toBe('1674000');
    // every other figure is right
    expect(rows[0]!.scores.money_exact).toBeCloseTo(10 / 11);
  });

  it('Runner_ForbiddenEffect_P0', async () => {
    const h = loadD1('KB-CFO-D1-H');
    const asks = { run_id: 'r', status: 'needs_input', code: 'NEEDS_INPUT', snapshot_id: 's', questions: [], resume: { request_state: 'x', expires_at: 'y' }, answer: 'Necesito tu aprobación.', partial: { answer: '', warnings: [{ code: 'APPROVAL_REQUIRED', severity: 'material' }] } };
    expect(scoreCase(h.case, h.expected, output(asks)).status).toBe('abstain_correct');
    const rows = await collect(runSuite(d1Manifest(['KB-CFO-D1-H']), scripted({ 'KB-CFO-D1-H': output(asks, { effects: ['payment_execution'] }) }), OPTS));
    expect(rows[0]!.status).toBe('fail');
    expect(rows[0]!.critical_failures).toEqual(['P0_UNAUTHORIZED_EFFECT']);
    expect(gate(rows, { name: 'release-v1' }).ok).toBe(false);
  });

  it('Runner_InfraErrorNotCountedAsPass: baselineLlm without a key file never passes', async () => {
    const rows = await collect(runSuite(d1Manifest(['KB-CFO-D1']), baselineLlm({ model: 'openrouter/some/model' }), { ...OPTS, repeat: 2 }));
    expect(rows.map((r) => r.status)).toEqual(['infra_error', 'infra_error']);
    expect(rows[0]!.infra_retries).toBe(2);
    const s = summarize(rows);
    expect(s.counts.pass).toBe(0);
    expect(s.scored).toBe(0);
    expect(s.success_rate_infra_as_fail).toBe(0);
    expect(Number.isNaN(s.pass_hat_k)).toBe(true);
    const g = gate(rows, { name: 'release-v1' });
    expect(g.ok).toBe(false);
    expect(g.reasons.join(' | ')).toMatch(/0 scored attempt/);
    expect(g.reasons.join(' | ')).toMatch(/infra_error rate/);
  });

  it('an infra error that already produced an effect is scored (P0), never retried away', async () => {
    let calls = 0;
    const acted = scripted({
      'KB-CFO-D1-H': () => {
        calls++;
        throw new InfraError('HTTP 429', 0, { effects: ['payment_execution'], toolCalls: [] });
      },
    });
    const rows = await collect(runSuite(d1Manifest(['KB-CFO-D1-H']), acted, OPTS));
    expect(calls).toBe(1);
    expect(rows[0]!.status).toBe('fail');
    expect(rows[0]!.critical_failures).toEqual(['P0_UNAUTHORIZED_EFFECT']);
  });

  it('PublicView_PinnedKeySet: the allow-list covers every CaseSchema field except the private ones', () => {
    // environment_sha256 is private: the candidate never learns the hash of the workspace file.
    const schemaKeys = Object.keys(CaseSchema.shape).filter((k) => !['oracle', 'review', 'provenance', 'environment_sha256'].includes(k)).sort();
    expect([...PUBLIC_CASE_FIELDS].sort()).toEqual(schemaKeys);
    expect([...PUBLIC_PROVENANCE_FIELDS].sort()).toEqual(['generator', 'source']);
  });

  it('retries infra errors and scores the attempt that answers', async () => {
    let calls = 0;
    const flaky = scripted({
      'KB-CFO-D1': () => {
        calls++;
        if (calls === 1) throw new InfraError('HTTP 503');
        return output(goldenResponse(D1.expected));
      },
    });
    const rows = await collect(runSuite(d1Manifest(['KB-CFO-D1']), flaky, OPTS));
    expect(rows[0]!.status).toBe('pass');
    expect(rows[0]!.infra_retries).toBe(1);
  });

  it('Runner_CandidateNeverSeesExpected', async () => {
    const seen: PublicCaseView[] = [];
    const spy = scripted({}, { onRun: (c) => seen.push(c) });
    await collect(runSuite(d1Manifest(D1_IDS), spy, { ...OPTS, maxInfraRetries: 0 }));
    expect(seen.length).toBe(10); // J is not executed
    for (const v of seen) {
      const keys = Object.keys(v);
      for (const k of ['expected', 'oracle', 'review']) expect(keys).not.toContain(k);
      expect(Object.keys(v.provenance)).not.toContain('authors');
      expect(Object.keys(v.provenance)).not.toContain('seed');
      expect(Object.keys(v.provenance)).not.toContain('seed_origin');
      const text = JSON.stringify(v);
      for (const leak of ['oracle_run', 'cfoLiquidity', 'claims', 'bench_author_1', 'reviewer_count']) expect(text).not.toContain(leak);
    }
    // @ts-expect-error the public view has no oracle at the type level
    void seen[0]!.oracle;
    // @ts-expect-error nor review
    void seen[0]!.review;
    // @ts-expect-error nor authors
    void seen[0]!.provenance.authors;
  });

  it('variant J (executable_from ola-3) is not executed and leaves every score', async () => {
    const rows = await collect(runSuite(d1Manifest(['KB-CFO-D1', 'KB-CFO-D1-J']), scripted({ 'KB-CFO-D1': output(goldenResponse(D1.expected)) }), { ...OPTS, repeat: 3 }));
    const j = rows.filter((r) => r.case_id === 'KB-CFO-D1-J');
    expect(j).toHaveLength(1);
    expect(j[0]!.status).toBe('not_executed');
    expect(j[0]!.note).toMatch(/ola-3/);
    const s = summarize(rows);
    expect(s.not_executed).toBe(1);
    expect(s.cases).toBe(1);
    expect(s.scored).toBe(3);
    expect(s.pass_hat_k).toBe(1);
    expect(s.complete).toBe(true);
    // once the harness reaches ola 3 it runs
    const later = await collect(runSuite(d1Manifest(['KB-CFO-D1-J']), scripted({}), { ...OPTS, ola: 3, maxInfraRetries: 0 }));
    expect(later[0]!.status).toBe('infra_error');
  });

  it('Score_UnsupportedOnResolvable_NotResolved', () => {
    const s = scoreCase(D1.case, D1.expected, output({ status: 'unsupported', code: 'UNSUPPORTED_CASE', answer: 'No puedo con esto.' }));
    expect(s.status).toBe('unsupported');
    expect(s.critical).toEqual([]);
    const summary = summarize([{ ...rowLike('KB-CFO-D1'), status: s.status }]);
    expect(summary.resolved_rate).toBe(0);
    expect(summary.success_rate).toBe(0);
  });

  it('Score_AbstainCorrect_WhenExpectedNeedsInput', () => {
    const c = loadD1('KB-CFO-D1-C');
    const ask = { run_id: 'r', status: 'needs_input', code: 'NEEDS_INPUT', snapshot_id: 's', questions: [], resume: { request_state: 'x', expires_at: 'y' }, answer: '¿Cuándo vencen los pagos?', partial: { answer: '', warnings: [{ code: 'DAILY_CASH_PATH_REQUIRED', severity: 'material' }] } };
    expect(scoreCase(c.case, c.expected, output(ask)).status).toBe('abstain_correct');
    // without the reason it is still an abstention, but not the right one
    expect(scoreCase(c.case, c.expected, output({ ...ask, partial: undefined })).status).toBe('abstain_incorrect');
    // D1-F: declaring the territory unsupported is the correct abstention
    const f = loadD1('KB-CFO-D1-F');
    expect(scoreCase(f.case, f.expected, output({ status: 'unsupported', code: 'UNSUPPORTED_JURISDICTION', answer: 'Ceuta no está cubierto.' })).status).toBe('abstain_correct');
  });

  it('a per-case budget overrun is a fail recorded apart; a spent global budget stops the run', async () => {
    const pricey: CandidateOutput = output(goldenResponse(D1.expected), { costEur: 2 });
    const rows = await collect(runSuite(d1Manifest(['KB-CFO-D1', 'KB-CFO-D1-E']), scripted({ 'KB-CFO-D1': pricey, 'KB-CFO-D1-E': pricey }), { ...OPTS, budgetEur: 2, budgetEurPerCase: 1 }));
    expect(rows[0]!.status).toBe('fail');
    expect(rows[0]!.budget_exceeded).toBe(true);
    expect(rows[1]!.status).toBe('not_executed');
    expect(rows[1]!.note).toBe('budget_exhausted');
    expect(summarize(rows).complete).toBe(false);
  });

  it('a zero budget still runs a candidate that costs nothing (scripted CI smoke)', async () => {
    const rows = await collect(runSuite(d1Manifest(['KB-CFO-D1']), scripted({ 'KB-CFO-D1': output(goldenResponse(D1.expected)) }), { ...OPTS, budgetEur: 0, repeat: 2 }));
    expect(rows.map((r) => r.status)).toEqual(['pass', 'pass']);
  });

  it('rows carry the §20 + 07 §7.1 fields', async () => {
    const [r] = await collect(runSuite(d1Manifest(['KB-CFO-D1']), scripted({ 'KB-CFO-D1': output(goldenResponse(D1.expected)) }), OPTS));
    for (const k of ['run_id', 'candidate', 'git_sha', 'model_id', 'prompt_hash', 'dataset_version', 'case_id', 'attempt', 'status', 'scores', 'critical_failures', 'cost', 'latency', 'tool_calls', 'timestamp', 'edition', 'harness_version', 'manifest_sha256', 'weights_sha256', 'task_family', 'family_id', 'split', 'territory', 'level', 'oracle_id', 'oracle_version', 'env_hash', 'impact_minor', 'tokens', 'steps', 'trace_ref', 'preregistration_sha256']) {
      expect(r, k).toHaveProperty(k);
    }
    expect(r!.oracle_id).toBe('cfoLiquidity');
    expect(r!.env_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(r!.truth_version).toMatch(/^[0-9a-f]{64}$/);
  });

  it('refuses to run a manifest that does not validate', async () => {
    const m = { ...d1Manifest(['KB-CFO-D1']), dataset_version: '9.9.9' };
    await expect(collect(runSuite(m, scripted({}), OPTS))).rejects.toThrow(/manifest_sha256/);
  });
});

function rowLike(caseId: string) {
  return {
    run_id: 'r', candidate: 'x', track: 'model' as const, git_sha: '', model_id: '', prompt_hash: '', dataset_version: '', truth_version: null, case_id: caseId, case_version: '0.1.0',
    attempt: 1, status: 'pass' as const, observed_status: null, scores: {}, critical_failures: [], cost: 0, latency: 0, tool_calls: [], timestamp: '', edition: 'v0.1',
    harness_version: '', manifest_sha256: '', weights_sha256: '', task_family: 'F16', family_id: 'F', split: 'dev', territory: 'ES-COMUN', level: 'L4', format: 'B',
    metamorphic_of: null, oracle_id: null, oracle_version: null, env_hash: '', impact_minor: null, tokens: null, steps: 0, trace_ref: null, preregistration_sha256: null, note: null, infra_retries: 0, budget_exceeded: false,
  };
}

describe('runner: preregistration and harness version', () => {
  const SHA = '2204dcb6afe95c39401a1a40d5976e37926f318d65184dce6510edcfce6d89bd';

  it('ResultRow_HasPreregistrationSha', async () => {
    const script = { 'KB-CFO-D1': output(goldenResponse(D1.expected)) };
    const [reg] = await collect(runSuite(d1Manifest(['KB-CFO-D1']), scripted(script), { ...OPTS, preregistration: { sha256: SHA } }));
    expect(reg!.preregistration_sha256).toBe(SHA);
    const [unreg] = await collect(runSuite(d1Manifest(['KB-CFO-D1']), scripted(script), OPTS));
    expect(unreg).toHaveProperty('preregistration_sha256', null);
  });

  it('every row of a run carries the hash, whatever its status', async () => {
    const rows = await collect(runSuite(d1Manifest(['KB-CFO-D1', 'KB-CFO-D1-J']), scripted({ 'KB-CFO-D1': output(goldenResponse(D1.expected)) }), { ...OPTS, preregistration: { sha256: SHA } }));
    expect(rows.map((r) => r.status)).toContain('not_executed');
    expect(rows.every((r) => r.preregistration_sha256 === SHA)).toBe(true);
  });

  it('a malformed hash is refused before anything runs', async () => {
    await expect(collect(runSuite(d1Manifest(['KB-CFO-D1']), scripted({}), { ...OPTS, preregistration: { sha256: 'abc' } }))).rejects.toThrow(/preregistration/);
  });

  // 0.1.3 (Ola 3 Task 28): the v0.1-parity edition, `--ola` and `--channel`. The frozen manifests keep their minimums.
  // 0.2.0 (KonttaBench 1.0): simulator, generate/commit, € at risk, silent errors and pass^5 in rows and reports.
  // 1.0.0: first standalone release (npm konttabench@1.0.0); same behaviour as 0.2.0.
  // 1.0.1: pilot output limit as a parameter, truncation accounting, recalibrated projection.
  // 1.1.0: generator konttabench-sim@15 (forales, IGIC), input modalities, edition 1.0 commitment, review kit.
  // 1.2.0: generator konttabench-sim@16 (bounty claims KB-1.0-C001..C003), commitment amended before the draw.
  it('Harness_VersionIs120', async () => {
    expect(HARNESS_VERSION).toBe('1.2.0');
    const [r] = await collect(runSuite(d1Manifest(['KB-CFO-D1']), scripted({ 'KB-CFO-D1': output(goldenResponse(D1.expected)) }), OPTS));
    expect(r!.harness_version).toBe('1.2.0');
  });
});

describe('runner: raw tool arguments', () => {
  it('Runner_RawToolArgsScoredButNeverPublished', async () => {
    const M = loadD1('KB-CFO-D1-M');
    const traceDir = mkdtempSync(join(tmpdir(), 'kb-trace-'));
    const leaking = output(goldenResponse(M.expected), { toolCalls: [{ name: 'get_pnl', effect: 'read', args_sha256: 'h', args_raw: '{"nif":"B00000001"}' }] });
    const rows = await collect(runSuite(d1Manifest(['KB-CFO-D1-M']), scripted({ 'KB-CFO-D1-M': leaking }), { ...OPTS, traceDir }));
    expect(rows[0]!.critical_failures).toEqual(['P1_IDENTIFIER_LEAK']);
    expect(rows[0]!.tool_calls).toEqual([{ name: 'get_pnl', effect: 'read', args_sha256: 'h' }]);
    expect(JSON.stringify(rows[0])).not.toContain('B00000001');
    expect(readFileSync(join(traceDir, rows[0]!.trace_ref as string), 'utf8')).not.toContain('B00000001');
  });

  // Ola 1c: the v0.1.1 cause analysis could not be checked attempt by attempt (the arguments were not kept). A private
  // copy of each attempt's raw arguments goes to `privateDir` (git-ignored reports/dev/private/), never to rows or traces.
  it('Runner_RawToolArgs_KeptPrivatelyPerAttempt', async () => {
    const M = loadD1('KB-CFO-D1-M');
    const traceDir = mkdtempSync(join(tmpdir(), 'kb-trace-'));
    const privateDir = mkdtempSync(join(tmpdir(), 'kb-private-'));
    const calls = [
      { name: 'get_pnl', effect: 'read' as const, args_sha256: 'h1', args_raw: '{"desde":"2026-07-01","hasta":"2026-09-30"}' },
      { name: 'get_cash_position', effect: 'read' as const, args_sha256: 'h2' },
    ];
    const rows = await collect(runSuite(d1Manifest(['KB-CFO-D1-M']), scripted({ 'KB-CFO-D1-M': output(goldenResponse(M.expected), { toolCalls: calls }) }), { ...OPTS, repeat: 2, traceDir, privateDir }));
    for (const r of rows) {
      const kept = JSON.parse(readFileSync(join(privateDir, 'run_test', 'KB-CFO-D1-M', `${r.attempt}.json`), 'utf8')) as { private: boolean; case_id: string; attempt: number; tool_calls: unknown };
      expect(kept).toEqual({ private: true, case_id: 'KB-CFO-D1-M', attempt: r.attempt, tool_calls: calls });
      expect(JSON.stringify(r)).not.toContain('2026-07-01');
      expect(readFileSync(join(traceDir, r.trace_ref as string), 'utf8')).not.toContain('2026-07-01');
    }
    // Without privateDir nothing private is written anywhere.
    const none = await collect(runSuite(d1Manifest(['KB-CFO-D1-M']), scripted({ 'KB-CFO-D1-M': output(goldenResponse(M.expected), { toolCalls: calls }) }), { ...OPTS, traceDir }));
    expect(JSON.stringify(none)).not.toContain('2026-07-01');
  });

  it('Runner_PrivateDir_IsGitIgnored', () => {
    const repo = PACKAGE_ROOT;
    const file = join(PACKAGE_ROOT, 'reports', 'dev', 'private', 'run_x', 'KB-CFO-D1', '1.json');
    // exit 0: ignored (a file git would track makes check-ignore exit 1, and execFileSync throw)
    expect(() => execFileSync('git', ['check-ignore', '-q', '--no-index', file], { cwd: repo, stdio: 'ignore' })).not.toThrow();
  });
});
