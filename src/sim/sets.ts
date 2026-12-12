import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { CANARY } from '../canary';
import { weightsSha256 } from '../dimensions';
import { sealManifest } from '../manifest';
import type { Manifest } from '../manifest';
import { FAMILIES, PUBLIC_PLAN, planCells } from './families/index';
import { generateInstance, sha256 } from './generate';
import type { GeneratedInstance } from './generate';
import { hiddenSeed, publicSeed } from './seeds';
import { SIM_TERRITORIES } from './types';

export const EDITION = 'v1.0';
export const PUBLIC_SET_DIR = 'public-1.0';
export const CREATED_AT = '2026-12-12T12:00:00+01:00';

/** Hidden set of 1.0: three times the public plan (900 instances) unless a plan is given. */
export const HIDDEN_PLAN: Readonly<Record<string, number>> = Object.fromEntries(Object.entries(PUBLIC_PLAN).map(([k, v]) => [k, v * 3]));

export function generatePublicSet(plan: Readonly<Record<string, number>> = PUBLIC_PLAN): GeneratedInstance[] {
  return planCells(plan).map(({ spec, territory, index }) =>
    generateInstance({
      spec,
      territory,
      seed: publicSeed(spec.generator, territory, index),
      split: 'dev',
      index,
      seedOrigin: `public:${EDITION}:${spec.generator}:${territory}:${index}`,
      edition: EDITION,
      setDir: PUBLIC_SET_DIR,
      // Difficulties 1..5 in turn, shifted by territory so that small cells still cover every level per generator.
      difficulty: ((index - 1 + 2 * SIM_TERRITORIES.indexOf(territory)) % 5) + 1,
    }),
  );
}

export interface HiddenArgs {
  beaconRound: number;
  randomnessHex: string;
  salt: Uint8Array;
  plan?: Readonly<Record<string, number>>;
}

export function hiddenSetDir(round: number): string {
  return `hidden-1.0-r${round}`;
}

export function generateHiddenSet(a: HiddenArgs): GeneratedInstance[] {
  return planCells(a.plan ?? HIDDEN_PLAN).map(({ spec, territory, index }) =>
    generateInstance({
      spec,
      territory,
      seed: hiddenSeed(a.randomnessHex, a.salt, spec.generator, territory, index),
      split: 'test',
      index,
      seedOrigin: `drand:${a.beaconRound}:${spec.generator}:${territory}:${index}`,
      edition: EDITION,
      setDir: hiddenSetDir(a.beaconRound),
    }),
  );
}

export function manifestFor(instances: readonly GeneratedInstance[], datasetVersion = '1.0.0', harnessMin = '0.2.0', edition: string = EDITION): Manifest {
  return sealManifest({
    benchmark: 'KonttaBench',
    edition,
    dataset_version: datasetVersion,
    harness_min_version: harnessMin,
    weights_ref: 'src/weights.v1.json',
    weights_sha256: weightsSha256(),
    canary: CANARY,
    created_at: CREATED_AT,
    cases: instances.map((g) => ({
      case_id: g.case_id,
      case_version: g.case.case_version,
      path: g.casePath,
      sha256: sha256(g.caseText),
      expected_sha256: sha256(g.expectedText),
      split: g.case.split,
      task_family: g.case.task_family,
      family_id: g.case.family_id,
      territory: g.case.territory,
      level: g.case.level,
      format: g.case.format,
    })),
  });
}

/** Writes cases, fixtures, expected files and the manifest under `root`. Returns the manifest path. */
export function writeSet(root: string, instances: readonly GeneratedInstance[], manifestRel: string, edition: string = EDITION): { manifest: Manifest; path: string } {
  for (const g of instances) {
    for (const [rel, text] of [[g.casePath, g.caseText], [g.fixturePath, g.fixtureText], [g.expectedPath, g.expectedText], ...(g.envPath !== undefined && g.envText !== undefined ? [[g.envPath, g.envText] as const] : [])] as const) {
      const abs = join(root, rel);
      mkdirSync(dirname(abs), { recursive: true });
      writeFileSync(abs, text);
    }
  }
  const manifest = manifestFor(instances, '1.0.0', '0.2.0', edition);
  const path = join(root, manifestRel);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${JSON.stringify(manifest, null, 2)}\n`);
  return { manifest, path };
}

/** Composition of a set by generator, territory, difficulty and expected status (for the report). */
export function composition(instances: readonly GeneratedInstance[]): Record<string, Record<string, number>> {
  const out: Record<string, Record<string, number>> = {};
  for (const g of instances) {
    const row = (out[g.generator] ??= {});
    row[g.territory] = (row[g.territory] ?? 0) + 1;
    row[`d${g.difficulty}`] = (row[`d${g.difficulty}`] ?? 0) + 1;
    row[g.oracle.status] = (row[g.oracle.status] ?? 0) + 1;
    row.total = (row.total ?? 0) + 1;
  }
  return out;
}

export { FAMILIES };
