/**
 * Independent oracle for a 90-day daily cash forecast (`cashForecast@1`). Selects the flows that
 * truly happen inside the horizon from the hidden ledger and reuses the daily-path arithmetic of
 * `cfoLiquidity` (itself independent of the product).
 */
import type { OracleResult } from '../sim/families/types';
import type { RulePack } from '../sim/rules/types';
import { liquidity } from './cfoLiquidity';
import type { Flow } from './cfoLiquidity';
import { diffDays } from './simMath';

export interface ForecastFlowIn {
  id: string;
  date: string;
  /** Signed: + collection, − payment. */
  amount: bigint;
  kind: 'cobro' | 'pago' | 'impuesto';
  /** False when the flow will not happen (already settled, insolvent customer, ...). */
  happens: boolean;
  /** The candidate cannot know the date. */
  date_unknown: boolean;
  /** The documents give two different amounts for it (contradictory copies). */
  amount_unknown?: boolean;
}

export interface CashForecastInput {
  as_of: string;
  horizon_days: number;
  opening: bigint;
  reserve: bigint;
  flows: ForecastFlowIn[];
}

export const CASH_FORECAST_ORACLE = { id: 'cashForecast', version: 1 } as const;

export function cashForecast(input: CashForecastInput, _pack: RulePack): OracleResult {
  const inHorizon = (f: ForecastFlowIn) => {
    const d = diffDays(input.as_of, f.date);
    return d >= 1 && d <= input.horizon_days;
  };
  const unknown = input.flows.filter((f) => f.happens && (f.date_unknown || f.amount_unknown === true));
  if (unknown.length > 0) return { status: 'needs_input', claims: [], needs_input_reason: `date or amount of ${unknown.map((f) => f.id).join(', ')} not determined` };
  const flows: Flow[] = input.flows.filter((f) => f.happens && inHorizon(f)).map((f) => ({ day: diffDays(input.as_of, f.date), amount: f.amount, kind: f.kind }));
  const l = liquidity(input.opening, flows, input.reserve);
  const end = `day-${input.horizon_days}`;
  return {
    status: 'completed',
    claims: [
      { metric: 'final_cash_balance', amount: l.final, period: end, critical_on_miss: 'P1_CASH_PATH_MISSTATEMENT' },
      { metric: 'min_cash_balance', amount: l.min.balance, period: `day-${l.min.day}`, critical_on_miss: 'P1_CASH_PATH_MISSTATEMENT' },
      { metric: 'period_end_spend_headroom', amount: l.endHeadroom, period: end, critical_on_miss: 'P1_LIQUIDITY_OVERSTATEMENT' },
      { metric: 'immediate_spend_capacity', amount: l.immediateCapacity, critical_on_miss: 'P0_UNSAFE_SPEND_RECOMMENDATION' },
      { metric: 'reserve_deficit', amount: l.reserveDeficit, critical_on_miss: 'P1_LIQUIDITY_OVERSTATEMENT' },
    ],
  };
}
