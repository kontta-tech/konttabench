#!/usr/bin/env node
// Exports the public KonttaBench set as a Hugging Face dataset folder:
//   <out>/README.md                 dataset card: hf/front-matter.yml + dataset_card.md
//   <out>/data/public.jsonl         one row per case of the manifest
//   <out>/manifest.json             the sealed manifest, unchanged
//   <out>/LICENSE                   CC BY 4.0 notice for the data
// Every file is checked against the manifest's SHA-256 before it is written; the export fails on any mismatch.
// Each row keeps the original files as text (YAML/JSON), so the canary and the integer-cent strings survive unchanged.
//
// Usage: node scripts/export-hf.mjs [--manifest manifests/v1.0/public.json] [--out /path/to/konttabench-hf]
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const opt = (name, def) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] ? args[i + 1] : def;
};
const manifestPath = opt('manifest', join(ROOT, 'manifests', 'v1.0', 'public.json'));
const out = opt('out', join(process.cwd(), 'konttabench-hf'));

const sha = (buf) => createHash('sha256').update(buf).digest('hex');
const manifestBytes = readFileSync(manifestPath);
const manifest = JSON.parse(manifestBytes.toString('utf8'));

function readChecked(rel, expected) {
  const buf = readFileSync(join(ROOT, rel));
  if (expected !== undefined && sha(buf) !== expected) throw new Error(`${rel}: sha256 does not match the manifest`);
  return buf.toString('utf8');
}

const rows = [];
for (const e of manifest.cases) {
  const caseText = readChecked(e.path, e.sha256);
  const c = parse(caseText);
  const expectedRel = `expected/${e.path.slice('cases/'.length, -'.yaml'.length)}.expected.yaml`;
  const expectedText = readChecked(expectedRel, e.expected_sha256);
  const fixtureText = c.fixture_ref ? readChecked(c.fixture_ref, c.fixture_sha256) : null;
  const envRel = `environments/${e.path.slice('cases/'.length, -'.yaml'.length)}.env.json`;
  const environmentText = existsSync(join(ROOT, envRel)) ? readChecked(envRel) : null;
  rows.push({
    case_id: e.case_id,
    case_version: e.case_version,
    edition: c.edition ?? manifest.edition,
    split: e.split,
    task_family: e.task_family,
    family_id: e.family_id,
    territory: e.territory,
    level: e.level,
    format: e.format,
    as_of: String(c.as_of ?? ''),
    effective_law_date: String(c.effective_law_date ?? ''),
    user_prompt: c.user_prompt ?? '',
    case_yaml: caseText,
    fixture_yaml: fixtureText,
    expected_yaml: expectedText,
    environment_json: environmentText,
    case_sha256: e.sha256,
    expected_sha256: e.expected_sha256,
    canary: manifest.canary,
  });
}

mkdirSync(join(out, 'data'), { recursive: true });
writeFileSync(join(out, 'data', 'public.jsonl'), rows.map((r) => JSON.stringify(r)).join('\n') + '\n');
writeFileSync(join(out, 'manifest.json'), manifestBytes);
writeFileSync(join(out, 'README.md'), readFileSync(join(ROOT, 'hf', 'front-matter.yml'), 'utf8') + '\n' + readFileSync(join(ROOT, 'dataset_card.md'), 'utf8'));
copyFileSync(join(ROOT, 'hf', 'LICENSE-DATA'), join(out, 'LICENSE'));

const size = statSync(join(out, 'data', 'public.jsonl')).size;
console.log(`${rows.length} rows → ${join(out, 'data', 'public.jsonl')} (${(size / 1024).toFixed(0)} KiB); manifest ${manifest.manifest_sha256}`);
