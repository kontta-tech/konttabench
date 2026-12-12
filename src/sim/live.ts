/**
 * Live editions (KonttaBench 1.0): about 150 new tasks per quarter, built only on rules whose validity window
 * starts in that quarter. Nothing here invents law: a Live edition is empty until rules with that start date have
 * been read and added to the rule packs.
 *
 * - Edition id `v1.0-live-YYYY-Tn`, split `live`, case ids `…-L0001`, set directory `live-1.0-YYYY-Tn`.
 * - Candidate cells: (generator, territory) whose coverage rules include one of the quarter's new rules.
 * - Seeds: sha256(beacon randomness ‖ salt ‖ edition ‖ "<generator>/<territory>" ‖ index), the same
 *   commit-reveal scheme as the hidden set, with the edition in the hash so Live draws never repeat hidden ones.
 * - A drawn instance is kept only if its oracle actually reads one of the quarter's new rules and every rule it
 *   reads is inside its validity window on the case's effective date (validity.ts).
 * - Commitment: edition, generator version, the new rules (id, territory, start date, sha256 of the rule) and
 *   the salt sha256, published before the beacon round.
 */
import { createHash } from 'node:crypto';
import { SIM_GENERATOR } from './company';
import { META } from './coverage';
import { FAMILIES } from './families/index';
import type { FamilySpec } from './families/types';
import { canonicalJson, generateInstance } from './generate';
import type { GeneratedInstance } from './generate';
import { RULE_PACKS } from './rules/territories';
import type { Rule, RulePack } from './rules/types';
import { hexToBytes, sha256Bytes } from './seeds';
import type { SimTerritory } from './types';
import { outOfWindow, rulesUsed } from './validity';

export const LIVE_TARGET = 150;

export function liveEditionId(year: number, quarter: number): string {
  if (!Number.isInteger(year) || quarter < 1 || quarter > 4) throw new RangeError('quarter must be 1..4');
  return `v1.0-live-${year}-T${quarter}`;
}
export function liveSetDir(year: number, quarter: number): string {
  return `live-1.0-${year}-T${quarter}`;
}
export function quarterWindow(year: number, quarter: number): [string, string] {
  const first = (quarter - 1) * 3 + 1;
  const lastDay = new Date(Date.UTC(year, first + 2, 0)).getUTCDate();
  return [`${year}-${String(first).padStart(2, '0')}-01`, `${year}-${String(first + 2).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`];
}

export type Packs = Readonly<Record<SimTerritory, RulePack>>;

/** Rules whose validity window starts inside the quarter, per territory. */
export function newRulesIn(year: number, quarter: number, packs: Packs = RULE_PACKS): Array<{ territory: SimTerritory; rule: Rule }> {
  const [from, to] = quarterWindow(year, quarter);
  return (Object.entries(packs) as Array<[SimTerritory, RulePack]>).flatMap(([territory, p]) =>
    Object.values(p.rules).filter((r) => r.effective_from >= from && r.effective_from <= to).map((rule) => ({ territory, rule })),
  );
}

/** Cells whose generator relies (required or optional coverage rules) on one of the quarter's new rules. */
export function liveCandidateCells(year: number, quarter: number, packs: Packs = RULE_PACKS): Array<{ spec: FamilySpec<any>; territory: SimTerritory }> {
  const fresh = newRulesIn(year, quarter, packs);
  const out: Array<{ spec: FamilySpec<any>; territory: SimTerritory }> = [];
  for (const spec of FAMILIES) {
    const meta = META[spec.generator];
    if (meta === undefined) continue;
    const ids = new Set([...meta.rules, ...(meta.optional ?? [])]);
    for (const territory of spec.territories) if (fresh.some((f) => f.territory === territory && ids.has(f.rule.id))) out.push({ spec, territory });
  }
  return out;
}

export function liveSeed(randomnessHex: string, salt: Uint8Array, edition: string, generator: string, territory: string, index: number): bigint {
  if (salt.length < 16) throw new RangeError('the edition salt must have at least 16 bytes');
  const idx = Buffer.alloc(4);
  idx.writeUInt32BE(index);
  return createHash('sha256').update(hexToBytes(randomnessHex)).update(salt).update(edition).update(`${generator}/${territory}`).update(idx).digest().readBigUInt64BE(0);
}

export interface LiveArgs {
  year: number;
  quarter: number;
  randomnessHex: string;
  salt: Uint8Array;
  target?: number;
  /** Draw attempts per wanted instance before giving up on a cell (generators may not yet produce dates in the quarter). */
  attemptsPerInstance?: number;
  packs?: Packs;
}
export interface LiveSet {
  edition: string;
  new_rules: Array<{ territory: SimTerritory; id: string; effective_from: string }>;
  instances: GeneratedInstance[];
  /** Cells that were candidates but produced no valid instance, with the reason. */
  skipped: Array<{ generator: string; territory: SimTerritory; reason: string }>;
}

export function generateLiveSet(a: LiveArgs): LiveSet {
  const packs = a.packs ?? RULE_PACKS;
  const edition = liveEditionId(a.year, a.quarter);
  const fresh = newRulesIn(a.year, a.quarter, packs);
  const cells = liveCandidateCells(a.year, a.quarter, packs);
  const target = a.target ?? LIVE_TARGET;
  const attempts = a.attemptsPerInstance ?? 4;
  const instances: GeneratedInstance[] = [];
  const skipped: LiveSet['skipped'] = [];
  if (cells.length === 0) return { edition, new_rules: fresh.map((f) => ({ territory: f.territory, id: f.rule.id, effective_from: f.rule.effective_from })), instances, skipped };
  const perCell = Math.ceil(target / cells.length);
  let index = 0;
  for (const { spec, territory } of cells) {
    const pack = packs[territory];
    const freshIds = new Set(fresh.filter((f) => f.territory === territory).map((f) => f.rule.id));
    let kept = 0;
    let reason = 'no draw read a new rule inside its window';
    for (let tries = 0; kept < perCell && tries < perCell * attempts && instances.length < target; tries++) {
      const seed = liveSeed(a.randomnessHex, a.salt, edition, spec.generator, territory, tries + 1);
      let g: GeneratedInstance;
      try {
        g = generateInstance({ spec, territory, seed, split: 'live', index: index + 1, seedOrigin: `live:${edition}:${spec.generator}:${territory}:${tries + 1}`, edition, setDir: liveSetDir(a.year, a.quarter), pack });
      } catch (err) {
        reason = `generator failed: ${(err as Error).message}`;
        continue;
      }
      const used = rulesUsed(spec, g.hidden, pack);
      const date = g.case.effective_law_date;
      if (!used.some((r) => freshIds.has(r.id))) continue;
      if (outOfWindow(used, date).length > 0) {
        reason = `cases are dated ${date}, outside the window of a rule they read`;
        continue;
      }
      instances.push(g);
      index++;
      kept++;
    }
    if (kept === 0) skipped.push({ generator: spec.generator, territory, reason });
  }
  return { edition, new_rules: fresh.map((f) => ({ territory: f.territory, id: f.rule.id, effective_from: f.rule.effective_from })), instances, skipped };
}

export interface LiveCommitment {
  edition: string;
  generator: { id: string; version: number };
  new_rules: Array<{ territory: SimTerritory; id: string; effective_from: string; sha256: string }>;
  salt_sha256: string;
  beacon: { chain: string; round: number } | null;
}

/** Published before the beacon round: which new rules the Live edition rests on, and the salt hash. */
export function liveCommitment(year: number, quarter: number, salt: Uint8Array, beacon: LiveCommitment['beacon'] = null, packs: Packs = RULE_PACKS): LiveCommitment {
  return {
    edition: liveEditionId(year, quarter),
    generator: { ...SIM_GENERATOR },
    new_rules: newRulesIn(year, quarter, packs).map((f) => ({ territory: f.territory, id: f.rule.id, effective_from: f.rule.effective_from, sha256: sha256Bytes(canonicalJson(f.rule)) })),
    salt_sha256: sha256Bytes(salt),
    beacon,
  };
}
