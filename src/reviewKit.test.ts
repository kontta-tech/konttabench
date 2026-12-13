import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { buildKit, csvLine, euros, renderHtmlValue } from '../scripts/review-kit.ts';

const dirs: string[] = [];
function tmp(): string {
  const dir = mkdtempSync(join(tmpdir(), 'kb-review-'));
  dirs.push(dir);
  return dir;
}
afterAll(() => {
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true });
});

describe('review kit', () => {
  const outA = tmp();
  const a = buildKit({ outDir: outA });

  it('is deterministic for a seed and changes with another seed', () => {
    const b = buildKit({ outDir: tmp() });
    expect(b.sample.map((s) => s.caseId)).toEqual(a.sample.map((s) => s.caseId));
    const c = buildKit({ outDir: tmp(), seed: 'another-seed' });
    expect(c.total).toBe(a.total);
    expect(c.sample.map((s) => s.caseId)).not.toEqual(a.sample.map((s) => s.caseId));
  });

  it('draws two cases per built cell and every environment case', () => {
    const perCell = new Map<string, number>();
    for (const s of a.sample.filter((x) => !x.isEnvironment)) {
      const key = `${s.generator}|${s.territory}`;
      perCell.set(key, (perCell.get(key) ?? 0) + 1);
    }
    expect(Math.max(...perCell.values())).toBeLessThanOrEqual(2);
    expect(a.cellsWithSample).toBe(a.builtCells);
    expect(a.sample.filter((s) => s.isEnvironment).every((s) => ['L5', 'L6', 'L7'].includes(s.level))).toBe(true);
    expect(a.sample.some((s) => !s.isEnvironment && ['L5', 'L6', 'L7'].includes(s.level))).toBe(false);
    expect(a.total).toBe(a.closedCases + a.environmentCases);
    expect(new Set(a.sample.map((s) => s.caseId)).size).toBe(a.total);
  });

  it('puts at least one case per generator in the blind double review', () => {
    const generators = new Set(a.sample.map((s) => s.generator));
    const doubled = new Set(a.sample.filter((s) => s.doubleReview).map((s) => s.generator));
    expect(doubled).toEqual(generators);
    expect(a.sample.every((s) => s.doubleReview === (s.secondBatch !== ''))).toBe(true);
    expect(a.sample.every((s) => s.batch !== s.secondBatch)).toBe(true);
  });

  it('writes a workbook and a page per case, with empty answer fields', () => {
    for (const batch of a.batches) {
      const dir = join(outA, 'batches', batch.id);
      const rows = readFileSync(join(dir, 'workbook.csv'), 'utf8').trim().split('\n');
      expect(rows.length - 1).toBe(batch.cases);
      const files = readdirSync(join(dir, 'cases'));
      expect(files.filter((f) => f.endsWith('.html')).length).toBe(batch.cases);
      expect(files.filter((f) => f.endsWith('.md')).length).toBe(batch.cases);
    }
    expect(existsSync(join(outA, 'index.html'))).toBe(true);
    const first = a.sample[0];
    const html = readFileSync(join(outA, 'batches', first.batch, 'cases', `${first.caseId}.html`), 'utf8');
    expect(html).toContain(first.caseId);
    expect(html).toContain('boe.es');
    const row = readFileSync(join(outA, 'batches', first.batch, 'workbook.csv'), 'utf8').split('\n')[1];
    expect(row.startsWith(`${first.caseId},${first.territory},${first.level},${first.modality},`)).toBe(true);
    expect(row.replace(/[^,]/g, '').length).toBe(13);
  });

  it('does not show hidden run data or the canary in the case pages', () => {
    const first = a.sample[0];
    const html = readFileSync(join(outA, 'batches', first.batch, 'cases', `${first.caseId}.html`), 'utf8');
    expect(html).not.toContain('KONTTABENCH-CANARY');
    expect(html).not.toContain('oracle_run');
  });

  it('records the input modality of every sampled case and writes rendered files when asked', () => {
    expect(a.sample.every((s) => ['text', 'pdf', 'image', 'xlsx'].includes(s.modality))).toBe(true);
    expect(Object.values(a.modalities).reduce((n, v) => n + v, 0)).toBe(a.total);
    const withFiles = a.sample.find((s) => s.modality !== 'text' && !s.isEnvironment);
    expect(withFiles).toBeDefined();
    const out = tmp();
    const b = buildKit({ outDir: out, render: true });
    const item = b.sample.find((s) => s.caseId === withFiles?.caseId);
    expect(item).toBeDefined();
    const files = readdirSync(join(out, 'batches', item?.batch ?? '', 'files', item?.caseId ?? ''));
    expect(files).toContain('files.json');
    expect(files).toContain('served.yaml');
    expect(existsSync(join(out, '.rendered'))).toBe(false);
  }, 120_000);

  it('formats euros, escapes html and quotes csv', () => {
    expect(euros('73888')).toBe('738,88 €');
    expect(euros('5')).toBe('0,05 €');
    expect(euros('-1234567')).toBe('-12.345,67 €');
    expect(euros('abc')).toBe('');
    expect(renderHtmlValue('x', '<b>')).toBe('&lt;b&gt;');
    expect(renderHtmlValue('base_minor', '100')).toContain('1,00 €');
    expect(csvLine(['a,b', 'c"d', 'e'], ',')).toBe('"a,b","c""d",e');
  });
});
