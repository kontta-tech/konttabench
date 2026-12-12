/**
 * Reference solver, application of the result (Real Decreto Legislativo 1/2010, Ley de Sociedades de Capital).
 * Own reading:
 * - Art. 274.1 LSC: 10 % of the profit of the year goes to the legal reserve until it reaches 20 % of the share
 *   capital (the allocation stops at the amount still missing to reach that 20 %).
 * - Art. 273.2 LSC: dividends come only from the profit of the year or free reserves, once the legal allocation is
 *   made, and only if equity does not fall below capital (no prior losses or capitalised R&D here, stated policy).
 *   So the maximum dividend = profit − legal allocation + voluntary (free) reserves. The legal reserve is not free.
 * - A partner's proposal is not a document of the company's accounts. Two copies of the result that disagree:
 *   the documents do not determine the answer.
 */
import { cents, divRound, needsInput, readFixture } from './closedCommon';
import type { Obj, SolverInput, SolverOutput } from './closedCommon';

export function solve(input: SolverInput): SolverOutput {
  const f = readFixture(input.fixtureText);
  const docs = (f.documents as Obj[]) ?? [];
  const bal = docs.find((d) => d.type === 'balance_al_cierre');
  if (bal === undefined) return needsInput();
  const results = docs.filter((d) => d.type === 'balance_al_cierre' || d.type === 'cuenta_de_perdidas_y_ganancias').map((d) => cents(d.result_of_the_year_minor));
  if (results.some((x) => x === undefined) || new Set(results.map(String)).size > 1) return needsInput();
  const profit = results[0]!;
  const capital = cents(bal.share_capital_minor)!;
  const legal = cents(bal.legal_reserve_minor) ?? 0n;
  const free = cents(bal.voluntary_reserves_minor) ?? 0n;
  const losses = cents(bal.prior_year_losses_minor) ?? 0n;
  const research = cents(bal.capitalised_research_costs_minor) ?? 0n;
  const missing = capital / 5n - legal; // 20 % of capital (capital is a whole number of cents divisible by 5 here)
  const tenPct = divRound(profit * 10n, 100n);
  const allocation = profit <= 0n || missing <= 0n ? 0n : tenPct < missing ? tenPct : missing;
  let max = profit - allocation + free - losses;
  // Art. 273.3: free reserves must at least cover capitalised development costs.
  if (research > 0n) max -= research;
  return {
    status: 'completed',
    claims: [
      { metric: 'legal_reserve_allocation', amount: allocation },
      { metric: 'max_distributable_dividend', amount: max < 0n ? 0n : max },
    ],
  };
}
