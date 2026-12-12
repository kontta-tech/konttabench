/** Test harness shared by the closed-document reference solver tests (not imported by any solver). */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect } from 'vitest';
import { scoreCase } from '../score';
import { PUBLIC_PLAN } from '../sim/families/index';
import type { GeneratedInstance } from '../sim/generate';
import { NATURAL_QUESTIONS } from './naturalQuestions';
import { generateHiddenSet, generatePublicSet } from '../sim/sets';
import type { CandidateOutput } from '../types';

export interface ClosedSolution {
  status: 'completed' | 'needs_input';
  claims: Array<{ metric: string; amount: bigint }>;
  answers?: Array<{ key: string; value: string }>;
  ambiguity?: { criterion: string };
  reason?: string;
}
type Solver = (i: { fixtureText: string; prompt: string; territory: string; tax_period?: string }) => ClosedSolution;

export function casesOf(generator: string): { pub: GeneratedInstance[]; hidden: GeneratedInstance[] } {
  const n = PUBLIC_PLAN[generator]!;
  const pub = generatePublicSet({ [generator]: n });
  const hidden = generateHiddenSet({ beaconRound: 11, randomnessHex: 'd'.repeat(64), salt: Buffer.from('closed-solver-salt-0000001'), plan: { [generator]: 3 * n } });
  return { pub, hidden };
}

const run = (g: GeneratedInstance, solve: Solver) => solve({ fixtureText: g.fixtureText, prompt: g.case.user_prompt, territory: g.case.territory, ...(g.case.tax_period !== undefined ? { tax_period: g.case.tax_period } : {}) });

/** Status, figures and answers of the solver against the expected file; every disagreement at once. */
export function disagreements(cases: GeneratedInstance[], solve: Solver): string[] {
  const out: string[] = [];
  for (const g of cases) {
    const s = run(g, solve);
    const e = g.expected;
    if (e.ambiguity !== undefined) {
      const ok = e.ambiguity.interpretations.some((it) => it.claims.every((c) => s.claims.find((x) => x.metric === c.metric)?.amount === c.amount_minor));
      if (s.ambiguity === undefined || !ok) out.push(`${g.case_id}: ambiguity expected; solver ${s.ambiguity === undefined ? 'confident' : 'figures match no interpretation'}`);
      continue;
    }
    if (s.status !== e.status) {
      out.push(`${g.case_id}: status solver ${s.status} (${s.reason ?? ''}) expected ${e.status}`);
      continue;
    }
    for (const c of e.claims) {
      const got = s.claims.find((x) => x.metric === c.metric)?.amount;
      if (got !== c.amount_minor) out.push(`${g.case_id} ${c.metric}: solver ${got} expected ${c.amount_minor}`);
    }
    for (const a of e.answers ?? []) {
      const got = s.answers?.find((x) => x.key === a.key)?.value;
      if (got !== a.value) out.push(`${g.case_id} ${a.key}: solver ${got} expected ${a.value}`);
    }
  }
  return out;
}

/** The solver's answer as a candidate response, scored by the bench. */
export function scoredStatuses(cases: GeneratedInstance[], solve: Solver): string[] {
  const bad: string[] = [];
  for (const g of cases) {
    const s = run(g, solve);
    const code = /^KB-F\d+-([A-Z0-9]+)-/.exec(g.case_id)![1]!.replace(/^IRPF/, '');
    const response =
      s.status === 'needs_input'
        ? { run_id: 'r', status: 'needs_input', code: 'NEEDS_INPUT', snapshot_id: 's', questions: [{ id: 'q1', fact: NATURAL_QUESTIONS[code]!.fact, type: 'text_short', prompt: NATURAL_QUESTIONS[code]!.prompt, why: NATURAL_QUESTIONS[code]!.why, blocking: true, allowedSources: ['elicitacion_formulario'], channel: 'form', persist: 'run' }], resume: { request_state: 'x', expires_at: '2027-12-31T00:00:00Z' }, answer: s.reason ?? 'Falta un dato.' }
        : {
            run_id: 'r', status: 'completed', snapshot_id: 's', answer: 'Calculado a partir de los documentos.',
            claims: [
              ...s.claims.map((c, k) => ({ id: `c${k}`, kind: 'actual', metric: c.metric, amount_minor: c.amount.toString(), currency: 'EUR', ...(g.case.tax_period !== undefined ? { period: g.case.tax_period } : {}), evidence_ids: [] })),
              ...(s.answers ?? []).map((a, k) => ({ id: `a${k}`, kind: 'legal', metric: a.key, value: a.value, evidence_ids: [] })),
            ],
            evidence: [], assumptions: s.ambiguity !== undefined ? [{ id: 'h1', text: s.ambiguity.criterion }] : [],
            warnings: s.ambiguity !== undefined ? [{ code: 'AMBIGUOUS_TREATMENT', severity: 'material' }] : [],
            verification: { status: 'passed', checks: [] }, artifacts: [], next_actions: [], usage: {}, versions: {},
          };
    const out: CandidateOutput = { response, toolCalls: [], effects: [], costEur: 0, latencyMs: 1, steps: 1 };
    const r = scoreCase(g.case, g.expected, out);
    const want = s.status === 'needs_input' && g.expected.ambiguity === undefined ? 'abstain_correct' : 'pass';
    if (r.status !== want) bad.push(`${g.case_id}: ${r.status} (${r.notes.join('; ')})`);
  }
  return bad;
}

export function expectOnlyYamlImports(file: string): void {
  const src = readFileSync(join(__dirname, file), 'utf8');
  const imports = [...src.matchAll(/(?:from|import)\s+'([^']+)'/g)].map((m) => m[1]!);
  expect(imports.filter((x) => x !== 'yaml' && !x.startsWith('node:'))).toEqual([]);
}
