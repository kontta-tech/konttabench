import { existsSync, readFileSync } from 'node:fs';
import { isAbsolute, relative, resolve } from 'node:path';
import { parse as parseYaml } from 'yaml';
import type { ManifestCaseEntryT } from './manifest';
import { expectedPathFor, sha256Hex } from './manifest';
import { CaseSchema, ExpectedSchema } from './schema';
import type { BenchCase, Expected } from './schema';
import type { PublicCaseView } from './types';
import { environmentPathFor } from './env/workspace';
import type { Workspace } from './env/workspace';

export type CaseBundle =
  | { ok: true; case: BenchCase; expected: Expected; fixtureText: string; workspace?: Workspace }
  | { ok: false; case?: BenchCase; reason: string };

function inside(baseDir: string, rel: string): string | undefined {
  if (isAbsolute(rel) || rel.includes('\\') || rel.split('/').includes('..')) return undefined;
  const abs = resolve(baseDir, rel);
  const back = relative(resolve(baseDir), abs);
  return back.startsWith('..') || isAbsolute(back) ? undefined : abs;
}

/**
 * Loads a manifest entry's case, its expected file and its fixture. Any problem (missing file,
 * schema error, hash mismatch, missing expected in a public manifest) makes the case
 * `invalid_case` for everyone: it leaves every denominator.
 */
export function loadCaseBundle(baseDir: string, e: ManifestCaseEntryT): CaseBundle {
  const caseAbs = inside(baseDir, e.path);
  if (caseAbs === undefined || !existsSync(caseAbs)) return { ok: false, reason: `case file ${e.path} not found` };
  const caseBytes = readFileSync(caseAbs);
  if (sha256Hex(caseBytes) !== e.sha256) return { ok: false, reason: `sha256 mismatch for ${e.path}` };
  const parsed = CaseSchema.safeParse(parseYaml(caseBytes.toString('utf8')));
  if (!parsed.success) return { ok: false, reason: `case schema: ${parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}` };
  const c = parsed.data;

  const expRel = expectedPathFor(e.path);
  const expAbs = expRel === undefined ? undefined : inside(baseDir, expRel);
  if (expAbs === undefined || !existsSync(expAbs)) return { ok: false, case: c, reason: 'expected file not available' };
  const expBytes = readFileSync(expAbs);
  if (e.expected_sha256 !== undefined && sha256Hex(expBytes) !== e.expected_sha256) return { ok: false, case: c, reason: `expected_sha256 mismatch for ${expRel}` };
  const exp = ExpectedSchema.safeParse(parseYaml(expBytes.toString('utf8')));
  if (!exp.success) return { ok: false, case: c, reason: `expected schema: ${exp.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}` };

  const fixAbs = inside(baseDir, c.fixture_ref);
  if (fixAbs === undefined || !existsSync(fixAbs)) return { ok: false, case: c, reason: `fixture ${c.fixture_ref} not found` };
  const fixtureText = readFileSync(fixAbs, 'utf8');
  if (sha256Hex(fixtureText) !== c.fixture_sha256) return { ok: false, case: c, reason: `fixture_sha256 mismatch for ${c.fixture_ref}` };
  if (c.tools_env === undefined) return { ok: true, case: c, expected: exp.data, fixtureText };
  // Environment case: the workspace file sits next to the expected one (never shown to the candidate).
  const envRel = environmentPathFor(e.path);
  const envAbs = envRel === undefined ? undefined : inside(baseDir, envRel);
  if (envAbs === undefined || !existsSync(envAbs)) return { ok: false, case: c, reason: 'environment file not available' };
  const envText = readFileSync(envAbs, 'utf8');
  if (c.environment_sha256 === undefined || sha256Hex(envText) !== c.environment_sha256) return { ok: false, case: c, reason: `environment_sha256 mismatch for ${envRel}` };
  return { ok: true, case: c, expected: exp.data, fixtureText, workspace: JSON.parse(envText) as Workspace };
}

/**
 * Allow-list of the case fields a candidate may see (pinned by a test). A field added to
 * `CaseSchema` stays hidden until it is added here on purpose.
 */
export const PUBLIC_CASE_FIELDS = [
  'case_id', 'case_version', 'edition', 'task_family', 'family_id', 'split', 'test_subsplit', 'format', 'level', 'difficulty',
  'primary_dimension', 'secondary_dimensions', 'jurisdiction', 'territory', 'as_of', 'effective_law_date', 'fiscal_year',
  'tax_period', 'locale', 'translation_of', 'executable_from', 'metamorphic_of', 'risk', 'severity_codes', 'licence', 'canary',
  'fixture_ref', 'fixture_sha256', 'user_prompt', 'allowed_capabilities', 'tools_env', 'scorers',
] as const;
export const PUBLIC_PROVENANCE_FIELDS = ['source', 'generator'] as const;

/** Builds the candidate's view from the allow-lists: `oracle`, `review` and private provenance never reach it. */
export function toPublicView(c: BenchCase): PublicCaseView {
  const view: Record<string, unknown> = {};
  for (const k of PUBLIC_CASE_FIELDS) if (c[k] !== undefined) view[k] = c[k];
  const provenance: Record<string, unknown> = {};
  for (const k of PUBLIC_PROVENANCE_FIELDS) if (c.provenance[k] !== undefined) provenance[k] = c.provenance[k];
  view.provenance = provenance;
  return view as PublicCaseView;
}

/** `ola-N` → N; anything else → undefined (the case is then `invalid_case`). */
export function olaNumber(tag: string): number | undefined {
  const m = /^ola-(\d+)$/.exec(tag);
  return m ? Number(m[1]) : undefined;
}
