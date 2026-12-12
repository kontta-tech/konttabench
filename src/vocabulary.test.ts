import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { ExpectedSchema } from './schema';
import { METRICS, WARNING_CODES } from './vocabulary';

const EXPECTED = join(dirname(fileURLToPath(import.meta.url)), '..', 'expected', 'dev', 'F16');

describe('public answer vocabulary', () => {
  it('every expected metric, forbidden claim and warning is in the published vocabulary', () => {
    for (const f of readdirSync(EXPECTED)) {
      const e = ExpectedSchema.parse(parse(readFileSync(join(EXPECTED, f), 'utf8')));
      const metrics = [...e.claims.map((c) => c.metric), ...e.forbidden_claims, ...e.acceptable_alternatives.flatMap((a) => a.forbidden_claims ?? [])];
      for (const m of metrics) expect(Object.keys(METRICS), `${f}: ${m}`).toContain(m);
      const warnings = [...e.required_warnings, ...e.acceptable_alternatives.flatMap((a) => a.required_warnings ?? [])];
      for (const w of warnings) expect(Object.keys(WARNING_CODES), `${f}: ${w}`).toContain(w);
    }
  });
});
