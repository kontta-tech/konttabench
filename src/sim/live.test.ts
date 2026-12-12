/**
 * Live editions. The published rule packs contain no rule starting after 2026, so every Live quarter after 2026 is
 * empty. The mechanism is exercised with test-only packs in which an existing rule's window is moved; these packs
 * are not published and no new law is invented.
 */
import { describe, expect, it } from 'vitest';
import { Edition } from '../schema';
import { manifestFor } from './sets';
import { RULE_PACKS } from './rules/territories';
import type { RulePack } from './rules/types';
import type { SimTerritory } from './types';
import { generateLiveSet, liveCandidateCells, liveCommitment, liveEditionId, newRulesIn } from './live';

const RANDOMNESS = 'd'.repeat(64);
const SALT = Buffer.from('live-edition-test-salt-0001');

/** Test-only packs: `pgc.disposal.nrv2` moved to the window [from, to] in every territory. */
function shifted(from: string, to: string): Record<SimTerritory, RulePack> {
  return Object.fromEntries(Object.entries(RULE_PACKS).map(([t, p]) => {
    const r = p.rules['pgc.disposal.nrv2']!;
    return [t, { ...p, rules: { ...p.rules, 'pgc.disposal.nrv2': { ...r, effective_from: from, effective_to: to } } }];
  })) as unknown as Record<SimTerritory, RulePack>;
}

describe('Live editions', () => {
  it('names the edition v1.0-live-YYYY-Tn and the schema accepts it', () => {
    expect(liveEditionId(2027, 1)).toBe('v1.0-live-2027-T1');
    expect(Edition.safeParse(liveEditionId(2027, 1)).success).toBe(true);
    expect(() => liveEditionId(2027, 5)).toThrow();
  });

  it('with the published rules, a 2027 quarter has no new rules and produces no tasks', () => {
    expect(newRulesIn(2027, 1)).toEqual([]);
    expect(liveCandidateCells(2027, 1)).toEqual([]);
    const set = generateLiveSet({ year: 2027, quarter: 1, randomnessHex: RANDOMNESS, salt: SALT });
    expect(set.instances).toEqual([]);
    expect(liveCommitment(2027, 1, SALT).new_rules).toEqual([]);
  });

  it('a synthetic 2027 rule makes its cells candidates, but 2026-dated generators yield nothing until they are updated', () => {
    const packs = shifted('2027-01-01', '2027-12-31');
    const cells = liveCandidateCells(2027, 1, packs);
    expect(cells.map((c) => `${c.spec.generator}/${c.territory}`).sort()).toEqual(['ES-BI', 'ES-CN', 'ES-COMUN', 'ES-NA', 'ES-SS', 'ES-VI'].map((t) => `fixed_asset_disposal/${t}`));
    const set = generateLiveSet({ year: 2027, quarter: 1, randomnessHex: RANDOMNESS, salt: SALT, target: 12, packs });
    expect(set.instances).toEqual([]);
    expect(set.skipped).toHaveLength(6);
    for (const s of set.skipped) expect(s.reason).toMatch(/outside the window/);
    const c = liveCommitment(2027, 1, SALT, { chain: 'drand default (api.drand.sh)', round: 9 }, packs);
    expect(c.edition).toBe('v1.0-live-2027-T1');
    expect(c.new_rules.map((r) => r.id)).toEqual(Array(6).fill('pgc.disposal.nrv2'));
    expect(c.new_rules[0]!.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(c)).not.toContain(SALT.toString('hex'));
  });

  it('a synthetic quarter the generators can date draws a valid, deterministic Live split with its own ids and manifest', () => {
    const packs = shifted('2026-10-01', '2026-12-31');
    const set = generateLiveSet({ year: 2026, quarter: 4, randomnessHex: RANDOMNESS, salt: SALT, target: 12, packs });
    expect(set.edition).toBe('v1.0-live-2026-T4');
    expect(set.instances.length).toBe(12);
    for (const g of set.instances) {
      expect(g.case.split).toBe('live');
      expect(g.case.edition).toBe('v1.0-live-2026-T4');
      expect(g.case.licence).toBe('closed');
      expect(g.case_id).toMatch(/-L\d{4}$/);
      expect(g.casePath).toContain('live-1.0-2026-T4');
      expect(g.case.review.status).toBe('draft');
    }
    expect(new Set(set.instances.map((g) => g.case_id)).size).toBe(12);
    const again = generateLiveSet({ year: 2026, quarter: 4, randomnessHex: RANDOMNESS, salt: SALT, target: 12, packs });
    expect(again.instances.map((g) => g.expectedText)).toEqual(set.instances.map((g) => g.expectedText));
    const other = generateLiveSet({ year: 2026, quarter: 4, randomnessHex: RANDOMNESS, salt: Buffer.from('another-live-salt-of-length'), target: 12, packs });
    expect(other.instances.map((g) => g.fixtureText)).not.toEqual(set.instances.map((g) => g.fixtureText));
    const m = manifestFor(set.instances, '1.0.0', '0.2.0', set.edition);
    expect(m.edition).toBe('v1.0-live-2026-T4');
    expect(m.cases.every((c) => c.split === 'live')).toBe(true);
  });
});
