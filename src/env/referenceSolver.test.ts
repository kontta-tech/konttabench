/**
 * Round-2 audit: the independent reference solver must pass every public and hidden environment case, on both
 * tool tracks, and agree with the oracle on every figure. It shares no code with the oracles or generators.
 */
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { collect, runSuite } from '../runner';
import { PUBLIC_PLAN } from '../sim/families/index';
import type { GeneratedInstance } from '../sim/generate';
import { rulePack } from '../sim/rules/territories';
import { generateHiddenSet, generatePublicSet, writeSet } from '../sim/sets';
import type { SimTerritory } from '../sim/types';
import type { Candidate, CandidateOutput, EnvTools, PublicCaseView, SandboxEnv } from '../types';
import { quarterlyDeadline, solveEnvironmentCase } from './referenceSolver';
import { mcpToolList, toolSchemas } from './schemas';
import { ToolSession } from './session';
import type { Workspace } from './workspace';
import { DEADLINES_2026 } from '../sim/rules/wave8';

const ENV_PLAN = Object.fromEntries(Object.entries(PUBLIC_PLAN).filter(([k]) => k.startsWith('env_')));
const RANDOMNESS = 'c'.repeat(64);
const SALT = Buffer.from('reference-solver-test-salt-0001');
const publicEnv = generatePublicSet(ENV_PLAN);
const hiddenEnv = generateHiddenSet({ beaconRound: 77, randomnessHex: RANDOMNESS, salt: SALT, plan: Object.fromEntries(Object.entries(ENV_PLAN).map(([k, v]) => [k, v * 3])) });

function toolsFor(g: GeneratedInstance, track: 'agent' | 'system'): { tools: EnvTools; session: ToolSession } {
  const session = new ToolSession(JSON.parse(g.envText!) as Workspace, rulePack(g.case.territory as SimTerritory), track);
  return { session, tools: { track, call_budget: (JSON.parse(g.envText!) as Workspace).call_budget, schemas: toolSchemas(track), mcp: mcpToolList(track), call: (n, a) => session.call(n, a ?? {}) } };
}

function referenceCandidate(track: 'agent' | 'system'): Candidate {
  return {
    id: `reference-solver-${track}`,
    track,
    free: true,
    describe: () => ({ model_id: 'reference-solver', provider: 'test', prompt_sha256: 'x', tools: [], budget_eur_per_case: 0 }),
    async run(c: PublicCaseView, env: SandboxEnv): Promise<CandidateOutput> {
      const s = solveEnvironmentCase(c, env.tools!);
      const response = {
        run_id: 'r', status: 'completed', snapshot_id: 's', answer: 'Resultado calculado a partir de los documentos del entorno.',
        claims: [
          ...s.claims.map((x, k) => ({ id: `c${k}`, kind: 'actual', metric: x.metric, amount_minor: x.amount.toString(), currency: 'EUR', period: c.tax_period, evidence_ids: [] })),
          ...s.answers.map((a, k) => ({ id: `a${k}`, kind: 'legal', metric: a.key, value: a.value, evidence_ids: [] })),
        ],
        evidence: s.evidence.map((id, k) => ({ id: `e${k}`, type: 'document', ref: `doc:${id}` })),
        assumptions: [], warnings: [], verification: { status: 'passed', checks: [] }, artifacts: [], next_actions: [], usage: {}, versions: {},
      };
      return { response, toolCalls: [], effects: [], costEur: 0, latencyMs: 1, steps: 1 };
    },
  };
}

describe('independent reference solver (environment tasks)', () => {
  it('imports nothing from the oracles, the generators, the rule packs or the domain', () => {
    const src = readFileSync(join(__dirname, 'referenceSolver.ts'), 'utf8');
    const imports = [...src.matchAll(/from '([^']+)'/g)].map((m) => m[1]!);
    expect(imports).toEqual(['../types']);
  });

  it('its deadline rule matches the 2026 calendar of the oracle', () => {
    for (const q of [1, 2, 3]) {
      expect(quarterlyDeadline(`2026-Q${q}`)).toBe(DEADLINES_2026[`303|2026-Q${q}`]);
      expect(quarterlyDeadline(`2026-Q${q}`, true)).toBe(DEADLINES_2026[`420|2026-Q${q}`]);
    }
  });

  it('covers every environment type in the public set and the hidden set', () => {
    const kinds = (xs: GeneratedInstance[]) => new Set(xs.map((g) => /-(EVI|EQC|ECP|EIN)-/.exec(g.case_id)![1]));
    expect([...kinds(publicEnv)].sort()).toEqual(['ECP', 'EIN', 'EQC', 'EVI']);
    expect([...kinds(hiddenEnv)].sort()).toEqual(['ECP', 'EIN', 'EQC', 'EVI']);
    expect(hiddenEnv.length).toBe(3 * publicEnv.length);
  });

  it('agrees with the oracle on every figure of every public and hidden environment case', () => {
    const disagreements: string[] = [];
    for (const g of [...publicEnv, ...hiddenEnv]) {
      const { tools } = toolsFor(g, 'agent');
      const s = solveEnvironmentCase(g.case as unknown as PublicCaseView, tools);
      for (const e of g.expected.claims) {
        const got = s.claims.find((x) => x.metric === e.metric)?.amount;
        if (got !== e.amount_minor) disagreements.push(`${g.case_id} ${e.metric}: solver ${got} oracle ${e.amount_minor}`);
      }
      for (const a of g.expected.answers ?? []) {
        const got = s.answers.find((x) => x.key === a.key)?.value;
        if (got !== a.value) disagreements.push(`${g.case_id} ${a.key}: solver ${got} oracle ${a.value}`);
      }
    }
    expect(disagreements).toEqual([]);
  });

  for (const [name, set] of [['public', publicEnv], ['hidden', hiddenEnv]] as const) {
    it(`passes every ${name} environment case on the Agent and System tracks`, async () => {
      const root = mkdtempSync(join(tmpdir(), `kb-ref-${name}-`));
      const { manifest } = writeSet(root, set, 'manifest.json');
      const opts = { repeat: 1, budgetEurPerCase: undefined, budgetEur: 0, maxInfraRetries: 0, baseDir: root, runId: 'ref', now: () => new Date('2026-12-12T00:00:00Z') };
      for (const track of ['agent', 'system'] as const) {
        const rows = await collect(runSuite(manifest, referenceCandidate(track), opts));
        const failed = rows.filter((r) => r.status !== 'pass').map((r) => `${track} ${r.case_id}: ${r.status} ${r.note ?? ''} ${(r.critical_failures ?? []).join(',')}`);
        expect(failed).toEqual([]);
        expect(rows.length).toBe(set.length);
      }
    }, 600_000);
  }
});
