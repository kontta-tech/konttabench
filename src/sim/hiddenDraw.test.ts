/**
 * Hidden draw at evaluation time (regression: «pick from empty list» on some beacon values after generator @15).
 * Several arbitrary randomness values and a dummy salt (never the real one), no network: every draw yields the full
 * 900 instances, a manifest that validates, and the independent reference solvers agree with the oracle on every
 * case they cover (closed-document solvers and the environment solver).
 */
import { createHash } from 'node:crypto';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { solveEnvironmentCase } from '../env/referenceSolver';
import { mcpToolList, toolSchemas } from '../env/schemas';
import { ToolSession } from '../env/session';
import type { Workspace } from '../env/workspace';
import { loadManifest, validateManifest } from '../manifest';
import { solve as citAdjustments } from '../refsolvers/cit_adjustments';
import { solve as equityChanges } from '../refsolvers/equity_changes';
import { solve as loanAmortisedCost } from '../refsolvers/loan_amortised_cost';
import { solve as ops347 } from '../refsolvers/ops347';
import { solve as participation } from '../refsolvers/participation_exemption';
import { solve as profitDistribution } from '../refsolvers/profit_distribution';
import { solve as vatQuarter } from '../refsolvers/vat_quarter';
import { solve as withholdingAnnual } from '../refsolvers/withholding_annual';
import type { PublicCaseView } from '../types';
import type { GeneratedInstance } from './generate';
import { rulePack } from './rules/territories';
import { generateHiddenSet, writeSet } from './sets';
import type { SimTerritory } from './types';

type Closed = (i: { fixtureText: string; prompt: string; territory: string; tax_period?: string }) => { status: string; claims: Array<{ metric: string; amount: bigint }>; answers?: Array<{ key: string; value: string }>; ambiguity?: unknown };
const CLOSED: Readonly<Record<string, Closed>> = {
  cit_adjustments: citAdjustments, equity_changes: equityChanges, loan_amortised_cost: loanAmortisedCost, ops347, participation_exemption: participation,
  profit_distribution: profitDistribution, vat_quarter: vatQuarter, withholding_annual: withholdingAnnual,
} as Record<string, Closed>;

// r7 and r11 (with the dummy salt «x»×32) hit the empty candidate pool of reverse_charge_construction before the fix.
const DRAWS = [
  ...['r7', 'r11'].map((x, k) => ({ round: 5_000_000 + k, hex: createHash('sha256').update(x).digest('hex'), salt: Buffer.from('x'.repeat(32)) })),
  ...['arbitrary-0', 'arbitrary-1'].map((x, k) => ({ round: 5_000_010 + k, hex: createHash('sha256').update(x).digest('hex'), salt: createHash('sha256').update(`dummy-salt-${x}`).digest() })),
];

function closedDisagreements(g: GeneratedInstance, solve: Closed): string[] {
  const s = solve({ fixtureText: g.fixtureText, prompt: g.case.user_prompt, territory: g.case.territory, ...(g.case.tax_period !== undefined ? { tax_period: g.case.tax_period } : {}) });
  const e = g.expected;
  if (e.ambiguity !== undefined) {
    const ok = e.ambiguity.interpretations.some((it) => it.claims.every((c) => s.claims.find((x) => x.metric === c.metric)?.amount === c.amount_minor));
    return ok ? [] : [`${g.case_id}: matches no interpretation`];
  }
  if (s.status !== e.status) return [`${g.case_id}: status ${s.status} vs ${e.status}`];
  return [
    ...e.claims.filter((c) => s.claims.find((x) => x.metric === c.metric)?.amount !== c.amount_minor).map((c) => `${g.case_id} ${c.metric}`),
    ...(e.answers ?? []).filter((a) => s.answers?.find((x) => x.key === a.key)?.value !== a.value).map((a) => `${g.case_id} ${a.key}`),
  ];
}

function envDisagreements(g: GeneratedInstance): string[] {
  const ws = JSON.parse(g.envText!) as Workspace;
  const session = new ToolSession(ws, rulePack(g.case.territory as SimTerritory), 'agent');
  const view = { case_id: g.case_id, territory: g.case.territory, tax_period: g.case.tax_period } as unknown as PublicCaseView;
  const s = solveEnvironmentCase(view, { track: 'agent', call_budget: ws.call_budget, schemas: toolSchemas('agent'), mcp: mcpToolList('agent'), call: (n, a) => session.call(n, a ?? {}) });
  return [
    ...g.expected.claims.filter((c) => s.claims.find((x) => x.metric === c.metric)?.amount !== c.amount_minor).map((c) => `${g.case_id} ${c.metric}`),
    ...(g.expected.answers ?? []).filter((a) => s.answers.find((x) => x.key === a.key)?.value !== a.value).map((a) => `${g.case_id} ${a.key}`),
  ];
}

describe('hidden draw for arbitrary beacon values', () => {
  it.each(DRAWS)('round $round: 900 instances, valid manifest, reference solvers agree with the oracle', ({ round, hex, salt }) => {
    const hidden = generateHiddenSet({ beaconRound: round, randomnessHex: hex, salt });
    expect(hidden).toHaveLength(900);
    const dir = mkdtempSync(join(tmpdir(), 'kb-hidden-draw-'));
    const { path } = writeSet(dir, hidden, 'manifest.json');
    expect(validateManifest(loadManifest(path), { baseDir: dir })).toEqual({ ok: true, errors: [] });
    const bad: string[] = [];
    let checked = 0;
    for (const g of hidden) {
      const solve = CLOSED[g.generator];
      if (solve !== undefined) {
        bad.push(...closedDisagreements(g, solve));
        checked++;
      } else if (g.envText !== undefined && g.expected.status === 'completed') {
        bad.push(...envDisagreements(g));
        checked++;
      }
    }
    expect(bad).toEqual([]);
    expect(checked).toBeGreaterThan(100);
  }, 300_000);
});
