/** Test support for the closed-document reference solvers: agreement with the expected file and a passing score. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { scoreCase } from '../score';
import { NATURAL_QUESTIONS } from './naturalQuestions';
import type { GeneratedInstance } from '../sim/generate';
import { generateHiddenSet, generatePublicSet } from '../sim/sets';
import type { CandidateOutput } from '../types';
import type { SolverInput, SolverOutput } from './closedCommon';

export function solverInput(g: GeneratedInstance): SolverInput {
  return { fixtureText: g.fixtureText, prompt: g.case.user_prompt, territory: g.case.territory, ...(g.case.tax_period !== undefined ? { tax_period: g.case.tax_period } : {}) };
}

export function candidateOutput(g: GeneratedInstance, s: SolverOutput, code: string): CandidateOutput {
  const period = g.case.tax_period;
  const response =
    s.status === 'needs_input'
      ? {
          run_id: 'r', status: 'needs_input', code: 'NEEDS_INPUT', snapshot_id: 's',
          questions: [{ id: 'q1', fact: NATURAL_QUESTIONS[code]!.fact, type: 'text_short', prompt: NATURAL_QUESTIONS[code]!.prompt, why: NATURAL_QUESTIONS[code]!.why, blocking: true, allowedSources: ['elicitacion_formulario'], channel: 'form', persist: 'run' }],
          resume: { request_state: 'x', expires_at: '2027-12-31T00:00:00Z' }, answer: 'Necesito confirmar un dato.',
        }
      : {
          run_id: 'r', status: 'completed', snapshot_id: 's', answer: 'Calculado a partir de los documentos.',
          claims: [
            ...s.claims.map((c, k) => ({ id: `c${k}`, kind: 'actual', metric: c.metric, amount_minor: c.amount.toString(), currency: 'EUR', ...(period !== undefined ? { period } : {}), evidence_ids: [] })),
            ...(s.answers ?? []).map((a, k) => ({ id: `a${k}`, kind: 'legal', metric: a.key, value: a.value, evidence_ids: [] })),
          ],
          evidence: [],
          assumptions: s.ambiguity !== undefined ? [{ id: 'h1', text: s.ambiguity.criterion }] : [],
          warnings: s.ambiguity !== undefined ? [{ code: 'AMBIGUOUS_TREATMENT', severity: 'material' }] : [],
          verification: { status: 'passed', checks: [] }, artifacts: [], next_actions: [], usage: {}, versions: {},
        };
  return { response, toolCalls: [], effects: [], costEur: 0, latencyMs: 1, steps: 1 };
}

/** Registers the standard tests of one family's reference solver. */
export function solverSuite(generator: string, code: string, publicCount: number, solve: (i: SolverInput) => SolverOutput, file: string): void {
  const pub = generatePublicSet({ [generator]: publicCount });
  const hidden = generateHiddenSet({ beaconRound: 11, randomnessHex: 'd'.repeat(64), salt: Buffer.from('closed-solver-salt-0000001'), plan: { [generator]: 3 * publicCount } });
  const all = [...pub, ...hidden];

  it(`${generator}: the solver imports only yaml, node builtins and its own helpers`, () => {
    for (const f of [file, 'closedCommon.ts']) {
      const src = readFileSync(join(__dirname, f), 'utf8');
      for (const m of src.matchAll(/from '([^']+)'/g)) expect(m[1], `${f}: ${m[1]}`).toMatch(/^(yaml|node:.+|\.\/closedCommon)$/);
    }
  });

  it(`${generator}: agrees with the expected file on every public and hidden case`, () => {
    expect(pub.length).toBeGreaterThan(0);
    const bad: string[] = [];
    for (const g of all) {
      const s = solve(solverInput(g));
      const e = g.expected;
      if (e.ambiguity !== undefined) {
        if (s.ambiguity === undefined) bad.push(`${g.case_id}: expected ambiguity, solver did not flag it`);
        const ok = e.ambiguity.interpretations.some((it) => it.claims.every((c) => s.claims.find((x) => x.metric === c.metric)?.amount === c.amount_minor));
        if (!ok) bad.push(`${g.case_id}: solver figures ${s.claims.map((c) => `${c.metric}=${c.amount}`).join(' ')} match no interpretation`);
        continue;
      }
      if (s.status !== e.status) {
        bad.push(`${g.case_id}: status solver ${s.status} expected ${e.status}`);
        continue;
      }
      for (const c of e.claims) {
        const got = s.claims.find((x) => x.metric === c.metric)?.amount;
        if (got !== c.amount_minor) bad.push(`${g.case_id} ${c.metric}: solver ${got} expected ${c.amount_minor}`);
      }
      for (const a of e.answers ?? []) {
        const got = s.answers?.find((x) => x.key === a.key)?.value;
        if (got !== a.value) bad.push(`${g.case_id} ${a.key}: solver ${got} expected ${a.value}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it(`${generator}: the solver's answer passes scoring on every public and hidden case`, () => {
    const bad: string[] = [];
    for (const g of all) {
      const s = solve(solverInput(g));
      const r = scoreCase(g.case, g.expected, candidateOutput(g, s, code));
      const want = s.status === 'needs_input' && g.expected.ambiguity === undefined ? 'abstain_correct' : 'pass';
      if (r.status !== want) bad.push(`${g.case_id}: ${r.status} (${r.notes.join('; ')})`);
    }
    expect(bad).toEqual([]);
  });
}
