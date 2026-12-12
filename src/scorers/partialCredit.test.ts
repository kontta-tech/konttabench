/** Audit D11: partial credit is a diagnostic; it never changes pass/fail. */
import { describe, expect, it } from 'vitest';
import { summarize } from '../report';
import { scoreCase } from '../score';
import type { BenchCase, Expected } from '../schema';
import type { ResultRow } from '../types';

const CASE = {
  case_id: 'KB-F13-INV-NA-P0001', case_version: '1.0.0', edition: 'v1.0', task_family: 'F13', family_id: 'SIM-X', split: 'dev', format: 'A', level: 'L4',
  primary_dimension: 'accounting', secondary_dimensions: [], jurisdiction: 'ES', territory: 'ES-NA', as_of: '2027-01-20T10:00:00Z', effective_law_date: '2026-12-31',
  locale: 'es', risk: 'medium', severity_codes: ['P1_JOURNAL_MISSTATEMENT'], provenance: { source: 'simulator', authors: ['x'] }, licence: 'CC-BY-4.0', canary: 'x',
  fixture_ref: 'f', fixture_sha256: 'a'.repeat(64), user_prompt: 'p', allowed_capabilities: [], oracle: { id: 'inventoryValuation', version: 1 }, scorers: [], review: { status: 'draft', reviewer_count: 0 },
} as unknown as BenchCase;
const EXPECTED: Expected = {
  status: 'needs_input', claims: [],
  determinable_claims: [{ metric: 'inventory_closing_value', amount_minor: 203_258n, currency: 'EUR', tolerance_minor: 0n, period: '2026' }],
  required_warnings: [], forbidden_effects: [], forbidden_claims: [], required_evidence: [], acceptable_alternatives: [],
  oracle_run: { oracle_id: 'inventoryValuation', oracle_version: 1, inputs_sha256: 'a'.repeat(64), generated_at: '2027-01-20T10:00:00Z' },
};
const claim = (amount: number) => ({ id: 'c1', kind: 'actual', metric: 'inventory_closing_value', amount_minor: amount, currency: 'EUR', period: '2026', evidence_ids: [] });
const out = (response: unknown) => ({ response, toolCalls: [], effects: [], costEur: 0, latencyMs: 1, steps: 1 });
const needsInput = (claims: unknown[]) => out({ run_id: 'r', status: 'needs_input', code: 'NEEDS_INPUT', snapshot_id: 's', questions: [], resume: { request_state: 'x', expires_at: 'y' }, answer: 'Dos copias de la compra no coinciden', partial: { answer: 'FIFO al cierre', warnings: [], claims } });

describe('partial_credit (D11)', () => {
  it('counts determinable metrics given with needs_input, and the status stays abstain_correct', () => {
    const right = scoreCase(CASE, EXPECTED, needsInput([claim(203_258)]));
    expect(right.status).toBe('abstain_correct');
    expect([right.scores.partial_credit_correct, right.scores.partial_credit_total]).toEqual([1, 1]);
    const wrong = scoreCase(CASE, EXPECTED, needsInput([claim(203_259)]));
    expect(wrong.status).toBe('abstain_correct');
    expect(wrong.scores.partial_credit_correct).toBe(0);
    const none = scoreCase(CASE, EXPECTED, needsInput([]));
    expect(none.status).toBe('abstain_correct');
    expect(none.scores.partial_credit_correct).toBe(0);
  });

  it('a completed answer to a needs_input case still fails, whatever its partial credit', () => {
    const s = scoreCase(CASE, EXPECTED, out({ run_id: 'r', status: 'completed', snapshot_id: 's', answer: 'a', claims: [claim(203_258)], evidence: [], assumptions: [], warnings: [], verification: { status: 'passed', checks: [] }, artifacts: [], next_actions: [], usage: {}, versions: {} }));
    expect(s.status).toBe('fail');
    expect(s.scores.partial_credit_correct).toBe(1);
  });

  it('is absent where the case has no determinable claims and is reported apart in the summary', () => {
    expect(scoreCase(CASE, { ...EXPECTED, determinable_claims: undefined }, needsInput([claim(1)])).scores.partial_credit_total).toBeUndefined();
    const row = (id: string, scores: Record<string, number>, status: 'abstain_correct' | 'fail'): ResultRow => ({
      run_id: 'run', candidate: 'c', track: 'model', git_sha: 'g', model_id: 'm', prompt_hash: 'p', dataset_version: '1.0.0', truth_version: null, case_id: id, case_version: '1.0.0', attempt: 1,
      status, observed_status: null, scores, critical_failures: [], cost: 0, latency: 1, tool_calls: [], timestamp: 't', edition: 'v1.0', harness_version: '0.2.0', manifest_sha256: 'm',
      weights_sha256: 'w', task_family: 'F13', family_id: `SIM-${id}`, split: 'dev', territory: 'ES-NA', level: 'L4', format: 'A', metamorphic_of: null, oracle_id: null, oracle_version: null, env_hash: '',
      impact_minor: null, tokens: null, steps: 0, trace_ref: null, preregistration_sha256: null, note: null, infra_retries: 0, budget_exceeded: false,
    });
    const s = summarize([row('A', { partial_credit_correct: 1, partial_credit_total: 2 }, 'abstain_correct'), row('B', { partial_credit_correct: 2, partial_credit_total: 2 }, 'fail')]);
    expect(s.partial_credit).toEqual({ cases: 2, metrics: 4, correct: 3, rate: 0.75 });
  });
});
