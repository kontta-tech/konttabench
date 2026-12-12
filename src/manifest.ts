import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, isAbsolute, relative, resolve } from 'node:path';
import { parse as parseYaml } from 'yaml';
import { z } from 'zod';
import { CANARY } from './canary';
import { weightsSha256 } from './dimensions';
import { ORACLE_REGISTRY, hasOracle } from './oracles/registry';
import type { OracleEntry } from './oracles/registry';
import { CaseId, CaseSchema, Edition, Format, Level, Semver, Sha256, Split, TaskFamily, Territory } from './schema';

const ManifestCaseEntry = z
  .object({
    case_id: CaseId,
    case_version: Semver,
    path: z.string().min(1),
    sha256: Sha256,
    /** Absent in the public manifests of test/live. */
    expected_sha256: Sha256.optional(),
    split: Split,
    task_family: TaskFamily,
    family_id: z.string().min(1),
    territory: Territory,
    level: Level,
    format: Format,
  })
  .strict();

export const ManifestSchema = z
  .object({
    benchmark: z.literal('KonttaBench'),
    edition: Edition,
    dataset_version: Semver,
    harness_min_version: Semver,
    weights_ref: z.string().min(1),
    weights_sha256: Sha256,
    policy_ref: z.string().min(1).optional(),
    canary: z.string().min(1),
    created_at: z.iso.datetime({ offset: true }),
    /** KonttaBench 1.0: tracks the edition is run in (model, agent, system). Absent in older manifests. */
    tracks: z.array(z.enum(['model', 'agent', 'system'])).min(1).optional(),
    cases: z.array(ManifestCaseEntry),
    manifest_sha256: Sha256,
  })
  .strict();

export type Manifest = z.infer<typeof ManifestSchema>;
export type ManifestCaseEntryT = z.infer<typeof ManifestCaseEntry>;

export function sha256Hex(data: string | Uint8Array): string {
  return createHash('sha256').update(data).digest('hex');
}

function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  if (value !== null && typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    const body = Object.keys(obj)
      .filter((k) => obj[k] !== undefined)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canonicalJson(obj[k])}`);
    return `{${body.join(',')}}`;
  }
  return JSON.stringify(value);
}

/** sha256 of the canonical (sorted-key, whitespace-free) JSON of the manifest without `manifest_sha256`. */
export function computeManifestSha256(m: Omit<Manifest, 'manifest_sha256'> | Manifest): string {
  const { manifest_sha256: _ignored, ...rest } = m as Manifest;
  return sha256Hex(canonicalJson(rest));
}

export function sealManifest(m: Omit<Manifest, 'manifest_sha256'>): Manifest {
  return { ...m, manifest_sha256: computeManifestSha256(m) };
}

/** Directory each loaded manifest came from; the default base for resolving its case paths. */
const LOADED_FROM = new WeakMap<object, string>();

export function loadManifest(path: string): Manifest {
  let json: unknown;
  try {
    json = JSON.parse(readFileSync(path, 'utf8'));
  } catch (err) {
    throw new Error(`Cannot read manifest ${path}: ${(err as Error).message}`);
  }
  const parsed = ManifestSchema.safeParse(json);
  if (!parsed.success) {
    throw new Error(`Invalid manifest ${path}: ${parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}`);
  }
  LOADED_FROM.set(parsed.data, dirname(resolve(path)));
  return parsed.data;
}

/** Directory `loadManifest` read this manifest from, if any. */
export function manifestDir(m: Manifest): string | undefined {
  return LOADED_FROM.get(m);
}

export interface ValidateOptions {
  /**
   * Directory the manifest's `path`s are relative to. Defaults to the directory the manifest was
   * loaded from by `loadManifest`. If neither is known the case files cannot be verified and the
   * result is `ok: false`.
   */
  baseDir?: string;
  /** Oracle registry to check `oracle.id@version` against. Defaults to the built-in one. */
  oracles?: readonly OracleEntry[];
}

export interface ValidationResult {
  ok: boolean;
  errors: string[];
}

/** `cases/<split>/<family>/X.yaml` -> `expected/<split>/<family>/X.expected.yaml`. */
export function expectedPathFor(casePath: string): string | undefined {
  if (!casePath.startsWith('cases/') || !casePath.endsWith('.yaml')) return undefined;
  return `expected/${casePath.slice('cases/'.length, -'.yaml'.length)}.expected.yaml`;
}

function resolveInside(baseDir: string, rel: string): string | undefined {
  if (isAbsolute(rel) || rel.includes('\\') || rel.split('/').includes('..')) return undefined;
  const abs = resolve(baseDir, rel);
  const back = relative(resolve(baseDir), abs);
  return back.startsWith('..') || isAbsolute(back) ? undefined : abs;
}

export function validateManifest(m: Manifest, opts: ValidateOptions = {}): ValidationResult {
  const errors: string[] = [];
  const oracles = opts.oracles ?? ORACLE_REGISTRY;

  if (m.manifest_sha256 !== computeManifestSha256(m)) errors.push('manifest_sha256 does not match the manifest content');
  if (m.weights_sha256 !== weightsSha256()) errors.push('weights_sha256 does not match src/weights.v1.json');
  if (m.canary !== CANARY) errors.push('canary does not match the KonttaBench canary');

  const seenIds = new Set<string>();
  const splitsByFamily = new Map<string, Set<string>>();
  const splitById = new Map<string, string>();
  for (const e of m.cases) {
    const key = `${e.case_id}@${e.case_version}`;
    if (seenIds.has(key)) errors.push(`duplicate case ${key}`);
    seenIds.add(key);
    splitById.set(e.case_id, e.split);
    const set = splitsByFamily.get(e.family_id) ?? new Set<string>();
    set.add(e.split);
    splitsByFamily.set(e.family_id, set);
  }
  for (const [family, splits] of splitsByFamily) {
    if (splits.size > 1) errors.push(`family_id ${family} appears in more than one split (${[...splits].sort().join(', ')})`);
  }

  const baseDir = opts.baseDir ?? LOADED_FROM.get(m);
  if (baseDir === undefined) {
    errors.push('case files not verified: no baseDir given and the manifest was not loaded from a file');
  } else {
    for (const e of m.cases) checkCaseFile(e, baseDir, oracles, splitById, errors);
  }
  return { ok: errors.length === 0, errors };
}

function checkCaseFile(
  e:ManifestCaseEntryT,
  baseDir: string,
  oracles: readonly OracleEntry[],
  splitById: Map<string, string>,
  errors: string[],
): void {
  const at = e.case_id;
  const abs = resolveInside(baseDir, e.path);
  if (abs === undefined) {
    errors.push(`${at}: path ${e.path} is not a relative path inside the dataset`);
    return;
  }
  if (!existsSync(abs)) {
    errors.push(`${at}: case file ${e.path} not found`);
    return;
  }
  const bytes = readFileSync(abs);
  if (sha256Hex(bytes) !== e.sha256) errors.push(`${at}: sha256 mismatch for ${e.path}`);

  if (e.expected_sha256 !== undefined) {
    const exp = expectedPathFor(e.path);
    const expAbs = exp === undefined ? undefined : resolveInside(baseDir, exp);
    if (expAbs === undefined || !existsSync(expAbs)) errors.push(`${at}: expected file for ${e.path} not found`);
    else if (sha256Hex(readFileSync(expAbs)) !== e.expected_sha256) errors.push(`${at}: expected_sha256 mismatch for ${exp}`);
  }

  let raw: unknown;
  try {
    raw = parseYaml(bytes.toString('utf8'));
  } catch (err) {
    errors.push(`${at}: ${e.path} is not valid YAML (${(err as Error).message})`);
    return;
  }
  const parsed = CaseSchema.safeParse(raw);
  if (!parsed.success) {
    for (const i of parsed.error.issues) errors.push(`${at}: ${e.path}: ${i.path.join('.') || '(root)'}: ${i.message}`);
    return;
  }
  const c = parsed.data;

  for (const k of ['case_id', 'case_version', 'split', 'task_family', 'family_id', 'territory', 'level', 'format'] as const) {
    if (c[k] !== e[k]) errors.push(`${at}: ${k} in ${e.path} (${String(c[k])}) differs from the manifest entry (${String(e[k])})`);
  }
  if (!hasOracle(c.oracle.id, c.oracle.version, oracles)) {
    errors.push(`${at}: oracle ${c.oracle.id}@${c.oracle.version} is not in the oracle registry`);
  }
  if (c.translation_of !== undefined) {
    const target = splitById.get(c.translation_of);
    if (target === undefined) errors.push(`${at}: translation_of ${c.translation_of} is not in this manifest`);
    else if (target !== c.split) errors.push(`${at}: translation_of ${c.translation_of} is in split ${target}, not ${c.split}`);
  }
}

/**
 * Validates several manifests together: each one on its own (`validateManifest`), plus the
 * cross-manifest rules that a single manifest cannot see: a `family_id` in more than one split,
 * the same `case_id@case_version` with different bytes, and a `translation_of` whose target sits
 * in another split. Note: the single-manifest check still requires a translation's target to be
 * in the same manifest, so a cross-manifest translation is reported by both levels.
 */
export function validateManifests(items: Array<{ manifest: Manifest; baseDir?: string; label?: string }>, oracles?: readonly OracleEntry[]): ValidationResult {
  const errors: string[] = [];
  const splitsByFamily = new Map<string, Set<string>>();
  const shaByCase = new Map<string, string>();
  const splitById = new Map<string, string>();
  const translations: Array<{ id: string; split: string; target: string; label: string }> = [];
  items.forEach((it, i) => {
    const label = it.label ?? `manifest[${i}]`;
    const r = validateManifest(it.manifest, { baseDir: it.baseDir, oracles });
    for (const e of r.errors) errors.push(`${label}: ${e}`);
    const baseDir = it.baseDir ?? LOADED_FROM.get(it.manifest);
    for (const e of it.manifest.cases) {
      const set = splitsByFamily.get(e.family_id) ?? new Set<string>();
      set.add(e.split);
      splitsByFamily.set(e.family_id, set);
      const key = `${e.case_id}@${e.case_version}`;
      const prev = shaByCase.get(key);
      if (prev !== undefined && prev !== e.sha256) errors.push(`${label}: ${key} has different bytes than in another manifest`);
      shaByCase.set(key, e.sha256);
      splitById.set(e.case_id, e.split);
      const abs = baseDir === undefined ? undefined : resolveInside(baseDir, e.path);
      if (abs === undefined || !existsSync(abs)) continue;
      try {
        const raw = parseYaml(readFileSync(abs, 'utf8')) as { translation_of?: unknown };
        if (typeof raw?.translation_of === 'string') translations.push({ id: e.case_id, split: e.split, target: raw.translation_of, label });
      } catch {
        // already reported by validateManifest
      }
    }
  });
  for (const [family, splits] of splitsByFamily) {
    if (splits.size > 1) errors.push(`across manifests: family_id ${family} appears in more than one split (${[...splits].sort().join(', ')})`);
  }
  for (const t of translations) {
    const target = splitById.get(t.target);
    if (target !== undefined && target !== t.split) errors.push(`across manifests: ${t.id} (${t.split}) is a translation of ${t.target} in split ${target}`);
  }
  return { ok: errors.length === 0, errors: [...new Set(errors)] };
}
