/** Independent reference solver of loan_amortised_cost (round-2 audit): agreement with the oracle and a pass on every case. */
import { describe } from 'vitest';
import { solve } from './loan_amortised_cost';
import { battery } from './testkit';

describe('reference solver: loan_amortised_cost', () => {
  battery('loan_amortised_cost', 'LAC', 'loan_amortised_cost.ts', solve);
});
