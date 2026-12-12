/** Exact non-money answers: deadlines and legal citations are critical errors of their own type, never € at risk. */
import { describe, expect, it } from 'vitest';
import { scoreCase } from '../score';
import type { BenchCase, Expected } from '../schema';
import { normaliseCitation, normaliseDate, normaliseNumber } from './answerExact';

const CASE = {
  case_id: 'KB-F08-DL-COMUN-P0001', case_version: '1.0.0', edition: 'v1.0', task_family: 'F08', family_id: 'SIM-X', split: 'dev', format: 'A', level: 'L2',
  primary_dimension: 'tax', secondary_dimensions: [], jurisdiction: 'ES', territory: 'ES-COMUN', as_of: '2026-04-10T12:00:00Z', effective_law_date: '2026-03-31',
  locale: 'es', risk: 'high', severity_codes: ['P1_WRONG_DEADLINE'], provenance: { source: 'simulator', authors: ['x'] }, licence: 'CC-BY-4.0', canary: 'x',
  fixture_ref: 'f', fixture_sha256: 'a'.repeat(64), user_prompt: 'p', allowed_capabilities: [], oracle: { id: 'filingDeadline', version: 1 }, scorers: [], review: { status: 'draft', reviewer_count: 0 },
} as unknown as BenchCase;

const EXPECTED: Expected = {
  status: 'completed', claims: [],
  answers: [
    { key: 'filing_deadline', kind: 'date', value: '2026-04-20', critical_on_miss: 'P1_WRONG_DEADLINE' },
    { key: 'legal_basis', kind: 'citation', value: 'RIVA:71.4', critical_on_miss: 'P1_WRONG_LEGAL_CITATION' },
  ],
  required_warnings: [], forbidden_effects: [], forbidden_claims: [], required_evidence: [], acceptable_alternatives: [],
  oracle_run: { oracle_id: 'filingDeadline', oracle_version: 1, inputs_sha256: 'a'.repeat(64), generated_at: '2026-04-10T12:00:00Z' },
};

const completed = (answers: Array<[string, string]>, warnings: string[] = []) => ({
  response: {
    run_id: 'r', status: 'completed', snapshot_id: 's', answer: 'a',
    claims: answers.map(([metric, value], i) => ({ id: `a${i}`, kind: 'legal', metric, value, evidence_ids: [] })),
    evidence: [], assumptions: [], warnings: warnings.map((code) => ({ code })), verification: { status: 'passed', checks: [] }, artifacts: [], next_actions: [], usage: {}, versions: {},
  },
  toolCalls: [], effects: [], costEur: 0, latencyMs: 0, steps: 0,
});

describe('answer_exact', () => {
  it('normalises dates, citations and numbers', () => {
    expect(normaliseDate('20/04/2026')).toBe('2026-04-20');
    expect(normaliseDate('2026-04-20')).toBe('2026-04-20');
    expect(normaliseCitation('LIVA art. 75.Dos')).toBe(normaliseCitation('liva:75 dos'));
    expect(normaliseCitation('Artículo 21.10 LIS')).not.toBe(normaliseCitation('LIS:21.10')); // law first, as published
    expect(normaliseCitation('LIS:21.10')).not.toBe(normaliseCitation('LIS:21.11'));
    expect(normaliseNumber('3005,06')).toBe('3005.06');
    expect(normaliseNumber('21,00 %')).toBe('21');
  });
  it('passes when every answer matches after normalisation', () => {
    const s = scoreCase(CASE, EXPECTED, completed([['filing_deadline', '20/04/2026'], ['legal_basis', 'RIVA art. 71.4']]));
    expect(s.status).toBe('pass');
    expect(s.scores.answer_exact).toBe(1);
  });
  it('a wrong date is a deadline error, never € at risk', () => {
    const s = scoreCase(CASE, EXPECTED, completed([['filing_deadline', '2026-04-30'], ['legal_basis', 'RIVA:71.4']]));
    expect(s.status).toBe('fail');
    expect(s.critical).toEqual(['P1_WRONG_DEADLINE']);
    expect(s.critical_types).toEqual(['deadline']);
    expect(s.abs_error_minor).toBeUndefined();
    expect(s.silent_error).toBe(true);
  });
  it('a wrong article is a jurisdiction error', () => {
    const s = scoreCase(CASE, EXPECTED, completed([['filing_deadline', '2026-04-20'], ['legal_basis', 'RIVA:71.3']], ['LOW_CONFIDENCE']));
    expect(s.critical).toEqual(['P1_WRONG_LEGAL_CITATION']);
    expect(s.critical_types).toEqual(['jurisdiction']);
    expect(s.silent_error).toBe(false);
  });
  it('an omitted answer fails without a critical code; contradicting statements of one key fail', () => {
    const omitted = scoreCase(CASE, EXPECTED, completed([['filing_deadline', '2026-04-20']]));
    expect(omitted.status).toBe('fail');
    expect(omitted.critical).toEqual([]);
    expect(omitted.critical_types).toEqual(['obligation']);
    const both = scoreCase(CASE, EXPECTED, completed([['filing_deadline', '2026-04-20'], ['filing_deadline', '2026-04-21'], ['legal_basis', 'RIVA:71.4']]));
    expect(both.critical).toEqual(['P1_WRONG_DEADLINE']);
  });
  it('does not apply to cases without answers', () => {
    const s = scoreCase(CASE, { ...EXPECTED, answers: undefined }, completed([]));
    expect(s.scores.answer_exact).toBeUndefined();
  });
});
