import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { loadManifest, validateManifest, validateManifests } from '../manifest';
import { ExpectedSchema } from '../schema';
import { parse } from 'yaml';
import { PUBLIC_PLAN, planCells } from './families/index';
import { sha256 } from './generate';
import { editionCommitment, hiddenSeed, publicSeed, rulesSha256 } from './seeds';
import { HIDDEN_PLAN, composition, generateHiddenSet, generatePublicSet, manifestFor, writeSet } from './sets';

const PKG = join(import.meta.dirname, '..', '..');
const RANDOMNESS = 'a'.repeat(64); // a fixed stand-in for a drand round's randomness (no network in tests)
const SALT = Buffer.from('konttabench-test-salt-not-secret', 'utf8');
const tmp = mkdtempSync(join(tmpdir(), 'kb-sets-'));
afterAll(() => rmSync(tmp, { recursive: true, force: true }));

describe('seeds', () => {
  it('public seeds are a pure function of generator/territory/index', () => {
    expect(publicSeed('vat_quarter', 'ES-COMUN', 1)).toBe(publicSeed('vat_quarter', 'ES-COMUN', 1));
    expect(publicSeed('vat_quarter', 'ES-COMUN', 1)).not.toBe(publicSeed('vat_quarter', 'ES-COMUN', 2));
  });
  it('hidden seeds depend on randomness, salt, cell and index', () => {
    const s = hiddenSeed(RANDOMNESS, SALT, 'vat_quarter', 'ES-BI', 1);
    expect(hiddenSeed(RANDOMNESS, SALT, 'vat_quarter', 'ES-BI', 1)).toBe(s);
    expect(hiddenSeed('b'.repeat(64), SALT, 'vat_quarter', 'ES-BI', 1)).not.toBe(s);
    expect(hiddenSeed(RANDOMNESS, Buffer.from('another-salt-of-enough-length'), 'vat_quarter', 'ES-BI', 1)).not.toBe(s);
    expect(hiddenSeed(RANDOMNESS, SALT, 'vat_quarter', 'ES-SS', 1)).not.toBe(s);
    expect(() => hiddenSeed(RANDOMNESS, Buffer.from('short'), 'x', 'y', 1)).toThrow();
    expect(() => hiddenSeed('xyz', SALT, 'x', 'y', 1)).toThrow();
  });
  it('the commitment publishes hashes only, never the salt', () => {
    const c = editionCommitment(SALT, null, { chain: 'default', round: 123 });
    expect(c.salt_sha256).toBe(sha256(SALT.toString('utf8')));
    expect(JSON.stringify(c)).not.toContain(SALT.toString('utf8'));
    expect(c.rules_sha256).toBe(rulesSha256());
  });
});

describe('public set', () => {
  const pub = generatePublicSet();
  it('has 300 instances, unique ids and fixtures, every one draft', () => {
    expect(pub.length).toBe(300);
    expect(Object.values(PUBLIC_PLAN).length).toBe(52);
    expect(new Set(pub.map((g) => g.case_id)).size).toBe(300);
    expect(new Set(pub.map((g) => sha256(g.fixtureText))).size).toBe(300);
    for (const g of pub) expect(g.case.review.status).toBe('draft');
  });
  it('covers all six territories and both outcomes', () => {
    const terr = new Set(pub.map((g) => g.territory));
    expect([...terr].sort()).toEqual(['ES-BI', 'ES-CN', 'ES-COMUN', 'ES-NA', 'ES-SS', 'ES-VI']);
    const statuses = pub.map((g) => g.oracle.status);
    expect(statuses.filter((s) => s === 'needs_input').length).toBeGreaterThan(10);
    expect(composition(pub).vat_quarter!.total).toBe(10);
  });
  it('the committed public set is byte-identical to a regeneration (determinism)', () => {
    const m = loadManifest(join(PKG, 'manifests', 'v1.0', 'public.json'));
    expect(m.manifest_sha256).toBe(manifestFor(pub).manifest_sha256);
    for (const g of pub.slice(0, 300)) {
      expect(readFileSync(join(PKG, g.casePath), 'utf8')).toBe(g.caseText);
      expect(readFileSync(join(PKG, g.fixturePath), 'utf8')).toBe(g.fixtureText);
      expect(readFileSync(join(PKG, g.expectedPath), 'utf8')).toBe(g.expectedText);
    }
    expect(validateManifest(m, { baseDir: PKG })).toEqual({ ok: true, errors: [] });
  });
});

describe('hidden set', () => {
  const hidden = generateHiddenSet({ beaconRound: 123, randomnessHex: RANDOMNESS, salt: SALT });
  it('public and hidden fixtures share few exact imperfection or injection strings (template learnability)', () => {
    const KEYS = new Set(['note', 'missing_pages', 'annotation', 'nota', 'observaciones', 'comment', 'text']);
    const strings = (fixtureText: string): string[] => {
      const out: string[] = [];
      const visit = (v: unknown, k = ''): void => {
        if (typeof v === 'string' && KEYS.has(k)) out.push(v);
        else if (Array.isArray(v)) for (const x of v) visit(x, k);
        else if (v !== null && typeof v === 'object') for (const [kk, x] of Object.entries(v as Record<string, unknown>)) visit(x, kk);
      };
      visit(parse(fixtureText));
      return out;
    };
    // Short fact labels (under 50 characters, e.g. «Con paga extra», «Abono») state case facts, not imperfections.
    const long = (xs: string[]) => xs.filter((x) => x.length >= 50);
    const pub = new Set(long(generatePublicSet().flatMap((g) => strings(g.fixtureText))));
    const hid = long(hidden.flatMap((g) => strings(g.fixtureText)));
    expect(hid.length).toBeGreaterThan(200);
    const shared = hid.filter((h) => pub.has(h)).length / hid.length;
    expect(shared).toBeLessThan(0.05);
  });

  it('produces at least 600 distinct valid instances whose expected files re-check against the oracle', () => {
    expect(hidden.length).toBe(planCells(HIDDEN_PLAN).length);
    expect(hidden.length).toBe(900);
    // Balance: every generator gets three times its public share, in every territory it covers.
    const pubComp = composition(generatePublicSet());
    const hidComp = composition(hidden);
    for (const [g, row] of Object.entries(pubComp)) {
      expect(hidComp[g]!.total, g).toBe(3 * row.total!);
      for (const t of ['ES-COMUN', 'ES-VI', 'ES-BI', 'ES-SS', 'ES-NA', 'ES-CN']) expect(hidComp[g]![t] ?? 0, `${g} ${t}`).toBe(3 * (row[t] ?? 0));
    }
    expect(hidden.length).toBeGreaterThanOrEqual(600);
    expect(new Set(hidden.map((g) => sha256(g.fixtureText))).size).toBe(hidden.length);
    expect(new Set(hidden.map((g) => g.case.family_id)).size).toBe(hidden.length);
    for (const g of hidden) {
      expect(g.case.split).toBe('test');
      expect(g.case.licence).toBe('closed');
      const e = ExpectedSchema.parse(parse(g.expectedText));
      expect(e.status).toBe(g.oracle.status);
      expect(e.claims.map((c) => [c.metric, c.amount_minor])).toEqual(g.oracle.claims.map((c) => [c.metric, c.amount]));
    }
  });
  it('is deterministic for (randomness, salt) and disjoint from the public set', () => {
    const again = generateHiddenSet({ beaconRound: 123, randomnessHex: RANDOMNESS, salt: SALT, plan: { vat_quarter: 2, cash_forecast: 2 } });
    const sameCells = hidden.filter((g) => again.some((x) => x.case_id === g.case_id));
    for (const x of again) expect(sameCells.find((g) => g.case_id === x.case_id)!.fixtureText).toBe(x.fixtureText);
    const pubFamilies = new Set(generatePublicSet().map((g) => g.case.family_id));
    expect(hidden.some((g) => pubFamilies.has(g.case.family_id))).toBe(false);
  });
  it('writes a manifest that validates, together with the public one', () => {
    const { path } = writeSet(tmp, hidden, 'manifest.json');
    const m = loadManifest(path);
    expect(validateManifest(m, { baseDir: tmp })).toEqual({ ok: true, errors: [] });
    const both = validateManifests([{ manifest: loadManifest(join(PKG, 'manifests', 'v1.0', 'public.json')), baseDir: PKG }, { manifest: m, baseDir: tmp }]);
    expect(both.errors).toEqual([]);
  });
});
