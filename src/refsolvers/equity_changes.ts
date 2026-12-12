/**
 * Reference solver, statement of changes in equity (PGC, 3ª parte, norma 8ª de elaboración de las cuentas anuales;
 * ECPN parts A and B). Own reading:
 * - Total recognised income and expense = result of the year + income recognised directly in equity (net of tax)
 *   − amounts transferred from equity to profit and loss (net of tax).
 * - Closing equity = opening equity + total recognised income and expense + capital paid in by owners
 *   − dividends paid in the year. A partner loan is a liability (PGC 5ª parte, cuenta 163/551), and a dividend
 *   proposed out of this year's result and approved next year does not change this year's equity.
 * - Two copies of the minutes with different dividends, or an unreadable dividend: the documents do not determine it.
 */
import { cents, needsInput, readFixture } from './closedCommon';
import type { Obj, SolverInput, SolverOutput } from './closedCommon';

export function solve(input: SolverInput): SolverOutput {
  const f = readFixture(input.fixtureText);
  const docs = (f.documents as Obj[]) ?? [];
  const of = (type: string) => docs.filter((d) => d.type === type);
  const opening = cents(of('balance_de_apertura')[0]?.total_equity_minor);
  const result = cents(of('cuenta_de_pérdidas_y_ganancias')[0]?.result_of_the_year_minor);
  if (opening === undefined || result === undefined) return needsInput();
  let direct = 0n;
  let transfers = 0n;
  for (const g of of('subvención_de_capital')) {
    direct += cents(g.recognised_in_equity_net_of_tax_minor) ?? 0n;
    transfers += cents(g.transferred_to_profit_and_loss_net_of_tax_minor) ?? 0n;
  }
  const capital = of('escritura_de_ampliación_de_capital').reduce((s, d) => s + (cents(d.nominal_and_premium_paid_in_minor) ?? 0n), 0n);
  const minutes = of('acta_de_junta').map((d) => cents(d.dividend_paid_in_year_minor));
  if (minutes.some((x) => x === undefined)) return needsInput();
  const distinct = new Set(minutes.map(String));
  if (distinct.size > 1) return needsInput();
  const dividends = minutes.length === 0 ? 0n : minutes[0]!;
  const recognised = result + direct - transfers;
  return {
    status: 'completed',
    claims: [
      { metric: 'ecpn_total_recognised_income', amount: recognised },
      { metric: 'ecpn_closing_equity', amount: opening + recognised + capital - dividends },
    ],
  };
}
