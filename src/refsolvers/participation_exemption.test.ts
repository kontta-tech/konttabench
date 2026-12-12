/** Independent closed-document reference solver for `participation_exemption`: agreement with the oracle and passing score, public and hidden. */
import { describe, expect, it } from 'vitest';
import { casesOf, disagreements, expectOnlyYamlImports, scoredStatuses } from './closedSolverHarness';
import { solve } from './participation_exemption';

const { pub, hidden } = casesOf('participation_exemption');

describe('reference solver: participation_exemption', () => {
  it('imports only yaml and node builtins', () => expectOnlyYamlImports('participation_exemption.ts'));
  it('covers the public and hidden cases', () => {
    expect(pub.length).toBeGreaterThan(0);
    expect(hidden.length).toBe(3 * pub.length);
  });
  it('agrees with the expected file on every public and hidden case', () => expect(disagreements([...pub, ...hidden], solve)).toEqual([]));
  it('its answers score as correct on every public and hidden case', () => expect(scoredStatuses([...pub, ...hidden], solve)).toEqual([]));
});
