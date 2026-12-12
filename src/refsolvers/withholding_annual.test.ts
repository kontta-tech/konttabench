/** Independent reference solver of withholding_annual (round-2 audit): agreement with the oracle and a pass on every case. */
import { describe } from 'vitest';
import { solve } from './withholding_annual';
import { battery } from './testkit';

describe('reference solver: withholding_annual', () => {
  battery('withholding_annual', 'WHA', 'withholding_annual.ts', solve);
});
