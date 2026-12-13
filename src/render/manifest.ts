/**
 * Modality manifest: the companion of a case manifest that records, per case, the modalities it can take,
 * the one it is served in, and the sha256 of the served fixture text and of every rendered file. It is
 * bound to the case manifest by `base_manifest_sha256` and sealed like it (sha256 of its canonical JSON),
 * so the case files, the expected files and the case manifest itself never change.
 */
import { existsSync, readFileSync } from 'node:fs';
import { isAbsolute, relative, resolve } from 'node:path';
import { parse as parseYaml } from 'yaml';
import { z } from 'zod';
import type { Manifest } from '../manifest';
import { computeManifestSha256, sha256Hex } from '../manifest';
import { CaseId, CaseSchema, Edition, ModalitySchema, Semver, Sha256 } from '../schema';
import { analyzeFixture } from './model';
import type { Modality, RenderedCase } from './modality';
import { MODALITIES, MODALITY_WEIGHTS, RENDERER, assignModality, eligibleModalities, renderCase } from './modality';

const FileEntry = z
  .object({
    name: z.string().regex(/^[A-Za-z0-9_.-]+$/),
    media_type: z.string().min(1),
    sha256: Sha256,
    bytes: z.number().int().positive(),
    source: z.enum(['document', 'table']),
    section: z.string().min(1),
    doc_id: z.string().min(1).optional(),
    style: z.string().min(1),
  })
  .strict();

const Entry = z
  .object({
    case_id: CaseId,
    case_version: Semver,
    fixture_sha256: Sha256,
    eligible: z.array(ModalitySchema).min(1),
    modality: ModalitySchema,
    served_sha256: Sha256,
    files: z.array(FileEntry),
  })
  .strict();

export const ModalityManifestSchema = z
  .object({
    benchmark: z.literal('KonttaBench'),
    kind: z.literal('modalities'),
    edition: Edition,
    renderer: z.object({ id: z.literal(RENDERER.id), version: z.number().int().positive() }).strict(),
    base_manifest_sha256: Sha256,
    weights: z.record(ModalitySchema, z.number().int().min(0)),
    counts: z.record(ModalitySchema, z.number().int().min(0)),
    cases: z.array(Entry),
    manifest_sha256: Sha256,
  })
  .strict();

export type ModalityManifest = z.infer<typeof ModalityManifestSchema>;
export type ModalityEntry = z.infer<typeof Entry>;

function inside(baseDir: string, rel: string): string | undefined {
  if (isAbsolute(rel) || rel.includes('\\') || rel.split('/').includes('..')) return undefined;
  const abs = resolve(baseDir, rel);
  const back = relative(resolve(baseDir), abs);
  return back.startsWith('..') || isAbsolute(back) ? undefined : abs;
}

/** Reads a manifest entry's case and fixture, checking both hashes. */
export function readCaseFixture(baseDir: string, e: Manifest['cases'][number]): { caseId: string; caseVersion: string; fixtureText: string; fixtureSha256: string } {
  const abs = inside(baseDir, e.path);
  if (abs === undefined || !existsSync(abs)) throw new Error(`${e.case_id}: case file ${e.path} not found`);
  const bytes = readFileSync(abs);
  if (sha256Hex(bytes) !== e.sha256) throw new Error(`${e.case_id}: sha256 mismatch for ${e.path}`);
  const c = CaseSchema.parse(parseYaml(bytes.toString('utf8')));
  const fix = inside(baseDir, c.fixture_ref);
  if (fix === undefined || !existsSync(fix)) throw new Error(`${e.case_id}: fixture ${c.fixture_ref} not found`);
  const fixtureText = readFileSync(fix, 'utf8');
  if (sha256Hex(fixtureText) !== c.fixture_sha256) throw new Error(`${e.case_id}: fixture_sha256 mismatch for ${c.fixture_ref}`);
  return { caseId: c.case_id, caseVersion: c.case_version, fixtureText, fixtureSha256: c.fixture_sha256 };
}

export function entryFor(caseId: string, caseVersion: string, fixtureText: string, modality?: Modality): { entry: ModalityEntry; rendered: RenderedCase } {
  const fixtureSha256 = sha256Hex(fixtureText);
  const eligible = eligibleModalities(analyzeFixture(fixtureText));
  const m = modality ?? assignModality(caseId, fixtureSha256, eligible);
  const rendered = renderCase(fixtureText, caseId, m);
  return {
    rendered,
    entry: {
      case_id: caseId,
      case_version: caseVersion,
      fixture_sha256: fixtureSha256,
      eligible,
      modality: m,
      served_sha256: rendered.servedSha256,
      files: rendered.files.map((f) => ({
        name: f.name,
        media_type: f.media_type,
        sha256: f.sha256,
        bytes: f.bytes.length,
        source: f.source.kind,
        section: f.source.section,
        ...(f.source.kind === 'document' && f.source.doc_id !== undefined ? { doc_id: f.source.doc_id } : {}),
        style: f.style,
      })),
    },
  };
}

export function sealModalityManifest(m: Omit<ModalityManifest, 'manifest_sha256'>): ModalityManifest {
  return { ...m, manifest_sha256: computeManifestSha256(m as never) };
}

/** Assigns and renders every case of a manifest (seeded, reproducible) and seals the result. */
export function buildModalityManifest(manifest: Manifest, baseDir: string, onCase?: (e: ModalityEntry) => void): ModalityManifest {
  const cases: ModalityEntry[] = [];
  for (const e of manifest.cases) {
    const r = readCaseFixture(baseDir, e);
    const { entry } = entryFor(r.caseId, r.caseVersion, r.fixtureText);
    cases.push(entry);
    onCase?.(entry);
  }
  const counts = Object.fromEntries(MODALITIES.map((m) => [m, cases.filter((c) => c.modality === m).length])) as Record<Modality, number>;
  return sealModalityManifest({
    benchmark: 'KonttaBench',
    kind: 'modalities',
    edition: manifest.edition,
    renderer: { id: RENDERER.id, version: RENDERER.version },
    base_manifest_sha256: manifest.manifest_sha256,
    weights: { ...MODALITY_WEIGHTS },
    counts,
    cases,
  });
}

export function loadModalityManifest(path: string): ModalityManifest {
  const parsed = ModalityManifestSchema.safeParse(JSON.parse(readFileSync(path, 'utf8')));
  if (!parsed.success) throw new Error(`Invalid modality manifest ${path}: ${parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}`);
  return parsed.data;
}

/** Structural checks; with `rerender`, every case is rendered again and its hashes compared. */
export function validateModalityManifest(mm: ModalityManifest, manifest: Manifest, o: { baseDir?: string; rerender?: boolean } = {}): { ok: boolean; errors: string[] } {
  const errors: string[] = [];
  if (mm.manifest_sha256 !== computeManifestSha256(mm as never)) errors.push('manifest_sha256 does not match the modality manifest content');
  if (mm.base_manifest_sha256 !== manifest.manifest_sha256) errors.push('base_manifest_sha256 does not match the case manifest');
  if (mm.renderer.version !== RENDERER.version) errors.push(`renderer version ${mm.renderer.version} differs from this harness (${RENDERER.version})`);
  const byId = new Map(mm.cases.map((c) => [c.case_id, c]));
  for (const e of manifest.cases) {
    const m = byId.get(e.case_id);
    if (m === undefined) {
      errors.push(`${e.case_id}: missing from the modality manifest`);
      continue;
    }
    if (!m.eligible.includes(m.modality)) errors.push(`${e.case_id}: modality ${m.modality} is not one of its eligible modalities`);
    if (m.modality === 'text' && m.files.length > 0) errors.push(`${e.case_id}: a text case has no rendered files`);
    if (o.rerender === true && o.baseDir !== undefined) {
      try {
        const r = readCaseFixture(o.baseDir, e);
        if (r.fixtureSha256 !== m.fixture_sha256) errors.push(`${e.case_id}: fixture_sha256 differs from the modality manifest`);
        const again = entryFor(r.caseId, r.caseVersion, r.fixtureText, m.modality).entry;
        if (JSON.stringify(again) !== JSON.stringify(m)) errors.push(`${e.case_id}: rendering does not reproduce the recorded hashes`);
        if (assignModality(r.caseId, r.fixtureSha256, again.eligible) !== m.modality) errors.push(`${e.case_id}: modality differs from the seeded assignment`);
      } catch (err) {
        errors.push((err as Error).message);
      }
    }
  }
  if (mm.cases.length !== manifest.cases.length) errors.push('the modality manifest and the case manifest list a different number of cases');
  return { ok: errors.length === 0, errors };
}

/**
 * The input a candidate gets for a case in its recorded modality, rendered now and checked byte for byte
 * against the manifest. Throws when anything differs (the runner turns that into `invalid_case`).
 */
export function servedCase(entry: ModalityEntry, caseId: string, fixtureText: string, modality: Modality = entry.modality): RenderedCase {
  if (sha256Hex(fixtureText) !== entry.fixture_sha256) throw new Error(`modality: fixture of ${caseId} differs from the modality manifest`);
  const r = renderCase(fixtureText, caseId, modality);
  if (modality !== entry.modality) return r;
  if (r.servedSha256 !== entry.served_sha256) throw new Error(`modality: served text of ${caseId} does not match served_sha256`);
  const want = entry.files.map((f) => `${f.name}:${f.sha256}`).join(',');
  const got = r.files.map((f) => `${f.name}:${f.sha256}`).join(',');
  if (want !== got) throw new Error(`modality: rendered files of ${caseId} do not match the modality manifest`);
  return r;
}
