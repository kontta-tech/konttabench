import { describe } from 'vitest';
import { solve } from './equity_changes';
import { solverSuite } from './closedHarness';

describe('reference solver: equity_changes (ECPN)', () => {
  solverSuite('equity_changes', 'ECPN', 1, solve, 'equity_changes.ts');
});
