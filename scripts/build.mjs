#!/usr/bin/env node
// Compiles src/ to dist/ (JavaScript + type declarations) so the package runs from node_modules, where Node does not
// strip TypeScript types. The sources use extensionless relative imports and plain JSON imports; after tsc this
// script rewrites them to what Node's ESM loader needs:
//   './schema'        → './schema.js'
//   './families'      → './families/index.js'
//   './weights.v1.json' → './weights.v1.json' with { type: 'json' }
// Usage: node scripts/build.mjs
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'src');
const DIST = join(ROOT, 'dist');

rmSync(DIST, { recursive: true, force: true });
const tsc = join(ROOT, 'node_modules', '.bin', 'tsc');
execFileSync(tsc, ['-p', join(ROOT, 'tsconfig.build.json')], { stdio: 'inherit', cwd: ROOT });

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

// JSON files imported by the sources: tsc does not always copy them, so copy every one under src/.
for (const f of walk(SRC).filter((p) => p.endsWith('.json'))) copyFileSync(f, join(DIST, relative(SRC, f)));

/** Maps a relative specifier written in `fromFile` (a dist file) to the one Node needs. */
function rewrite(spec, fromFile) {
  if (!spec.startsWith('./') && !spec.startsWith('../')) return null;
  if (/\.(m?js|json)$/.test(spec)) return { spec, json: spec.endsWith('.json') };
  const srcDir = join(SRC, relative(DIST, dirname(fromFile)));
  const base = join(srcDir, spec);
  if (existsSync(`${base}.ts`)) return { spec: `${spec}.js`, json: false };
  if (existsSync(join(base, 'index.ts'))) return { spec: `${spec}/index.js`, json: false };
  throw new Error(`${relative(ROOT, fromFile)}: cannot resolve ${spec}`);
}

const SPEC = /(\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)(['"])(\.{1,2}\/[^'"]+)\2/g;
let rewritten = 0;
for (const file of walk(DIST).filter((p) => p.endsWith('.js') || p.endsWith('.d.ts'))) {
  const text = readFileSync(file, 'utf8');
  const isJs = file.endsWith('.js');
  const out = text.replace(SPEC, (all, lead, q, spec) => {
    const r = rewrite(spec, file);
    if (r === null) return all;
    rewritten++;
    const attr = r.json && isJs && !lead.includes('(') ? ' with { type: \'json\' }' : '';
    return `${lead}${q}${r.spec}${q}${attr}`;
  });
  if (out !== text) writeFileSync(file, out);
}

// Guard: a dynamic JSON import would need the attribute too; none is expected.
for (const file of walk(DIST).filter((p) => p.endsWith('.js'))) {
  if (/import\(\s*['"][^'"]+\.json['"]\s*\)/.test(readFileSync(file, 'utf8'))) throw new Error(`${file}: dynamic JSON import without attribute`);
}
console.log(`dist/ built: ${walk(DIST).length} files, ${rewritten} import specifiers rewritten`);
