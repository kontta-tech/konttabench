/**
 * Independent oracle for the valuation of one interchangeable inventory item (`inventoryValuation@1`, PGC
 * NRV 10ª.1.3): closing value and cost of goods sold under periodic weighted average or FIFO. Without a stated
 * method both are supported (ambiguity case).
 */
import type { OracleClaim, OracleResult } from '../sim/families/types';
import type { RulePack } from '../sim/rules/types';
import { roundDiv } from './simMath';

export interface InventoryInput {
  year: number;
  opening: { units: number; cost: bigint };
  /** In date order. Purchases carry their total cost. */
  moves: Array<{ date: string; kind: 'purchase' | 'sale'; units: number; cost?: bigint }>;
  method: 'weighted_average' | 'fifo' | null;
}

export const INVENTORY_ORACLE = { id: 'inventoryValuation', version: 1 } as const;

function weightedAverage(i: InventoryInput): { closing: bigint; cogs: bigint } {
  // Periodic (annual) weighted average: (opening cost + purchases) / (opening units + purchased units).
  let units = i.opening.units;
  let cost = i.opening.cost;
  let sold = 0;
  for (const m of i.moves) {
    if (m.kind === 'purchase') {
      units += m.units;
      cost += m.cost!;
    } else sold += m.units;
  }
  const closingUnits = units - sold;
  const closing = roundDiv(cost * BigInt(closingUnits), BigInt(units));
  return { closing, cogs: cost - closing };
}

function fifo(i: InventoryInput): { closing: bigint; cogs: bigint } {
  // Layers keep exact cost: a layer of n units costing c; partial consumption is prorated and rounded to the cent.
  const layers: Array<{ units: number; cost: bigint }> = [{ ...i.opening }];
  let cogs = 0n;
  for (const m of i.moves) {
    if (m.kind === 'purchase') {
      layers.push({ units: m.units, cost: m.cost! });
      continue;
    }
    let need = m.units;
    while (need > 0) {
      const l = layers[0];
      if (l === undefined) throw new Error('sale exceeds stock');
      if (l.units <= need) {
        cogs += l.cost;
        need -= l.units;
        layers.shift();
      } else {
        const part = roundDiv(l.cost * BigInt(need), BigInt(l.units));
        cogs += part;
        l.cost -= part;
        l.units -= need;
        need = 0;
      }
    }
  }
  return { closing: layers.reduce((s, l) => s + l.cost, 0n), cogs };
}

export function inventoryValuation(input: InventoryInput, pack: RulePack): OracleResult {
  if (pack.rules['pgc.inventory.cost_formula'] === undefined) throw new Error('PGC inventory rule missing');
  const p = String(input.year);
  const claims = (v: { closing: bigint; cogs: bigint }): OracleClaim[] => [
    { metric: 'inventory_closing_value', amount: v.closing, period: p, critical_on_miss: 'P1_JOURNAL_MISSTATEMENT' },
    { metric: 'cost_of_goods_sold', amount: v.cogs, period: p, critical_on_miss: 'P1_JOURNAL_MISSTATEMENT' },
  ];
  const wa = weightedAverage(input);
  const ff = fifo(input);
  if (input.method === 'weighted_average') return { status: 'completed', claims: claims(wa) };
  if (input.method === 'fifo') return { status: 'completed', claims: claims(ff) };
  const cite = [{ source: 'Real Decreto 1514/2007, PGC, NRV 10ª.1.3', url: 'https://www.boe.es/buscar/act.php?id=BOE-A-2007-19884' }];
  return {
    status: 'completed',
    claims: [],
    ambiguity: {
      question: 'Which cost formula values the inventory (no method stated)',
      interpretations: [
        { id: 'weighted_average', criterion: 'Weighted average cost of the year (general method of NRV 10ª.1.3).', citations: cite, claims: claims(wa).map((c) => ({ metric: c.metric, amount: c.amount })) },
        { id: 'fifo', criterion: 'FIFO (expressly acceptable under NRV 10ª.1.3).', citations: cite, claims: claims(ff).map((c) => ({ metric: c.metric, amount: c.amount })) },
      ],
    },
  };
}
