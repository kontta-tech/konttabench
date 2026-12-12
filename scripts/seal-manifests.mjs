#!/usr/bin/env node
// Regenerates manifests/v0.1/{smoke,dev}.json, manifests/v0.1.1/smoke.json and manifests/v0.1-parity/dev.json (smoke: the eleven preregistered cases; dev: those plus K, L, M) from the case files on disk (sha256 of each case and expected file,
// weights_sha256, manifest_sha256). Run from anywhere: `node packages/bench/scripts/seal-manifests.mjs`.
// Same in-process hooks as bin/konttabench.mjs, so the TypeScript sources load on plain Node.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

registerHooks({
  resolve(specifier, context, nextResolve) {
    if ((specifier.startsWith('./') || specifier.startsWith('../')) && !/\.[cm]?[jt]s$|\.json$/.test(specifier) && context.parentURL) {
      const candidate = new URL(`${specifier}.ts`, context.parentURL);
      if (existsSync(fileURLToPath(candidate))) return { url: candidate.href, shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url.startsWith('file:') && url.endsWith('.json')) {
      return { format: 'module', source: `export default ${readFileSync(fileURLToPath(url), 'utf8')};`, shortCircuit: true };
    }
    return nextLoad(url, context);
  },
});

const { D1_DEV_IDS, D1_IDS, d1Manifest, parityManifest } = await import(pathToFileURL(fileURLToPath(new URL('../src/testkit.ts', import.meta.url))).href);
// smoke.json is preregistered (the v0.1 D1 runs used it): it stays on the original eleven cases.
// dev needs harness 0.1.1: K, L and M use expected fields (agent_figures, required_questions, forbidden_identifiers) older harnesses reject.
// v0.1.1 (Ola 1b Task 18): the same eleven cases with the same case and expected hashes, a new data edition re-run under
// its own preregistration. It needs harness 0.1.2 (paid runs carry preregistration_sha256 on every row).
for (const [edition, name, ids, min, createdAt] of [
  ['v0.1', 'smoke', D1_IDS, '0.1.0', undefined],
  ['v0.1', 'dev', D1_DEV_IDS, '0.1.1', undefined],
  ['v0.1.1', 'smoke', D1_IDS, '0.1.2', '2026-12-11T12:00:00+01:00'],
]) {
  const m = d1Manifest(ids, min, edition, createdAt);
  const dir = fileURLToPath(new URL(`../manifests/${edition}/`, import.meta.url));
  mkdirSync(dir, { recursive: true });
  writeFileSync(`${dir}${name}.json`, `${JSON.stringify(m, null, 2)}\n`);
  console.log(`${edition}/${name}: ${m.cases.length} cases, manifest_sha256 ${m.manifest_sha256}`);
}
// Ola 3 Task 28: the channel-parity edition (variant J executable from Ola 3), apart from the frozen editions above.
{
  const m = parityManifest();
  const dir = fileURLToPath(new URL('../manifests/v0.1-parity/', import.meta.url));
  mkdirSync(dir, { recursive: true });
  writeFileSync(`${dir}dev.json`, `${JSON.stringify(m, null, 2)}\n`);
  console.log(`v0.1-parity/dev: ${m.cases.length} cases, manifest_sha256 ${m.manifest_sha256}`);
}
