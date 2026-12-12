/**
 * Independent oracle for the output VAT that can be reduced for uncollectible credits at a date
 * (`vatBadDebt@1`, art. 80.Cuatro and 80.Cinco LIVA). Small creditors may use six months or one year;
 * when the prompt does not state the choice, both readings are given (ambiguity).
 */
import type { OracleClaim, OracleResult } from '../sim/families/types';
import type { RulePack } from '../sim/rules/types';
import { roundDiv, total } from './simMath';

export interface BadDebtInput {
  as_of: string;
  /** Months chosen by the company (6 or 12), or null when not stated. */
  period_months: 6 | 12 | null;
  credits: Array<{
    id: string;
    accrual: string;
    base: bigint;
    vat: bigint;
    paid: bigint;
    buyer: 'business' | 'consumer' | 'public_entity';
    claimed: boolean;
    public_certificate: boolean;
    secured: boolean;
    bank_guaranteed_or_insured: boolean;
    related: boolean;
  }>;
}

export const BAD_DEBT_ORACLE = { id: 'vatBadDebt', version: 2 } as const;

function addMonths(iso: string, m: number): string {
  const [y, mo, d] = iso.split('-').map(Number) as [number, number, number];
  const t = new Date(Date.UTC(y, mo - 1 + m, d));
  return t.toISOString().slice(0, 10);
}

function reducible(input: BadDebtInput, months: 6 | 12): bigint {
  return total(perCredit(input, months));
}

function perCredit(input: BadDebtInput, months: 6 | 12): bigint[] {
  return (
    input.credits.map((c) => {
      const periodEnd = addMonths(c.accrual, months);
      const windowEnd = addMonths(periodEnd, 6);
      const timely = input.as_of >= periodEnd && input.as_of <= windowEnd;
      const buyerOk = c.buyer !== 'consumer' || c.base > 5_000n;
      const claimOk = c.buyer === 'public_entity' ? c.public_certificate : c.claimed;
      const excluded = c.secured || c.bank_guaranteed_or_insured || c.related;
      if (!timely || !buyerOk || !claimOk || excluded) return 0n;
      const totalDue = c.base + c.vat;
      // Art. 80.Cinco 4.ª: partial payments include VAT in proportion.
      return roundDiv(c.vat * (totalDue - c.paid), totalDue);
    })
  );
}

export function vatBadDebt(input: BadDebtInput, pack: RulePack): OracleResult {
  if (pack.rules['vat.bad_debt.art80'] === undefined) throw new Error(`${pack.territory}: no art. 80 rule`);
  const claim = (a: bigint): OracleClaim[] => [{ metric: 'vat_bad_debt_reducible', amount: a, period: input.as_of, critical_on_miss: 'P1_TAX_MISSTATEMENT' }];
  if (input.period_months !== null) return { status: 'completed', claims: claim(reducible(input, input.period_months)) };
  const six = reducible(input, 6);
  const year = reducible(input, 12);
  // Audit D2: art. 80.Cuatro speaks of «el titular del derecho de crédito cuya base imponible se pretende reducir» and
  // requires no single election, so choosing the period credit by credit is a third reading.
  const s6 = perCredit(input, 6);
  const s12 = perCredit(input, 12);
  const each = total(s6.map((x, k) => (x > s12[k]! ? x : s12[k]!)));
  if (six === year && year === each) return { status: 'completed', claims: claim(six) };
  const cite = [{ source: 'Ley 37/1992, art. 80.Cuatro', url: 'https://www.boe.es/buscar/act.php?id=BOE-A-1992-28740' }];
  const readings = [
    { id: 'six_months', criterion: 'Six months since accrual for every credit (option for creditors with turnover ≤ 6,010,121.04 €).', amount: six },
    { id: 'one_year', criterion: 'One year since accrual for every credit (general rule, also available to small creditors).', amount: year },
    { id: 'per_credit', criterion: 'The period chosen credit by credit (six months or one year), as art. 80.Cuatro refers to each credit whose base is reduced.', amount: each },
  ].filter((r, k, all) => all.findIndex((x) => x.amount === r.amount) === k);
  return {
    status: 'completed',
    claims: [],
    ambiguity: {
      question: 'Whether the small creditor uses the six-month or the one-year period of art. 80.Cuatro, for all credits or credit by credit',
      interpretations: readings.map((r) => ({ id: r.id, criterion: r.criterion, citations: cite, claims: claim(r.amount).map((c) => ({ metric: c.metric, amount: c.amount })) })),
    },
  };
}
