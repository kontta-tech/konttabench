#!/usr/bin/env node
// KonttaBench CLI. From an installed package it runs the compiled dist/ (built by `npm run build`, shipped in the
// npm tarball). In a source checkout without dist/ it runs the TypeScript sources directly on Node (>= 22.18,
// type stripping); two in-process hooks then make the source tree importable without a build step:
//  - extensionless relative imports (`./schema`) resolve to `./schema.ts`;
//  - JSON imports without an import attribute load as an ES module exporting the parsed JSON.
import { existsSync, readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const dist = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
const useDist = existsSync(dist) && process.env.KONTTABENCH_FROM_SOURCE !== '1';

if (!useDist) registerHooks({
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

const entry = useDist ? dist : fileURLToPath(new URL('../src/cli.ts', import.meta.url));
const { main } = await import(pathToFileURL(entry).href);
const code = await main(process.argv.slice(2), {
  out: (s) => process.stdout.write(s),
  err: (s) => process.stderr.write(s),
  readStdin: async () => {
    const chunks = [];
    for await (const c of process.stdin) chunks.push(c);
    return Buffer.concat(chunks).toString('utf8');
  },
});
process.exitCode = code;
