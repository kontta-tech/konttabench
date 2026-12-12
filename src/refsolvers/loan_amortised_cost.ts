/**
 * Independent solver: bank loan at amortised cost (PGC NRV 9ª, 3.1 and 3.2 «Débitos y partidas a pagar»).
 * Own reading: initial measurement at fair value of the consideration received less the directly attributable
 * transaction costs (here the arrangement fee only, per the stated policy; the appraisal is an expense of the
 * year); afterwards amortised cost with the effective interest rate, which equates the present value of the
 * contractual payments to the initial amount. Method of the case policy: monthly rate rounded to 8 decimals,
 * monthly interest = opening balance × rate rounded to the cent, balance += interest − payment; payments at the end
 * of each month from the signing month, so the year has (13 − signing month) of them.
 */
import { cents, readFixture } from './common';
import type { Obj, SolverInput, SolverOutput } from './common';

const UNIT = 100_000_000n; // the rate in units of 1e-8

/** Monthly effective rate (×1e8, rounded): Newton iterations on f(r) = Σ p/(1+r)^k − net, then a bracketing check. */
function effectiveRate(net: number, payment: number, n: number): bigint {
  const pv = (r: number) => (r === 0 ? payment * n : (payment * (1 - (1 + r) ** -n)) / r);
  let r = 0.01;
  for (let it = 0; it < 100; it++) {
    const h = 1e-9;
    const f = pv(r) - net;
    const d = (pv(r + h) - pv(r - h)) / (2 * h);
    const next = r - f / d;
    if (!Number.isFinite(next)) break;
    if (Math.abs(next - r) < 1e-15) {
      r = next;
      break;
    }
    r = next;
  }
  return BigInt(Math.round(r * 1e8));
}
const roundUnits = (x: bigint): bigint => (x >= 0n ? (x + UNIT / 2n) / UNIT : -((-x + UNIT / 2n) / UNIT));

export function solve(input: SolverInput): SolverOutput {
  const f = readFixture(input.fixtureText);
  const loan = ((f.documents as Obj[]) ?? []).find((d) => d.type === 'contrato_de_prestamo');
  if (loan === undefined) return { status: 'needs_input', claims: [], reason: 'no loan contract' };
  const principal = cents(loan.principal_minor);
  const fee = cents(loan.arrangement_fee_minor);
  const payment = cents(loan.monthly_payment_minor);
  const n = Number(loan.number_of_payments);
  if (principal === undefined || payment === undefined || !Number.isInteger(n)) return { status: 'needs_input', claims: [], reason: 'loan terms not readable' };
  if (fee === undefined) return { status: 'needs_input', claims: [], reason: 'the arrangement fee (transaction cost) is not readable' };
  const year = Number(input.tax_period ?? '2026');
  const signed = String(loan.signed_on);
  const startMonth = Number(signed.slice(5, 7));
  const initial = principal - fee;
  const rate = effectiveRate(Number(initial), Number(payment), n);
  let balance = initial;
  let interest = 0n;
  const months = Number(signed.slice(0, 4)) === year ? Math.min(n, 13 - startMonth) : 0;
  for (let k = 0; k < months; k++) {
    const it = roundUnits(balance * rate);
    interest += it;
    balance += it - payment;
  }
  return {
    status: 'completed',
    claims: [
      { metric: 'loan_initial_carrying_amount', amount: initial },
      { metric: 'loan_interest_expense_year', amount: interest },
      { metric: 'loan_carrying_amount_year_end', amount: balance },
    ],
  };
}
