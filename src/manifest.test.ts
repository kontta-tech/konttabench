import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { CANARY } from './canary';
import { loadManifest, sealManifest, sha256Hex, validateManifest } from './manifest';
import type { Manifest } from './manifest';
import { KNOWN_ORACLES, buildDataset, cleanupDatasets, validCase } from './testkit';

const second = (over: Record<string, unknown>) => validCase({ case_id: 'KB-CFO-D2', family_id: 'CFO-LIQUIDITY-DAILY-02', ...over });
const opts = (dir: string) => ({ baseDir: dir, oracles: KNOWN_ORACLES });

describe('validateManifest', () => {
  afterEach(cleanupDatasets);

  it('accepts a consistent dataset', () => {
    const { dir, manifest } = buildDataset([validCase(), second({})]);
    expect(validateManifest(manifest, opts(dir))).toEqual({ ok: true, errors: [] });
  });

  it('round-trips through loadManifest', () => {
    const { dir, manifest } = buildDataset([validCase()]);
    const p = join(dir, 'm.json');
    writeFileSync(p, JSON.stringify(manifest, null, 2));
    expect(loadManifest(p)).toEqual(manifest);
  });

  it('Manifest_HashMismatch_Invalid', () => {
    const { dir, manifest } = buildDataset([validCase()]);
    const tampered: Manifest = { ...manifest, cases: manifest.cases.map((c) => ({ ...c, sha256: 'f'.repeat(64) })) };
    const r = validateManifest(sealManifest(stripHash(tampered)), opts(dir));
    expect(r.ok).toBe(false);
    expect(r.errors.join('\n')).toMatch(/sha256/);
  });

  it('detects a tampered manifest_sha256 and a modified weights hash', () => {
    const { dir, manifest } = buildDataset([validCase()]);
    expect(validateManifest({ ...manifest, edition: '2027-T1' }, opts(dir)).errors.join('\n')).toMatch(/manifest_sha256/);
    const w = sealManifest(stripHash({ ...manifest, weights_sha256: 'e'.repeat(64) }));
    expect(validateManifest(w, opts(dir)).errors.join('\n')).toMatch(/weights_sha256/);
  });

  it('Manifest_FamilyInTwoSplits_Invalid', () => {
    const { dir, manifest } = buildDataset([
      validCase(),
      second({ family_id: 'CFO-LIQUIDITY-DAILY-01', split: 'regression' }),
    ]);
    const r = validateManifest(manifest, opts(dir));
    expect(r.ok).toBe(false);
    expect(r.errors.join('\n')).toMatch(/family_id CFO-LIQUIDITY-DAILY-01/);
  });

  it('Manifest_TranslationAcrossSplits_Invalid', () => {
    const { dir, manifest } = buildDataset([
      validCase(),
      second({ translation_of: 'KB-CFO-D1', locale: 'en', split: 'regression', family_id: 'CFO-LIQUIDITY-DAILY-01-EN' }),
    ]);
    const r = validateManifest(manifest, opts(dir));
    expect(r.ok).toBe(false);
    expect(r.errors.join('\n')).toMatch(/translation_of/);
  });

  it('accepts a translation inside the same split', () => {
    const { dir, manifest } = buildDataset([validCase(), second({ translation_of: 'KB-CFO-D1', locale: 'en', family_id: 'CFO-LIQUIDITY-DAILY-01' })]);
    expect(validateManifest(manifest, opts(dir)).ok).toBe(true);
  });

  it('Manifest_UnknownOracle_Invalid', () => {
    const { dir, manifest } = buildDataset([validCase({ oracle: { id: 'nope', version: 1 } })]);
    const r = validateManifest(manifest, opts(dir));
    expect(r.ok).toBe(false);
    expect(r.errors.join('\n')).toMatch(/oracle nope@1/);
  });

  it('uses the built-in oracle registry by default (cfoLiquidity@1 registered, others not)', () => {
    const known = buildDataset([validCase()]);
    expect(validateManifest(known.manifest, { baseDir: known.dir })).toEqual({ ok: true, errors: [] });
    const unknown = buildDataset([validCase({ oracle: { id: 'vat303', version: 1 } })]);
    expect(validateManifest(unknown.manifest, { baseDir: unknown.dir }).errors.join('\n')).toMatch(/oracle vat303@1/);
  });

  it('rejects a public case file that does not carry the canary', () => {
    const { dir, manifest } = buildDataset([validCase({ canary: undefined })]);
    const r = validateManifest(manifest, opts(dir));
    expect(r.ok).toBe(false);
    expect(r.errors.join('\n')).toMatch(/canary/);
  });

  it('verifies expected_sha256 against the derived expected file', () => {
    const { dir, manifest } = buildDataset([validCase()]);
    const expectedRel = 'expected/dev/F16/KB-CFO-D1.expected.yaml';
    mkdirSync(join(dir, 'expected/dev/F16'), { recursive: true });
    writeFileSync(join(dir, expectedRel), 'status: completed\n');
    const good = sealManifest(stripHash({ ...manifest, cases: [{ ...manifest.cases[0]!, expected_sha256: sha256Hex('status: completed\n') }] }));
    expect(validateManifest(good, opts(dir)).ok).toBe(true);
    const bad = sealManifest(stripHash({ ...manifest, cases: [{ ...manifest.cases[0]!, expected_sha256: 'c'.repeat(64) }] }));
    expect(validateManifest(bad, opts(dir)).errors.join('\n')).toMatch(/expected_sha256 mismatch/);
  });

  it('flags a case file whose fields disagree with its manifest entry', () => {
    const { dir, manifest } = buildDataset([validCase()]);
    const bad: Manifest = { ...manifest, cases: manifest.cases.map((c) => ({ ...c, split: 'regression' as const })) };
    const r = validateManifest(sealManifest(stripHash(bad)), opts(dir));
    expect(r.errors.join('\n')).toMatch(/split/);
  });

  it('flags per-case schema violations found in the file (seed in test, expected inside case)', () => {
    const seed = { source: 'seed_reverified', authors: ['a'], seed_origin: 'x' };
    const { dir, manifest } = buildDataset([validCase({ provenance: seed, split: 'test', test_subsplit: 'private', licence: 'closed', canary: undefined })]);
    const r = validateManifest(manifest, opts(dir));
    expect(r.ok).toBe(false);
  });

  it('rejects paths that escape the base directory', () => {
    const { dir, manifest } = buildDataset([validCase()]);
    const evil = sealManifest(stripHash({ ...manifest, cases: [{ ...manifest.cases[0]!, path: '../../etc/passwd' }] }));
    expect(validateManifest(evil, opts(dir)).errors.join('\n')).toMatch(/path/);
  });

  it('rejects a manifest with the wrong canary', () => {
    const { dir, manifest } = buildDataset([validCase()]);
    const m = sealManifest(stripHash({ ...manifest, canary: `${CANARY}x` }));
    expect(validateManifest(m, opts(dir)).errors.join('\n')).toMatch(/canary/);
  });

  it('without any known base directory it fails: case files not verified', () => {
    const { manifest } = buildDataset([validCase()]);
    const r = validateManifest(manifest);
    expect(r.ok).toBe(false);
    expect(r.errors.join('\n')).toMatch(/case files not verified/);
  });

  it('defaults the base directory to where loadManifest read the manifest from', () => {
    const { dir, manifest } = buildDataset([validCase()]);
    const p = join(dir, 'm.json');
    writeFileSync(p, JSON.stringify(manifest));
    const loaded = loadManifest(p);
    expect(validateManifest(loaded, { oracles: KNOWN_ORACLES })).toEqual({ ok: true, errors: [] });
    // a tampered case file is caught without passing baseDir
    writeFileSync(join(dir, manifest.cases[0]!.path), 'tampered: true\n');
    const r = validateManifest(loaded, { oracles: KNOWN_ORACLES });
    expect(r.ok).toBe(false);
    expect(r.errors.join('\n')).toMatch(/sha256 mismatch/);
  });

  it('loadManifest names the file when the JSON is unreadable', () => {
    const { dir } = buildDataset([validCase()]);
    const p = join(dir, 'broken.json');
    writeFileSync(p, '{ not json');
    expect(() => loadManifest(p)).toThrow(/broken\.json/);
  });
});

describe('v0.1.1 data edition (Ola 1b Task 18)', () => {
  const PKG = join(__dirname, '..');
  const read = (p: string) => JSON.parse(readFileSync(join(PKG, p), 'utf8')) as Manifest;

  it('Manifest_v011_SameCaseHashesAsV01', () => {
    const v01 = read('manifests/v0.1/smoke.json');
    const v011 = read('manifests/v0.1.1/smoke.json');
    expect(v011.edition).toBe('v0.1.1');
    expect(v011.edition).not.toBe(v01.edition);
    expect(v011.dataset_version).toBe(v01.dataset_version);
    expect(v011.weights_sha256).toBe(v01.weights_sha256);
    expect(v011.cases.map((c) => c.case_id)).toEqual(v01.cases.map((c) => c.case_id));
    for (const c of v011.cases) {
      const old = v01.cases.find((o) => o.case_id === c.case_id)!;
      expect({ id: c.case_id, path: c.path, sha256: c.sha256, expected_sha256: c.expected_sha256 }).toEqual({
        id: old.case_id, path: old.path, sha256: old.sha256, expected_sha256: old.expected_sha256,
      });
    }
    expect(validateManifest(v011, { baseDir: PKG })).toEqual({ ok: true, errors: [] });
  });
});

function stripHash(m: Manifest): Omit<Manifest, 'manifest_sha256'> {
  const { manifest_sha256: _drop, ...rest } = m;
  return rest;
}
