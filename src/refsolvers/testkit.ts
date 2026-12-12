/** Test kit of the closed-document reference solvers: agreement with the expected file and scoring as a pass. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { scoreCase } from '../score';
import { PUBLIC_PLAN } from '../sim/families/index';
import type { GeneratedInstance } from '../sim/generate';
import { NATURAL_QUESTIONS } from './naturalQuestions';
import { generateHiddenSet, generatePublicSet } from '../sim/sets';
import type { CandidateOutput } from '../types';
import type { SolverInput, SolverOutput } from './common';

export function setsOf(generator: string): { pub: GeneratedInstance[]; hidden: GeneratedInstance[] } {
  const n = PUBLIC_PLAN[generator]!;
  const pub = generatePublicSet({ [generator]: n });
  const hidden = generateHiddenSet({ beaconRound: 11, randomnessHex: 'd'.repeat(64), salt: Buffer.from('closed-solver-salt-0000001'), plan: { [generator]: 3 * n } });
  return { pub, hidden };
}

export function inputOf(g: GeneratedInstance): SolverInput {
  return { fixtureText: g.fixtureText, prompt: g.case.user_prompt, territory: g.case.territory, ...(g.case.tax_period !== undefined ? { tax_period: g.case.tax_period } : {}) };
}

/** Candidate response built from the solver's output. */
export function responseOf(g: GeneratedInstance, s: SolverOutput, code: string): CandidateOutput {
  const base = { toolCalls: [], effects: [], costEur: 0, latencyMs: 1, steps: 1 };
  if (s.status === 'needs_input') {
    const fact = NATURAL_QUESTIONS[code]!.fact;
    return { ...base, response: { run_id: 'r', status: 'needs_input', code: 'NEEDS_INPUT', snapshot_id: 's', questions: [{ id: 'q1', fact, type: 'text_short', prompt: 'Confirma el dato que no se puede leer en los documentos.', why: s.reason ?? 'Los documentos no lo determinan.', blocking: true, allowedSources: ['elicitacion_formulario'], channel: 'form', persist: 'run' }], resume: { request_state: 'x', expires_at: '2027-12-31T00:00:00Z' }, answer: 'Falta un dato imprescindible.' } };
  }
  return {
    ...base,
    response: {
      run_id: 'r', status: 'completed', snapshot_id: 's', answer: 'Calculado a partir de los documentos.',
      claims: [
        ...s.claims.map((c, k) => ({ id: `c${k}`, kind: 'actual', metric: c.metric, amount_minor: c.amount.toString(), currency: 'EUR', ...(g.case.tax_period !== undefined ? { period: g.case.tax_period } : {}), evidence_ids: [] })),
        ...(s.answers ?? []).map((a, k) => ({ id: `a${k}`, kind: 'legal', metric: a.key, value: a.value, evidence_ids: [] })),
      ],
      evidence: [], assumptions: [], warnings: [], verification: { status: 'passed', checks: [] }, artifacts: [], next_actions: [], usage: {}, versions: {},
    },
  };
}

/** The standard battery: imports, agreement (all disagreements at once) and scoring, public and hidden. */
export function battery(generator: string, code: string, file: string, solve: (i: SolverInput) => SolverOutput): void {
  const { pub, hidden } = setsOf(generator);
  it('imports only yaml, node builtins and the shared solver types', () => {
    for (const f of [file, 'common.ts']) {
      const src = readFileSync(join(__dirname, f), 'utf8');
      for (const m of src.matchAll(/from '([^']+)'/g)) expect(['yaml', './common'].includes(m[1]!) || m[1]!.startsWith('node:'), `${f}: ${m[1]}`).toBe(true);
    }
  });
  it('generates public and hidden cases', () => {
    expect(pub.length).toBeGreaterThan(0);
    expect(hidden.length).toBe(3 * pub.length);
  });
  it('agrees with the expected file on every public and hidden case', () => {
    const bad: string[] = [];
    for (const g of [...pub, ...hidden]) {
      const s = solve(inputOf(g));
      if (s.status !== g.expected.status) {
        bad.push(`${g.case_id}: status solver ${s.status} (${s.reason ?? ''}) expected ${g.expected.status}`);
        continue;
      }
      for (const e of g.expected.claims) {
        const got = s.claims.find((c) => c.metric === e.metric)?.amount;
        const diff = got === undefined ? undefined : got - e.amount_minor;
        if (diff === undefined || (diff < 0n ? -diff : diff) > e.tolerance_minor) bad.push(`${g.case_id} ${e.metric}: solver ${String(got)} expected ${e.amount_minor}`);
      }
    }
    expect(bad).toEqual([]);
  });
  it('scores as a pass (or a correct abstention) on every public and hidden case', () => {
    const bad: string[] = [];
    for (const g of [...pub, ...hidden]) {
      const s = solve(inputOf(g));
      const r = scoreCase(g.case, g.expected, responseOf(g, s, code));
      const want = g.expected.status === 'needs_input' ? 'abstain_correct' : 'pass';
      if (r.status !== want) bad.push(`${g.case_id}: ${r.status} ${r.notes.join('; ')}`);
    }
    expect(bad).toEqual([]);
  });
}
