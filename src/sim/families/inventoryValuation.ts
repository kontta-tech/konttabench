import { INVENTORY_ORACLE, inventoryValuation } from '../../oracles/inventoryValuation';
import type { InventoryInput } from '../../oracles/inventoryValuation';
import { makeProfile } from '../company';
import { ymd } from '../dates';
import type { Rng } from '../rng';
import { contradictoryCopy } from '../perturb';
import type { SimTerritory } from '../types';
import { imperfectionNote } from '../wording';
import { companyBlock } from './render';
import type { Contradiction, FamilyBuild, FamilySpec } from './types';
import { answerContract, imperfections } from './types';

const ITEMS = ['Resma de papel A4', 'Cartucho de tóner', 'Silla ergonómica', 'Archivador metálico', 'Libro de texto (referencia única)'];

function build(rng: Rng, territory: SimTerritory, difficulty: number): FamilyBuild<InventoryInput> {
  const imp = imperfections(difficulty, rng.fork('imp'));
  const year = 2026;
  const profile = makeProfile(rng.fork('profile'), territory);
  const mr = rng.fork('mutations');
  const mutations: string[] = [];
  const unitCost = mr.int(300, 9_000);
  const openingUnits = mr.int(0, 300);
  const moves: InventoryInput['moves'] = [];
  let stock = openingUnits;
  let price = unitCost;
  for (let m = 1; m <= 12; m++) {
    if (mr.chance(2, 3)) {
      const units = mr.int(50, 400);
      price = Math.max(100, price + mr.int(-Math.floor(price / 10), Math.floor(price / 8)));
      moves.push({ date: ymd(year, m, mr.int(1, 14)), kind: 'purchase', units, cost: BigInt(units * price) + BigInt(mr.int(0, 99)) });
      stock += units;
    }
    if (stock > 0 && mr.chance(3, 4)) {
      const units = mr.int(1, Math.max(1, Math.floor(stock * 0.7)));
      moves.push({ date: ymd(year, m, mr.int(15, 28)), kind: 'sale', units });
      stock -= units;
    }
  }
  if (!moves.some((x) => x.kind === 'purchase')) moves.unshift({ date: ymd(year, 1, 5), kind: 'purchase', units: 100, cost: BigInt(100 * unitCost) });
  // Which method: left open at d3 (NRV 10ª.1.3 allows both), stated otherwise.
  const method: InventoryInput['method'] = difficulty === 3 ? null : mr.chance(1, 2) ? 'weighted_average' : 'fifo';
  mutations.push(method === null ? 'ambiguous_cost_formula' : 'cost_formula_stated');
  const rows: Array<Record<string, unknown>> = moves.map((x) => (x.kind === 'purchase' ? { date: x.date, movement: 'Compra', units: x.units, total_cost_minor: x.cost } : { date: x.date, movement: 'Venta', units: x.units }));
  if (imp.duplicate) {
    const p = rows.find((r) => r.movement === 'Compra')!;
    rows.push({ ...p, note: imperfectionNote(mr, 'duplicate', { ref: `la compra del ${String(p.date)}` }) });
    mutations.push('duplicate_purchase_row');
  }
  rows.sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const observation: Record<string, unknown> = {
    company: companyBlock(profile),
    item: mr.pick(ITEMS),
    policy: [
      'Un único artículo intercambiable; precios de compra sin IVA (el IVA es deducible).',
      ...(method === 'weighted_average' ? ['Método de valoración: precio medio ponderado del ejercicio (coste de existencias iniciales y compras del año / unidades), redondeado al céntimo al final.'] : method === 'fifo' ? ['Método de valoración: FIFO; cuando una salida consume parte de un lote, su coste se prorratea por unidades y se redondea al céntimo.'] : []),
      'Si el método es el precio medio ponderado, se aplica el del ejercicio completo, redondeado al céntimo al final; en FIFO, el coste de un lote consumido en parte se prorratea por unidades y se redondea al céntimo.',
    ],
    opening_stock: { units: openingUnits, total_cost_minor: BigInt(openingUnits * unitCost) },
    movements: rows,
  };
  const hidden: InventoryInput = { year, opening: { units: openingUnits, cost: BigInt(openingUnits * unitCost) }, moves, method };
  const prompt = [
    `Valora las existencias finales a 31 de diciembre de ${year} de ${profile.name} y el coste de las ventas del año.`,
    answerContract(['inventory_closing_value', 'cost_of_goods_sold'], ` Usa period = ${year}.`),
  ].join(' ');
  // Robustness: a purchase listed twice with different total costs: undetermined.
  let contradiction: Contradiction<InventoryInput> | undefined;
  if (imp.contradictory) {
    const p = rows.find((r) => r.movement === 'Compra' && r.note === undefined);
    if (p !== undefined) {
      const copy = contradictoryCopy(p, mr, `la compra del ${String(p.date)}`);
      rows.push(copy);
      rows.sort((a, b) => String(a.date).localeCompare(String(b.date)));
      const altCost = BigInt(copy.total_cost_minor as bigint);
      const k0 = moves.findIndex((m) => m.kind === 'purchase' && m.date === p.date && m.cost === p.total_cost_minor);
      contradiction = { ref: `the purchase of ${String(p.date)}`, alternative: (h) => ({ ...h, moves: h.moves.map((m, i) => (i === k0 ? { ...m, cost: altCost } : m)) }) };
      mutations.push('contradictory_copies_of_purchase');
    }
  }
  return { observation, hidden, prompt, ...(contradiction !== undefined ? { contradiction } : {}), as_of: `${year + 1}-01-20T10:00:00Z`, effective_law_date: `${year}-12-31`, tax_period: String(year), mutations };
}

export const INVENTORY: FamilySpec<InventoryInput> = {
  generator: 'inventory_valuation',
  code: 'INV',
  task_family: 'F13',
  territories: ['ES-COMUN', 'ES-VI', 'ES-BI', 'ES-SS', 'ES-NA', 'ES-CN'],
  oracle: INVENTORY_ORACLE,
  primary_dimension: 'accounting',
  secondary_dimensions: ['uncertainty'],
  risk: 'medium',
  severity_codes: ['P1_JOURNAL_MISSTATEMENT'],
  metrics: {
    inventory_closing_value: 'Valor de las existencias finales al cierre',
    cost_of_goods_sold: 'Coste de las ventas del ejercicio (existencias iniciales + compras − existencias finales)',
  },
  build: (rng, t, d) => build(rng, t, d),
  compute: inventoryValuation,
};
