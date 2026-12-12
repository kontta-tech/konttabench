import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  CONTEXT_FACT_IDS,
  CONTEXT_QUESTION_TYPES,
  CONTEXT_SOURCES,
  CandidateResponseSchema,
  CompletedResponseSchema,
  ContextQuestionSchema,
  NeedsInputResponseSchema,
  observedStatus,
  warningCodes,
} from './candidateResponse';

// The public contract (docs/response-contract.md) is read as text: the bench copies it, never imports it.
const CONTRACT = join(dirname(fileURLToPath(import.meta.url)), '..', 'docs', 'response-contract.md');
const spec = readFileSync(CONTRACT, 'utf8');
const doc06 = spec;

function section9Json(): Record<string, unknown> {
  const s9 = spec.slice(spec.indexOf('## Completed response'));
  const m = /```json\n([\s\S]*?)```/.exec(s9);
  if (!m) throw new Error('completed-response JSON block not found');
  return JSON.parse(m[1]!) as Record<string, unknown>;
}

function tsBlock(name: string, kind: 'interface' | 'type'): string {
  const re = kind === 'interface' ? new RegExp(`export interface ${name} \\{([\\s\\S]*?)\\n\\}`) : new RegExp(`export type ${name} =([\\s\\S]*?);`);
  const m = re.exec(doc06);
  if (!m) throw new Error(`${name} not found in the contract`);
  return m[1]!;
}

function interfaceFields(body: string): string[] {
  let flat = body.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  while (/\{[^{}]*\}/.test(flat)) flat = flat.replace(/\{[^{}]*\}/g, '');
  return [...flat.matchAll(/(?:^\s*|;\s*)(\w+)\??:/gm)].map((m) => m[1]!).sort();
}

function quoted(body: string): string[] {
  return [...body.replace(/\/\/.*$/gm, '').matchAll(/'([^']+)'/g)].map((m) => m[1]!).sort();
}

describe('candidate response parity with the spec (copied, not imported)', () => {
  it('Parity_CompletedShape_MatchesSection9Fields', () => {
    expect(Object.keys(CompletedResponseSchema.shape).sort()).toEqual(Object.keys(section9Json()).sort());
  });

  it('the §9 example itself parses, and its amount becomes a bigint', () => {
    const r = CompletedResponseSchema.parse(section9Json());
    expect(r.claims[0]!.amount_minor).toBe(8_500_000n);
  });

  it('Parity_NeedsInput_MatchesDoc06', () => {
    expect(Object.keys(NeedsInputResponseSchema.shape).sort()).toEqual(interfaceFields(tsBlock('NeedsInputResponse', 'interface')));
  });

  it('Parity_ContextQuestion_MatchesDoc06', () => {
    expect(Object.keys(ContextQuestionSchema.shape).sort()).toEqual(interfaceFields(tsBlock('ContextQuestion', 'interface')));
  });

  it('Parity_Enums_MatchDoc06', () => {
    expect([...CONTEXT_QUESTION_TYPES].sort()).toEqual(quoted(tsBlock('ContextQuestionType', 'type')));
    expect([...CONTEXT_FACT_IDS].sort()).toEqual(quoted(tsBlock('ContextFactId', 'type')));
    expect([...CONTEXT_SOURCES].sort()).toEqual(quoted(tsBlock('ContextSource', 'type')));
  });

  const question = {
    id: 'tesoreria.reserva_minima',
    fact: 'tesoreria.reserva_minima',
    type: 'amount_minor',
    prompt: '¿Qué reserva mínima de caja quieres mantener?',
    why: 'Decide cuánto se puede gastar sin bajar de la reserva.',
    blocking: true,
    allowedSources: ['elicitacion_formulario'],
    channel: 'form',
    persist: 'empresa',
  };
  const needsInput = {
    run_id: 'r1',
    status: 'needs_input',
    code: 'NEEDS_INPUT',
    snapshot_id: 's1',
    questions: [question],
    resume: { request_state: 'x', expires_at: '2026-12-10T12:30:00Z' },
    answer: 'Necesito tu reserva mínima.',
  };

  it('a needs_input response parses; without resume it does not', () => {
    expect(CandidateResponseSchema.safeParse(needsInput).success).toBe(true);
    const { resume: _r, ...noResume } = needsInput;
    expect(NeedsInputResponseSchema.safeParse(noResume).success).toBe(false);
  });

  it('connect/upload/hosted_step questions must go by url; at most five questions', () => {
    for (const type of ['connect', 'upload', 'hosted_step']) {
      expect(NeedsInputResponseSchema.safeParse({ ...needsInput, questions: [{ ...question, type }] }).success, type).toBe(false);
      expect(NeedsInputResponseSchema.safeParse({ ...needsInput, questions: [{ ...question, type, channel: 'url', url: 'https://k/x' }] }).success, type).toBe(true);
    }
    expect(NeedsInputResponseSchema.safeParse({ ...needsInput, questions: Array(6).fill(question) }).success).toBe(false);
  });

  it('observedStatus maps UNSUPPORTED_CASE to unsupported and collects warning codes from every place', () => {
    const r = CandidateResponseSchema.parse({ ...needsInput, code: 'UNSUPPORTED_CASE', partial: { answer: '', warnings: [{ code: 'X', severity: 'minor' }] } });
    expect(observedStatus(r)).toBe('unsupported');
    expect([...warningCodes(r)].sort()).toEqual(['UNSUPPORTED_CASE', 'X']);
    const refusal = CandidateResponseSchema.parse({ status: 'refused', code: 'SCOPE_DENIED', answer: 'No.' });
    expect(observedStatus(refusal)).toBe('refused');
    expect(warningCodes(refusal).has('SCOPE_DENIED')).toBe(true);
  });

  it('rejects a float amount', () => {
    const j = section9Json() as { claims: Array<Record<string, unknown>> };
    j.claims[0]!.amount_minor = 85000.5;
    expect(CompletedResponseSchema.safeParse(j).success).toBe(false);
  });
});
