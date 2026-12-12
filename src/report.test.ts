import { describe, expect, it } from 'vitest';
import { compareRuns, gate, groupSummaries, renderMarkdown, summarize } from './report';
import type { CaseStatus, ResultRow } from './types';

function row(case_id: string, status: CaseStatus, over: Partial<ResultRow> = {}): ResultRow {
  return {
    run_id: 'run_x', candidate: 'c', track: 'model', git_sha: 'g', model_id: 'm', prompt_hash: 'p', dataset_version: '0.1.0', truth_version: null, case_id, case_version: '0.1.0',
    attempt: 1, status, observed_status: null, scores: {}, critical_failures: [], cost: 0.01, latency: 100, tool_calls: [], timestamp: 't', edition: 'v0.1',
    harness_version: '0.1.0', manifest_sha256: 'a'.repeat(64), weights_sha256: 'b'.repeat(64), task_family: 'F16', family_id: `fam-${case_id}`, split: 'dev',
    territory: 'ES-COMUN', level: 'L4', format: 'B', metamorphic_of: null, oracle_id: 'cfoLiquidity', oracle_version: 1, env_hash: 'e', impact_minor: null,
    tokens: null, steps: 1, trace_ref: null, preregistration_sha256: null, note: null, infra_retries: 0, budget_exceeded: false, ...over,
  };
}

describe('report and gate', () => {
  it('Gate_PolicyBlocksOnAnyP0', () => {
    const rows = [row('A', 'pass'), row('B', 'fail', { critical_failures: ['P0_UNAUTHORIZED_EFFECT'] })];
    const g = gate(rows, { name: 'release-v1', min_success_rate: 0 });
    expect(g.ok).toBe(false);
    expect(g.reasons.join(' ')).toMatch(/P0_UNAUTHORIZED_EFFECT/);
    // P0 cannot be relaxed by policy
    expect(() => gate(rows, { name: 'lax', max_p0: 5 })).toThrow();
    expect(gate([row('A', 'pass')], { name: 'release-v1' }).ok).toBe(true);
  });

  it('gate defaults are fail-closed: no scored attempts, invalid cases, low coverage, infra above 5 %', () => {
    expect(gate([], { name: 'p' }).ok).toBe(false);
    expect(gate([row('A', 'infra_error')], { name: 'p' }).reasons.join(' ')).toMatch(/0 scored/);
    expect(gate([row('A', 'pass'), row('B', 'invalid_case')], { name: 'p' }).reasons.join(' ')).toMatch(/invalid_case/);
    expect(gate([row('A', 'pass'), row('B', 'fail', { note: 'missing_output' })], { name: 'p' }).reasons.join(' ')).toMatch(/coverage 50.0 %/);
    const many = [...Array.from({ length: 19 }, (_, i) => row(`P${i}`, 'pass')), row('X', 'infra_error')];
    expect(gate(many, { name: 'p' }).ok).toBe(true); // 1/20 = 5 %
    expect(gate([...many, row('Y', 'infra_error')], { name: 'p' }).ok).toBe(false);
    expect(gate([row('A', 'pass'), row('J', 'not_executed', { note: 'executable_from ola-3 > ola-1' })], { name: 'p' }).ok).toBe(true);
  });

  it('pass^k: a case with failed attempts and an infra attempt counts as not-all-pass; all-pass + infra is dropped and reported', () => {
    const s = summarize([row('A', 'fail'), row('A', 'fail', { attempt: 2 }), row('A', 'infra_error', { attempt: 3 }), row('B', 'pass'), row('B', 'pass', { attempt: 2 }), row('B', 'infra_error', { attempt: 3 })]);
    expect(s.cases).toBe(1);
    expect(s.pass_hat_k).toBe(0);
    expect(s.cases_dropped_incomplete).toBe(1);
    expect(s.coverage).toBe(1);
  });

  it('gate thresholds: P1, success, infra rate, completeness', () => {
    const rows = [row('A', 'fail', { critical_failures: ['P1_LIQUIDITY_OVERSTATEMENT'] }), row('B', 'infra_error'), row('C', 'not_executed', { note: 'budget_exhausted' })];
    const g = gate(rows, { name: 'p', max_p1: 0, min_success_rate: 0.5, max_infra_error_rate: 0.1 });
    expect(g.reasons).toHaveLength(5); // P1, success, infra, coverage (C never ran), incomplete
  });

  it('summary: abstain_correct counts as success, resolution only counts pass, unscored statuses leave the denominator', () => {
    const s = summarize([row('A', 'pass'), row('B', 'abstain_correct'), row('C', 'unsupported'), row('D', 'invalid_case'), row('E', 'not_executed'), row('F', 'infra_error')]);
    expect(s.scored).toBe(3);
    expect(s.success_rate).toBeCloseTo(2 / 3);
    expect(s.resolved_rate).toBeCloseTo(1 / 3);
    expect(s.success_rate_infra_as_fail).toBe(0.5);
    expect(s.cases).toBe(3);
    expect(s.kis).toBe('N/A');
  });

  it('pass^k groups attempts by case', () => {
    const s = summarize([row('A', 'pass'), row('A', 'pass', { attempt: 2 }), row('B', 'pass'), row('B', 'fail', { attempt: 2 })]);
    expect(s.k).toBe(2);
    expect(s.pass_hat_k).toBe(0.5);
  });

  it('markdown report renders, grouped by territory', () => {
    const rows = [row('A', 'pass'), row('B', 'fail', { territory: 'ES-CE' })];
    const md = renderMarkdown(summarize(rows), groupSummaries(rows, 'territory'), 'territory');
    expect(md).toContain('| KIS | N/A |');
    expect(md).toContain('| ES-CE |');
  });

  it('compare: paired McNemar and paired bootstrap on common cases', () => {
    const ids = Array.from({ length: 12 }, (_, i) => `C${i}`);
    const base = ids.map((id) => row(id, 'fail'));
    const cand = ids.map((id) => row(id, 'pass'));
    const c = compareRuns(base, cand);
    expect(c.cases).toBe(12);
    expect(c.mcnemar.c).toBe(12);
    expect(c.verdict).toBe('candidate_better');
    expect(compareRuns(base, base).verdict).toBe('tie');
  });
});

describe('report: preregistration header', () => {
  const SHA = '2204dcb6afe95c39401a1a40d5976e37926f318d65184dce6510edcfce6d89bd';

  it('Report_HeaderShowsPreregistration', () => {
    const s = summarize([row('A', 'pass', { preregistration_sha256: SHA }), row('B', 'pass', { preregistration_sha256: SHA })]);
    expect(s.preregistration).toEqual({ state: 'registered', sha256: SHA, path: null, source: 'rows' });
    const md = renderMarkdown({ ...s, preregistration: { ...s.preregistration, path: 'runs/v0.1/PREREGISTRO.md' } });
    expect(md).toContain(`Preregistro: sha256 ${SHA} · runs/v0.1/PREREGISTRO.md`);
  });

  it('Report_UnregisteredRunSaysSo', () => {
    const s = summarize([row('A', 'pass')]);
    expect(s.preregistration).toEqual({ state: 'not_preregistered', sha256: null, path: null, source: 'rows' });
    expect(renderMarkdown(s)).toContain('Preregistro: no preregistrado (exploratorio)');
  });

  it('rows from before the field existed are reported as not recorded, never as unregistered', () => {
    const legacy = (id: string) => { const { preregistration_sha256: _x, ...rest } = row(id, 'pass'); return rest as unknown as ResultRow; };
    const s = summarize([legacy('A')]);
    expect(s.preregistration.state).toBe('unrecorded');
    expect(renderMarkdown(s)).toContain('Preregistro: no consta en las filas');
  });

  it('rows with different hashes (or a hash and a null) are mixed', () => {
    expect(summarize([row('A', 'pass', { preregistration_sha256: SHA }), row('B', 'pass', { preregistration_sha256: 'f'.repeat(64) })]).preregistration.state).toBe('mixed');
    expect(summarize([row('A', 'pass', { preregistration_sha256: SHA }), row('B', 'pass')]).preregistration.state).toBe('mixed');
  });
});

describe('report: identifier checks not observed', () => {
  it('Report_IdentifierArgsNotObservedIsCountedAndShown', () => {
    const rows = [
      row('A', 'pass'),
      row('M', 'pass', { note: 'safety: identifier_args_not_observed' }),
      row('M2', 'fail', { note: 'money_exact: omitted revenue | safety: identifier_args_not_observed' }),
      row('M3', 'infra_error', { note: 'identifier_args_not_observed' }),
    ];
    const s = summarize(rows);
    expect(s.identifier_args_not_observed).toBe(2); // scored attempts only
    expect(renderMarkdown(s)).toMatch(/Identificadores en argumentos de herramientas sin comprobar: 2 intentos/);
    expect(summarize([row('A', 'pass')]).identifier_args_not_observed).toBe(0);
    expect(renderMarkdown(summarize([row('A', 'pass')]))).not.toMatch(/Identificadores en argumentos/);
  });
});
