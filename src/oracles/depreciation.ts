/**
 * Independent oracle for annual straight-line depreciation (`depreciation@1`). Rebuilds each asset's
 * history year by year from its in-service date (daily pro rata, 365-day divisor, per-year rounding,
 * capped at the depreciable amount), then computes the target year.
 */
import type { OracleResult } from '../sim/families/types';
import type { RulePack } from '../sim/rules/types';
import { diffDays, roundDiv, total } from './simMath';

export interface DepAssetIn {
  id: string;
  cost: bigint;
  land: bigint;
  residual: bigint;
  life_years: number;
  in_service: string;
  disposed: string | null;
  /** The candidate cannot know when the asset became available for use. */
  in_service_unknown: boolean;
}

export interface DepreciationInput {
  year: number;
  assets: DepAssetIn[];
}

export const DEPRECIATION_ORACLE = { id: 'depreciation', version: 1 } as const;

/** Days in service within calendar year y (inclusive bounds), up to the disposal date. */
function daysInYear(a: DepAssetIn, y: number): number {
  const start = a.in_service > `${y}-01-01` ? a.in_service : `${y}-01-01`;
  let end = `${y}-12-31`;
  if (a.disposed !== null && a.disposed < end) end = a.disposed;
  if (start > end) return 0;
  return diffDays(start, end) + 1;
}

/** Depreciation charged in each year from the in-service year to `upTo` (inclusive). */
export function schedule(a: DepAssetIn, upTo: number): Map<number, bigint> {
  const depreciable = a.cost - a.land - a.residual;
  const out = new Map<number, bigint>();
  let acc = 0n;
  for (let y = Number(a.in_service.slice(0, 4)); y <= upTo; y++) {
    const days = daysInYear(a, y);
    let charge = days === 0 ? 0n : roundDiv(depreciable * BigInt(days), BigInt(a.life_years * 365));
    if (acc + charge > depreciable) charge = depreciable - acc;
    acc += charge;
    out.set(y, charge);
  }
  return out;
}

export function depreciation(input: DepreciationInput, pack: RulePack): OracleResult {
  if (pack.rules['pgc.depreciation'] === undefined) throw new Error('PGC rules missing');
  const unknown = input.assets.filter((a) => a.in_service_unknown);
  if (unknown.length > 0) return { status: 'needs_input', claims: [], needs_input_reason: `in-service date of ${unknown.map((a) => a.id).join(', ')} unknown` };
  const y = input.year;
  const charges: bigint[] = [];
  const accHeld: bigint[] = [];
  const nbvHeld: bigint[] = [];
  for (const a of input.assets) {
    if (a.in_service > `${y}-12-31`) {
      // Not yet available for use: no depreciation, carried at cost.
      if (a.disposed === null) nbvHeld.push(a.cost);
      continue;
    }
    const s = schedule(a, y);
    charges.push(s.get(y) ?? 0n);
    const held = a.disposed === null || a.disposed > `${y}-12-31`;
    if (held) {
      const acc = total(s.values());
      accHeld.push(acc);
      nbvHeld.push(a.cost - acc);
    }
  }
  const p = String(y);
  const c = (metric: string, amount: bigint) => ({ metric, amount, period: p, critical_on_miss: 'P1_JOURNAL_MISSTATEMENT' });
  return {
    status: 'completed',
    claims: [c('depreciation_expense_681', total(charges)), c('accumulated_depreciation_281', total(accHeld)), c('net_book_value_ppe', total(nbvHeld))],
  };
}
