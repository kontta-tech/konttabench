/**
 * Writes `coverage.json` (generator × territory coverage of KonttaBench 1.0 and public-set counts) from the code.
 *
 *   node scripts/coverage.ts           write coverage.json
 *   node scripts/coverage.ts --check   fail if the committed coverage.json differs from a regeneration
 *
 * Runs on plain Node (type stripping). The simulator sources use extensionless relative imports, so the same
 * resolve hook as `bin/konttabench.mjs` is registered before importing them.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { dirname, join } from 'node:path';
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
      const text = readFileSync(fileURLToPath(url), 'utf8');
      return { format: 'module', source: `export default ${text};`, shortCircuit: true };
    }
    return nextLoad(url, context);
  },
});

const PACKAGE_DIR = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(PACKAGE_DIR, 'coverage.json');

const { coverageText } = (await import(pathToFileURL(join(PACKAGE_DIR, 'src/sim/coverage.ts')).href)) as { coverageText: () => string };
const text = coverageText();
if (process.argv.includes('--check')) {
  const current = existsSync(OUT) ? readFileSync(OUT, 'utf8') : '';
  if (current !== text) {
    process.stderr.write('coverage.json is out of date: run node scripts/coverage.ts\n');
    process.exitCode = 1;
  } else process.stdout.write('coverage.json is up to date\n');
} else {
  writeFileSync(OUT, text);
  process.stdout.write(`wrote ${OUT}\n`);
}
