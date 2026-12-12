import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const SRC = dirname(fileURLToPath(import.meta.url));

function tsFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? tsFiles(p) : p.endsWith('.ts') ? [p] : [];
  });
}

/** Any import specifier (static, dynamic, require, export-from) in a source text. */
export function specifiers(text: string): string[] {
  const re = /(?:from\s*|import\s*\(?\s*|require\s*\(\s*)['"]([^'"]+)['"]/g;
  return [...text.matchAll(re)].map((m) => m[1]!);
}

export function isForbidden(spec: string): boolean {
  return (
    spec.startsWith('@kontta/') ||
    /^(\.{1,2}\/)+api(\/|$)/.test(spec) ||
    /^(\.{1,2}\/)+packages\/domain(\/|$)/.test(spec) ||
    /^(\.{1,2}\/)+app(\/|$)/.test(spec) ||
    /^api(\/|$)/.test(spec)
  );
}

describe('KonttaBench independence', () => {
  it('Independence_NoImportsOfDomainOrApi', () => {
    const offenders = tsFiles(SRC).flatMap((f) =>
      f.endsWith('independence.test.ts')
        ? []
        : specifiers(readFileSync(f, 'utf8')).filter(isForbidden).map((s) => `${f}: ${s}`),
    );
    expect(offenders).toEqual([]);
  });

  it('the scanner flags forbidden specifiers and ignores allowed ones', () => {
    const bad = [
      `import { x } from '@kontta/domain';`,
      `import { x } from '@kontta/domain/tax';`,
      `import x from '../../api/src/x';`,
      `import x from 'api/src/x';`,
      `const m = await import('../../packages/domain/src/x');`,
      `const r = require('@kontta/api');`,
    ];
    for (const line of bad) expect(specifiers(line).some(isForbidden), line).toBe(true);
    const ok = [`import { z } from 'zod';`, `import { x } from './schema';`, `import yaml from 'yaml';`, `import fs from 'node:fs';`];
    for (const line of ok) expect(specifiers(line).some(isForbidden), line).toBe(false);
  });

  it('Independence_SimulatorOraclesDoNotImportTheGenerator', () => {
    // An oracle may read the rule packs (data) and type-only modules, never the code that generates the world.
    const generatorCode = /(^|\/)sim\/(company|generate|rng|money|nif|dates|families\/(?!types$)[A-Za-z]+)$/;
    for (const bad of ['../sim/company', '../sim/generate', '../sim/rng', '../sim/families/vatQuarter']) expect(generatorCode.test(bad), bad).toBe(true);
    for (const ok of ['../sim/families/types', '../sim/rules/types', '../sim/rules/territories']) expect(generatorCode.test(ok), ok).toBe(false);
    const offenders = tsFiles(join(SRC, 'oracles')).flatMap((f) =>
      f.endsWith('.test.ts') ? [] : specifiers(readFileSync(f, 'utf8')).filter((s) => generatorCode.test(s)).map((s) => `${f}: ${s}`),
    );
    expect(offenders).toEqual([]);
  });

  it('the simulator tree is scanned too (src/sim)', () => {
    expect(tsFiles(SRC).some((f) => f.includes(`${join('src', 'sim')}`))).toBe(true);
  });

  it('package.json does not depend on any @kontta package', () => {
    const pkg = JSON.parse(readFileSync(join(SRC, '..', 'package.json'), 'utf8')) as Record<string, Record<string, string> | undefined>;
    const deps = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies, ...pkg.peerDependencies });
    expect(deps.filter((d) => d.startsWith('@kontta/'))).toEqual([]);
  });
});
