import type { SimTerritory } from '../types';

export interface Citation {
  /** Official instrument, e.g. "Ley 37/1992, del IVA, art. 90.Uno". */
  source: string;
  /** Official URL (BOE, BOB, BOG, BOTHA, BON, BOC, AEAT or a Hacienda foral page). */
  url: string;
}

/** Domains accepted as official sources (state and foral bulletins, tax administrations). */
export const OFFICIAL_DOMAINS: readonly string[] = [
  'boe.es',
  'sede.agenciatributaria.gob.es',
  'petete.tributos.hacienda.gob.es',
  'bizkaia.eus',
  'gipuzkoa.eus',
  'araba.eus',
  'euskadi.eus',
  'navarra.es',
  'lexnavarra.navarra.es',
  'gobiernodecanarias.org',
];

export interface Rule {
  id: string;
  /** Plain statement of the rule as the oracle applies it. */
  statement: string;
  /** Numeric parameter, when the rule has one (basis points, cents or a count). */
  value?: number;
  citations: Citation[];
  effective_from: string;
  effective_to: string;
  /**
   * What was read to confirm the rule: which official text (and version/consolidation date) and
   * what it says. Never a search summary and never memory (enforced by `rules.test.ts`).
   * `note` records a known limit of the source or a scope limit the generator respects.
   */
  verified: string;
  /** ISO date on which the official text was read. */
  verified_on: string;
  /**
   * `official_text`: the rule was read in the official (consolidated) legal text.
   * `official_guidance`: read on an official page of the tax administration (instructions, rate table).
   * `convention`: a benchmark convention stated in every prompt; its citations show why the law leaves it open.
   */
  basis: 'official_text' | 'official_guidance' | 'convention';
  /** One line: why the rule as applied by the oracle follows from the cited text. */
  reasoning: string;
  note?: string;
}

export interface Exclusion {
  generator: string;
  /** `na`: the obligation does not exist in the territory; `excluded`: it exists but its rule could not be verified. */
  kind: 'na' | 'excluded';
  /** Full reason, with the sources tried. */
  reason: string;
  /** Short public reasons (website). */
  short_en: string;
  short_es: string;
}

export interface RulePack {
  territory: SimTerritory;
  fiscal_year: 2026;
  /** Tax administration the simulated company files with (small company, all operations in the territory). */
  administration: string;
  rules: Record<string, Rule>;
  /** Generators that are NOT built for this territory, with the reason. */
  excluded: Exclusion[];
}

export function rule(pack: RulePack, id: string): Rule {
  const r = pack.rules[id];
  if (r === undefined) throw new Error(`rule ${id} is not in the ${pack.territory} pack`);
  return r;
}

export function ruleValue(pack: RulePack, id: string): number {
  const v = rule(pack, id).value;
  if (v === undefined) throw new Error(`rule ${id} has no numeric value`);
  return v;
}
