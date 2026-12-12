import { describe } from 'vitest';
import { solve } from './profit_distribution';
import { solverSuite } from './closedHarness';

describe('reference solver: profit_distribution (DIV)', () => {
  solverSuite('profit_distribution', 'DIV', 1, solve, 'profit_distribution.ts');
});
