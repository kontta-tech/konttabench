import { readdirSync, readFileSync } from 'node:fs';
import { parse } from 'yaml';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildCoverage, coverageText, TERRITORIES } from './coverage';

const committed = readFileSync(join(__dirname, '..', '..', 'coverage.json'), 'utf8');

describe('coverage.json', () => {
  const c = buildCoverage();

  it('is up to date: regenerating it yields the same bytes', () => {
    expect(coverageText(c)).toBe(committed);
  });

  it('every cell is built, na or excluded; reasons are short and never "pending"', () => {
    for (const f of c.families) {
      for (const t of TERRITORIES) {
        const cell = f.cells[t];
        if (cell.status === 'built') continue;
        for (const r of [cell.reason_en, cell.reason_es]) {
          expect(r.length, `${f.generator} ${t}`).toBeGreaterThan(10);
          expect(r.length, `${f.generator} ${t}`).toBeLessThanOrEqual(120);
          expect(r.toLowerCase()).not.toMatch(/pending|pendiente|tbd/);
        }
      }
    }
  });

  it('every built cell lists the legal articles it rests on (official URLs, no duplicates)', () => {
    for (const f of c.families) {
      for (const t of TERRITORIES) {
        const cell = f.cells[t];
        if (cell.status !== 'built') continue;
        expect(cell.citations.length, `${f.generator} ${t}`).toBeGreaterThan(0);
        const keys = cell.citations.map((x) => `${x.article}|${x.url}`);
        expect(new Set(keys).size, `${f.generator} ${t}`).toBe(keys.length);
        for (const x of cell.citations) {
          expect(x.article.length).toBeGreaterThan(5);
          expect(x.url).toMatch(/^https:\/\//);
        }
      }
    }
    const foralVat = c.families.find((f) => f.generator === 'vat_quarter')!.cells['ES-SS'];
    expect(foralVat.status === 'built' && foralVat.citations.some((x) => x.article.includes('Concierto'))).toBe(true);
  });

  it('top-level counts for the website: ambiguity, robustness, per family, matrix', () => {
    expect(c.ambiguity.total).toBeGreaterThan(0);
    expect(c.ambiguity.sources.reduce((a, x) => a + x.count, 0)).toBeGreaterThanOrEqual(c.ambiguity.total);
    for (const src of c.ambiguity.sources) expect(src.id).toMatch(/^[a-z0-9-]+$/);
    expect(new Set(c.ambiguity.sources.map((x) => x.id)).size).toBe(c.ambiguity.sources.length);
    expect(c.ambiguity.distinct_sources).toBe(c.ambiguity.sources.length);
    expect(c.ambiguity.distinct_sources).toBeGreaterThanOrEqual(5);
    for (const src of c.ambiguity.sources) expect(src.url).toMatch(/^https:\/\//);
    expect(c.robustness.ambiguous).toBe(c.ambiguity.total);
    expect(c.robustness.injection).toBeGreaterThan(0);
    expect(c.robustness.contradictory).toBeGreaterThan(0);
    expect(c.families.reduce((a, f) => a + f.public_count, 0)).toBe(300);
    expect(Object.values(c.public_counts.by_task_family).reduce((a, b) => a + b, 0)).toBe(300);
    expect(c.cells.built + c.cells.na + c.cells.excluded).toBe(c.families.length * TERRITORIES.length);
  });

  it('counts agree with the committed public case files on disk (territory, generator, needs_input, ambiguity)', () => {
    const PKG = join(__dirname, '..', '..');
    const manifest = JSON.parse(readFileSync(join(PKG, 'manifests', 'v1.0', 'public.json'), 'utf8')) as { cases: Array<{ path: string }> };
    const onDisk = readdirSync(join(PKG, 'cases', 'public-1.0')).flatMap((d) => readdirSync(join(PKG, 'cases', 'public-1.0', d)).map((f) => `cases/public-1.0/${d}/${f}`));
    // No stray file: every case file on disk is in the manifest, and vice versa.
    expect(onDisk.sort()).toEqual(manifest.cases.map((x) => x.path).sort());
    const byTerritory: Record<string, number> = {};
    const byGenerator: Record<string, number> = {};
    let needsInput = 0;
    let ambiguous = 0;
    const bySource: Record<string, number> = {};
    for (const path of onDisk) {
      const cs = parse(readFileSync(join(PKG, path), 'utf8')) as { territory: string; provenance: { generator: { id: string } } };
      byTerritory[cs.territory] = (byTerritory[cs.territory] ?? 0) + 1;
      const gen = cs.provenance.generator.id.split('/')[1]!;
      byGenerator[gen] = (byGenerator[gen] ?? 0) + 1;
      const ex = parse(readFileSync(join(PKG, path.replace(/^cases\//, 'expected/').replace(/\.yaml$/, '.expected.yaml')), 'utf8')) as { status: string; ambiguity?: { interpretations: Array<{ citations: Array<{ source: string }> }> } };
      if (ex.status === 'needs_input') needsInput++;
      if (ex.ambiguity !== undefined) {
        ambiguous++;
        for (const s of new Set(ex.ambiguity.interpretations.flatMap((i) => i.citations.map((x) => x.source)))) bySource[s] = (bySource[s] ?? 0) + 1;
      }
    }
    const committedJson = JSON.parse(committed) as typeof c;
    expect(committedJson.public_counts.by_territory).toEqual(Object.fromEntries(TERRITORIES.map((t) => [t, byTerritory[t] ?? 0])));
    expect(committedJson.public_counts.by_generator).toEqual(byGenerator);
    expect(committedJson.public_counts.total).toBe(onDisk.length);
    expect(committedJson.needs_input).toBe(needsInput);
    expect(committedJson.ambiguity.total).toBe(ambiguous);
    expect(Object.fromEntries(committedJson.ambiguity.sources.map((x) => [x.article, x.count]))).toEqual(bySource);
  });

  it('counts agree with the public set', () => {
    expect(c.public_counts.total).toBe(300);
    expect(Object.values(c.public_counts.by_territory).reduce((a, b) => a + b, 0)).toBe(300);
    expect(c.needs_input).toBeGreaterThan(0);
    expect(c.manifest_sha256).toMatch(/^[0-9a-f]{64}$/);
  });
});
