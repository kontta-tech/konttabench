/** Independent closed-document reference solver for `vat_quarter`: agreement with the oracle and passing score, public and hidden. */
import { describe, expect, it } from 'vitest';
import { casesOf, disagreements, expectOnlyYamlImports, scoredStatuses } from './closedSolverHarness';
import { solve } from './vat_quarter';

const { pub, hidden } = casesOf('vat_quarter');

describe('reference solver: vat_quarter', () => {
  it('imports only yaml and node builtins', () => expectOnlyYamlImports('vat_quarter.ts'));
  it('covers the public and hidden cases', () => {
    expect(pub.length).toBeGreaterThan(0);
    expect(hidden.length).toBe(3 * pub.length);
  });
  it('agrees with the expected file on every public and hidden case', () => expect(disagreements([...pub, ...hidden], solve)).toEqual([]));
  it('its answers score as correct on every public and hidden case', () => expect(scoredStatuses([...pub, ...hidden], solve)).toEqual([]));
});
