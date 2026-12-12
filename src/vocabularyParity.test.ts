import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { ExpectedSchema } from './schema';

// Bench independence (§19): the public vocabulary is read as text, never imported from @kontta/domain.
const HERE = dirname(fileURLToPath(import.meta.url));
const EXPECTED = join(HERE, '..', 'expected', 'dev', 'F16');
const DOC = join(HERE, '..', 'docs', 'response-contract.md');

describe('public vocabulary parity', () => {
  it('VocabularyParity_DocListsEveryExpectedMetricAndCode', () => {
    const doc = readFileSync(DOC, 'utf8');
    // Only the id column of the tables counts: an id merely mentioned in a definition is not documented.
    const ids = new Set([...doc.matchAll(/^\| `([A-Za-z_0-9]+)` \|/gm)].map((m) => m[1]));
    for (const f of readdirSync(EXPECTED)) {
      const e = ExpectedSchema.parse(parse(readFileSync(join(EXPECTED, f), 'utf8')));
      const metrics = [...e.claims.map((c) => c.metric), ...e.forbidden_claims, ...e.acceptable_alternatives.flatMap((a) => a.forbidden_claims ?? [])];
      const warnings = [...e.required_warnings, ...e.acceptable_alternatives.flatMap((a) => a.required_warnings ?? [])];
      for (const id of [...metrics, ...warnings]) expect(ids.has(id), `${f}: ${id}`).toBe(true);
    }
  });
});
