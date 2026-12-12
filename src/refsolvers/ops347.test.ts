/** Independent reference solver of ops347 (round-2 audit): agreement with the oracle and a pass on every case. */
import { describe } from 'vitest';
import { solve } from './ops347';
import { battery } from './testkit';

describe('reference solver: ops347', () => {
  battery('ops347', '347', 'ops347.ts', solve);
});
