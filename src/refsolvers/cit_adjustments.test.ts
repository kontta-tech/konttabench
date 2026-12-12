import { describe, expect, it } from 'vitest';
import { familyByGenerator } from '../sim/families/index';
import { generateInstance } from '../sim/generate';
import { publicSeed } from '../sim/seeds';
import type { SimTerritory } from '../sim/types';
import { solve } from './cit_adjustments';
import { solverInput, solverSuite } from './closedHarness';

describe('reference solver: cit_adjustments (ADJ)', () => {
  solverSuite('cit_adjustments', 'ADJ', 1, solve, 'cit_adjustments.ts');

  it('round-3 N5: related debtor in concurso is deductible only with the liquidation phase opened (LIS 13.1, 2.º)', () => {
    const spec = familyByGenerator('cit_adjustments');
    const seen = new Set<string>();
    const bad: string[] = [];
    for (const territory of ['ES-COMUN', 'ES-CN'] as SimTerritory[]) {
      for (let i = 1; i <= 120; i++) {
        const g = generateInstance({ spec, territory, seed: publicSeed('cit_adjustments-n5', territory, i), split: 'dev', index: i, seedOrigin: 'test', edition: 'v1.0', setDir: 'test', difficulty: (i % 5) + 1 });
        const m = g.mutations.find((x) => x.startsWith('related_debtor_in_'));
        if (m === undefined || g.expected.status !== 'completed' || g.expected.ambiguity !== undefined) continue;
        seen.add(m);
        const s = solve(solverInput(g));
        for (const e of g.expected.claims) if (s.claims.find((c) => c.metric === e.metric)?.amount !== e.amount_minor) bad.push(`${territory} ${i} ${m} ${e.metric}`);
      }
    }
    expect([...seen].sort()).toEqual(['related_debtor_in_concurso_no_liquidation', 'related_debtor_in_liquidation']);
    expect(bad).toEqual([]);
  });
});
