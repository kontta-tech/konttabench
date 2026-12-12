/**
 * Independent CFO liquidity oracle (`cfoLiquidity@1`). Money is `bigint` minor units only.
 * It must not import anything from the product; it re-derives the daily cash path from scratch
 * (spec 00 §9: B(t) = start + collections - payments - taxes; reserve counted once).
 */

export type FlowKind = 'cobro' | 'pago' | 'impuesto';

/** `amount` is signed: positive adds to the balance (collections), negative subtracts (payments, taxes). */
export interface Flow {
  day: number;
  amount: bigint;
  kind: FlowKind;
}

export interface CashPoint {
  day: number;
  balance: bigint;
}

export interface Liquidity {
  final: bigint;
  /** Lowest balance over the path (day 0 included); the earliest day if several tie. */
  min: CashPoint;
  /** Final balance minus the reserve. Can be negative; it is NOT safe spend today. */
  endHeadroom: bigint;
  /** max(0, min_t(B(t) - R)): what can be spent right now without breaching the reserve at any point. */
  immediateCapacity: bigint;
  /** max(0, R - min_t B(t)). */
  reserveDeficit: bigint;
}

function assertDay(day: number): void {
  if (!Number.isInteger(day) || day < 0) throw new RangeError(`flow day must be a non-negative integer, got ${String(day)}`);
}

/**
 * Daily balance path: day 0 holds the opening balance, then one point per distinct flow day in
 * ascending order. Flows of the same day are summed before the point is emitted, so intra-day
 * order never creates a phantom minimum. A flow on day 0 is folded into the day-0 point.
 */
export function cashPath(start: bigint, flows: readonly Flow[]): CashPoint[] {
  const byDay = new Map<number, bigint>();
  for (const f of flows) {
    assertDay(f.day);
    byDay.set(f.day, (byDay.get(f.day) ?? 0n) + f.amount);
  }
  const days = [...byDay.keys()].sort((a, b) => a - b);
  const path: CashPoint[] = [];
  let balance = start + (byDay.get(0) ?? 0n);
  path.push({ day: 0, balance });
  for (const day of days) {
    if (day === 0) continue;
    balance += byDay.get(day) ?? 0n;
    path.push({ day, balance });
  }
  return path;
}

export function liquidity(start: bigint, flows: readonly Flow[], reserve: bigint): Liquidity {
  const path = cashPath(start, flows);
  let min = path[0]!;
  for (const p of path) if (p.balance < min.balance) min = p;
  const final = path[path.length - 1]!.balance;
  const headroomAtMin = min.balance - reserve;
  return {
    final,
    min,
    endHeadroom: final - reserve,
    immediateCapacity: headroomAtMin > 0n ? headroomAtMin : 0n,
    reserveDeficit: headroomAtMin < 0n ? -headroomAtMin : 0n,
  };
}
