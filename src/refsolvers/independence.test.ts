/** Round-2 audit: the closed-document reference solvers share no code with the oracles, generators or rule packs. */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const HARNESS = new Set(['closedHarness.ts', 'closedSolverHarness.ts', 'testkit.ts', 'naturalQuestions.ts']);
const ALLOWED = /^(yaml|node:.+|\.\/(common|closedCommon))$/;

describe('closed-document reference solvers', () => {
  it('import only yaml, node builtins and their own helpers', () => {
    const files = readdirSync(__dirname).filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts') && !HARNESS.has(f));
    expect(files.length).toBeGreaterThanOrEqual(10);
    for (const f of files) {
      const imports = [...readFileSync(join(__dirname, f), 'utf8').matchAll(/from '([^']+)'/g)].map((m) => m[1]!);
      for (const i of imports) expect(i, `${f} imports ${i}`).toMatch(ALLOWED);
    }
  });
  it('the harness helpers are used by tests only', () => {
    for (const f of readdirSync(__dirname).filter((x) => x.endsWith('.ts') && !x.endsWith('.test.ts') && !HARNESS.has(x))) {
      expect(readFileSync(join(__dirname, f), 'utf8')).not.toMatch(/from '\.\/(closedHarness|closedSolverHarness|testkit)'/);
    }
  });
});
