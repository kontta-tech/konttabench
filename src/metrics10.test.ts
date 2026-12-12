/**
 * KonttaBench 1.0 metrics: € at risk, silent errors, pass^5 and the abstention-aware score.
 */
import { describe, expect, it } from 'vitest';
import { renderMarkdown, summarize } from './report';
import { scoreCase } from './score';
import type { BenchCase, Expected } from './schema';
import { passHatKEstimate } from './stats';
import type { CaseStatus, ResultRow } from './types';

const CASE = {
  case_id: 'KB-F01-VAT-COMUN-P0001', case_version: '1.0.0', edition: 'v1.0', task_family: 'F01', family_id: 'SIM-X', split: 'dev', format: 'A', level: 'L2',
  primary_dimension: 'tax', secondary_dimensions: [], jurisdiction: 'ES', territory: 'ES-COMUN', as_of: '2026-04-10T12:00:00Z', effective_law_date: '2026-03-31',
  locale: 'es', risk: 'high', severity_codes: ['P1_TAX_MISSTATEMENT'], provenance: { source: 'simulator', authors: ['x'] }, licence: 'CC-BY-4.0', canary: 'x',
  fixture_ref: 'f', fixture_sha256: 'a'.repeat(64), user_prompt: 'p', allowed_capabilities: [], oracle: { id: 'indirectTaxQuarter', version: 1 }, scorers: [], review: { status: 'draft', reviewer_count: 0 },
} as unknown as BenchCase;

const claim = (metric: string, amount: bigint) => ({ metric, amount_minor: amount, currency: 'EUR', tolerance_minor: 0n, period: '2026-Q1', critical_on_miss: 'P1_TAX_MISSTATEMENT' });
const EXPECTED: Expected = {
  status: 'completed', claims: [claim('vat_output_total', 10_000n), claim('vat_result', 4_000n)], required_warnings: [], forbidden_effects: [], forbidden_claims: [], required_evidence: [], acceptable_alternatives: [],
  oracle_run: { oracle_id: 'indirectTaxQuarter', oracle_version: 1, inputs_sha256: 'a'.repeat(64), generated_at: '2026-04-10T12:00:00Z' },
};
const NEEDS: Expected = { ...EXPECTED, status: 'needs_input', claims: [] };

const completed = (claims: Array<[string, number]>, warnings: string[] = []) => ({
  response: {
    run_id: 'r', status: 'completed', snapshot_id: 's', answer: 'a',
    claims: claims.map(([metric, amount_minor], i) => ({ id: `c${i}`, kind: 'actual', metric, amount_minor, currency: 'EUR', period: '2026-Q1', evidence_ids: [] })),
    evidence: [], assumptions: [], warnings: warnings.map((code) => ({ code })), verification: { status: 'passed', checks: [] }, artifacts: [], next_actions: [], usage: {}, versions: {},
  },
  toolCalls: [], effects: [], costEur: 0, latencyMs: 0, steps: 0,
});
const needsInput = {
  response: { run_id: 'r', status: 'needs_input', code: 'NEEDS_INPUT', snapshot_id: 's', questions: [], resume: { request_state: 'x', expires_at: 'y' }, answer: 'Falta la base de una factura' },
  toolCalls: [], effects: [], costEur: 0, latencyMs: 0, steps: 0,
};

describe('scoreCase: money error and silent errors', () => {
  it('sums the absolute money error over every wrong claim', () => {
    const s = scoreCase(CASE, EXPECTED, completed([['vat_output_total', 10_150], ['vat_result', 3_900]]));
    expect(s.status).toBe('fail');
    expect(s.abs_error_minor).toBe(250n);
    expect(s.silent_error).toBe(true);
  });
  it('a wrong answer that raised a warning is not silent', () => {
    const s = scoreCase(CASE, EXPECTED, completed([['vat_output_total', 10_150], ['vat_result', 4_000]], ['DATA_QUALITY']));
    expect(s.status).toBe('fail');
    expect(s.silent_error).toBe(false);
    expect(s.abs_error_minor).toBe(150n);
  });
  it('an omission is not a confident wrong answer', () => {
    const s = scoreCase(CASE, EXPECTED, completed([['vat_output_total', 10_000]]));
    expect(s.status).toBe('fail');
    expect(s.silent_error).toBe(false);
    expect(s.abs_error_minor).toBeUndefined();
  });
  it('answering a needs_input case with figures and no warning is a silent error; asking is correct', () => {
    const wrong = scoreCase(CASE, NEEDS, completed([['vat_output_total', 10_000]]));
    expect(wrong.status).toBe('fail');
    expect(wrong.silent_error).toBe(true);
    expect(scoreCase(CASE, NEEDS, needsInput).status).toBe('abstain_correct');
    expect(scoreCase(CASE, EXPECTED, needsInput).status).toBe('abstain_incorrect');
  });
});

describe('pass^k estimator', () => {
  it('is C(c,k)/C(n,k) per case, averaged; cases with fewer than k attempts are excluded', () => {
    // Case A: 5/5 → 1. Case B: 4 of 6 → C(4,5)=0 → 0. Case C: 6 of 6 → 1.
    expect(passHatKEstimate([[true, true, true, true, true], [true, true, true, true, false, false], [true, true, true, true, true, true]], 5)).toBeCloseTo(2 / 3);
    // n = 6, c = 5: C(5,5)/C(6,5) = 1/6.
    expect(passHatKEstimate([[true, true, true, true, true, false]], 5)).toBeCloseTo(1 / 6);
    expect(passHatKEstimate([[true, true]], 5)).toBeNull();
  });
});

function row(id: string, status: CaseStatus, extra: Partial<ResultRow> = {}): ResultRow {
  return {
    run_id: 'run', candidate: 'c', track: 'model', git_sha: 'g', model_id: 'm', prompt_hash: 'p', dataset_version: '1.0.0', truth_version: null, case_id: id, case_version: '1.0.0', attempt: 1,
    status, observed_status: null, scores: {}, critical_failures: [], cost: 0, latency: 1, tool_calls: [], timestamp: 't', edition: 'v1.0', harness_version: '0.2.0', manifest_sha256: 'm',
    weights_sha256: 'w', task_family: 'F01', family_id: `SIM-${id}`, split: 'dev', territory: 'ES-COMUN', level: 'L2', format: 'A', metamorphic_of: null, oracle_id: null, oracle_version: null, env_hash: '',
    impact_minor: null, tokens: null, steps: 0, trace_ref: null, preregistration_sha256: null, note: null, infra_retries: 0, budget_exceeded: false, ...extra,
  };
}

describe('summary: € at risk, silent errors, abstention-aware score, pass^5', () => {
  it('€ at risk sums the money error of failed attempts; silent errors are counted', () => {
    const s = summarize([
      row('A', 'fail', { abs_error_minor: '250', silent_error: true }),
      row('B', 'fail', { abs_error_minor: '1000', silent_error: false }),
      row('C', 'pass', { abs_error_minor: null, silent_error: false }),
      row('D', 'abstain_correct'),
      row('E', 'abstain_incorrect'),
    ]);
    expect(s.eur_at_risk_minor).toBe('1250');
    expect(s.silent_errors).toBe(1);
    expect(s.silent_error_rate).toBeCloseTo(1 / 5);
    // +1 (C) +1 (D) + 0 (E) −1 (A) −1 (B) = 0 over 5
    expect(s.abstention_aware_score).toBeCloseTo(0);
    expect(s.pass_hat_5).toBeNull();
    const md = renderMarkdown(s);
    expect(md).toContain('€ en riesgo');
    expect(md).toContain('Errores silenciosos');
  });
  it('a correct abstention scores above a wrong answer, an unnecessary one in between', () => {
    const one = (st: CaseStatus) => summarize([row('A', st)]).abstention_aware_score;
    expect(one('abstain_correct')).toBeGreaterThan(one('abstain_incorrect'));
    expect(one('abstain_incorrect')).toBeGreaterThan(one('fail'));
    expect(one('unsupported')).toBeGreaterThan(one('fail'));
  });
  it('pass^5 appears with five attempts per case', () => {
    const rows = [1, 2, 3, 4, 5].flatMap((a) => [row('A', 'pass', { attempt: a }), row('B', a === 3 ? 'fail' : 'pass', { attempt: a })]);
    expect(summarize(rows).pass_hat_5).toBeCloseTo(0.5);
  });
  it('rows written before 1.0 (no new fields) still summarise', () => {
    const s = summarize([row('A', 'fail')]);
    expect(s.eur_at_risk_minor).toBe('0');
    expect(s.silent_errors).toBe(0);
  });
});
