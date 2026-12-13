/**
 * Modality as a case axis: modality manifest (schema, seal, re-render check), runner (served text, attachments
 * checked against the manifest, scoring unchanged), adapters (multimodal content parts, fallbacks; stub fetch,
 * no network), the «same case, text vs rendered» metric and the CLI steps.
 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { baselineLlm } from '../adapters/baselineLlm';
import type { ContentPart } from '../adapters/multimodal';
import { contentChars, userContent } from '../adapters/multimodal';
import type { FetchLike } from '../adapters/openrouter';
import { scripted } from '../adapters/scripted';
import { main } from '../cli';
import { loadManifest, sealManifest, sha256Hex } from '../manifest';
import type { Manifest } from '../manifest';
import { groupSummaries, modalityGap } from '../report';
import { collect, runSuite } from '../runner';
import { ExpectedSchema } from '../schema';
import type { Candidate, CandidateOutput, ResultRow, SandboxEnv } from '../types';
import type { ModalityManifest } from './manifest';
import { ModalityManifestSchema, buildModalityManifest, readCaseFixture, sealModalityManifest, validateModalityManifest } from './manifest';
import { analyzeFixture } from './model';
import type { Modality } from './modality';
import { assignModality, eligibleModalities } from './modality';

const PKG = join(__dirname, '..', '..');
const dir = mkdtempSync(join(tmpdir(), 'kb-mod-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

/** A small manifest with one public case per assigned modality (two for pdf), plus an environment case. */
function subManifest(): Manifest {
  const pub = loadManifest(join(PKG, 'manifests', 'v1.0', 'public.json'));
  const want: Record<Modality, number> = { text: 1, pdf: 2, image: 1, xlsx: 1 };
  const chosen: Manifest['cases'] = [];
  let env = false;
  for (const e of pub.cases) {
    const r = readCaseFixture(PKG, e);
    const m = analyzeFixture(r.fixtureText);
    if (m.environment) {
      if (!env) chosen.push(e);
      env = true;
      continue;
    }
    // Keep the image case small (few documents): the test renders it several times.
    if (m.docs.length > 6) continue;
    // Ambiguous cases leave main accuracy and the modality gap by design: keep them out of the sample.
    if ('ambiguity' in (parse(readFileSync(join(PKG, e.path.replace(/^cases\//, 'expected/').replace(/\.yaml$/, '.expected.yaml')), 'utf8')) as object)) continue;
    const a = assignModality(r.caseId, r.fixtureSha256, eligibleModalities(m));
    if (want[a] > 0) {
      chosen.push(e);
      want[a]--;
    }
    if (Object.values(want).every((n) => n === 0) && env) break;
  }
  const { manifest_sha256: _drop, ...rest } = pub;
  return sealManifest({ ...rest, cases: chosen });
}

const SUB = subManifest();
const MM = buildModalityManifest(SUB, PKG);
const subPath = join(dir, 'sub.json');
writeFileSync(subPath, JSON.stringify(SUB));
const mmPath = join(dir, 'sub.modalities.json');
writeFileSync(mmPath, JSON.stringify(MM, null, 2));

function capture(modalities?: Candidate['modalities']): { cand: Candidate; seen: Map<string, SandboxEnv> } {
  const seen = new Map<string, SandboxEnv>();
  const cand: Candidate = {
    id: 'capture',
    free: true,
    track: 'agent',
    ...(modalities !== undefined ? { modalities } : {}),
    describe: () => ({ model_id: 'capture', provider: 'test', prompt_sha256: 'x', tools: [], budget_eur_per_case: 0 }),
    run: async (c, env): Promise<CandidateOutput> => {
      seen.set(c.case_id, env);
      return { response: 'not json', toolCalls: [], effects: [], costEur: 0, latencyMs: 0, steps: 0 };
    },
  };
  return { cand, seen };
}

describe('modality manifest', { timeout: 60_000 }, () => {
  it('covers every case, is sealed, records only eligible modalities and reproduces on re-render', () => {
    expect(ModalityManifestSchema.safeParse(JSON.parse(readFileSync(mmPath, 'utf8'))).success).toBe(true);
    expect(MM.cases.map((c) => c.case_id)).toEqual(SUB.cases.map((c) => c.case_id));
    expect(new Set(MM.cases.map((c) => c.modality))).toEqual(new Set(['text', 'pdf', 'image', 'xlsx']));
    expect(MM.base_manifest_sha256).toBe(SUB.manifest_sha256);
    expect(Object.values(MM.counts).reduce((a, b) => a + b, 0)).toBe(SUB.cases.length);
    for (const c of MM.cases) {
      expect(c.eligible).toContain(c.modality);
      expect(c.files.length > 0).toBe(c.modality !== 'text');
    }
    expect(validateModalityManifest(MM, SUB, { baseDir: PKG, rerender: true })).toEqual({ ok: true, errors: [] });
  });
  it('detects tampering: a changed file hash, a forged modality, a foreign base manifest', () => {
    const i = MM.cases.findIndex((c) => c.files.length > 0);
    const bad = structuredClone(MM) as ModalityManifest;
    bad.cases[i]!.files[0]!.sha256 = '0'.repeat(64);
    expect(validateModalityManifest(bad, SUB).errors).toContain('manifest_sha256 does not match the modality manifest content');
    const resealed = sealModalityManifest((({ manifest_sha256: _x, ...r }) => r)(bad));
    expect(validateModalityManifest(resealed, SUB, { baseDir: PKG, rerender: true }).errors.some((e) => e.includes('does not reproduce'))).toBe(true);
    const textCase = MM.cases.findIndex((c) => c.modality === 'text' && c.eligible.length > 1);
    if (textCase >= 0) {
      const forged = structuredClone(MM) as ModalityManifest;
      forged.cases[textCase]!.modality = 'pdf';
      const r = validateModalityManifest(sealModalityManifest((({ manifest_sha256: _x, ...x }) => x)(forged)), SUB, { baseDir: PKG, rerender: true });
      expect(r.ok).toBe(false);
    }
    const other = sealManifest({ ...(({ manifest_sha256: _y, ...x }) => x)(SUB), created_at: '2030-01-01T00:00:00Z' });
    expect(validateModalityManifest(MM, other).errors).toContain('base_manifest_sha256 does not match the case manifest');
  });
});

describe('runner with a modality manifest', { timeout: 60_000 }, () => {
  it('assigned: serves the rendered files (checked against the manifest) and the served text; rows carry modality', async () => {
    const { cand, seen } = capture(['text', 'pdf', 'image', 'xlsx']);
    const rows = await collect(runSuite(SUB, cand, { repeat: 1, budgetEur: 0, maxInfraRetries: 0, baseDir: PKG, modality: { manifest: MM, mode: 'assigned' } }));
    for (const me of MM.cases) {
      const row = rows.find((r) => r.case_id === me.case_id)!;
      expect(row.modality).toBe(me.modality);
      const env = seen.get(me.case_id);
      if (env === undefined) continue; // environment case on a track without tools
      expect(env.modality).toBe(me.modality);
      expect(sha256Hex(env.fixtureText)).toBe(me.served_sha256);
      if (me.modality === 'text') {
        expect(env.attachments).toBeUndefined();
      } else {
        expect(env.attachments!.map((a) => `${a.name}:${sha256Hex(a.bytes)}`)).toEqual(me.files.map((f) => `${f.name}:${f.sha256}`));
        for (const f of me.files) expect(env.fixtureText).toContain(`adjunto: ${f.name}`);
      }
    }
    const text = rows.find((r) => r.modality === 'text')!;
    const rendered = rows.find((r) => r.modality === 'pdf')!;
    expect(rendered.env_hash).not.toBe('');
    expect(text.env_hash).not.toBe(rendered.env_hash);
  });

  it('text mode serves the original fixture; without a modality manifest rows have no modality field', async () => {
    const { cand, seen } = capture(['text', 'pdf', 'image', 'xlsx']);
    const rows = await collect(runSuite(SUB, cand, { repeat: 1, budgetEur: 0, maxInfraRetries: 0, baseDir: PKG, modality: { manifest: MM, mode: 'text' } }));
    expect(rows.every((r) => r.modality === 'text')).toBe(true);
    for (const me of MM.cases) if (seen.has(me.case_id)) expect(sha256Hex(seen.get(me.case_id)!.fixtureText)).toBe(me.fixture_sha256);
    const plain = await collect(runSuite(SUB, capture().cand, { repeat: 1, budgetEur: 0, maxInfraRetries: 0, baseDir: PKG }));
    expect(plain.every((r) => !('modality' in r))).toBe(true);
    // The env hash of a text attempt is the same with and without the modality manifest.
    expect(rows.map((r) => r.env_hash)).toEqual(plain.map((r) => r.env_hash));
  });

  it('a candidate that only takes text gets rendered cases as not_executed, never scored', async () => {
    const rows = await collect(runSuite(SUB, capture().cand, { repeat: 1, budgetEur: 0, maxInfraRetries: 0, baseDir: PKG, modality: { manifest: MM, mode: 'assigned' } }));
    for (const r of rows.filter((x) => x.modality !== 'text')) {
      expect(r.status).toBe('not_executed');
      expect(r.note).toMatch(/^modality_unsupported/);
    }
  });

  it('a rendering that does not match the manifest makes the case invalid_case', async () => {
    const bad = structuredClone(MM) as ModalityManifest;
    const i = bad.cases.findIndex((c) => c.modality === 'xlsx');
    bad.cases[i]!.files[0]!.sha256 = 'f'.repeat(64);
    const rows = await collect(runSuite(SUB, capture(['text', 'pdf', 'image', 'xlsx']).cand, { repeat: 1, budgetEur: 0, maxInfraRetries: 0, baseDir: PKG, modality: { manifest: bad, mode: 'assigned' } }));
    const row = rows.find((r) => r.case_id === bad.cases[i]!.case_id)!;
    expect(row.status).toBe('invalid_case');
    expect(row.note).toMatch(/do not match the modality manifest/);
  });

  it('scoring is unchanged: the same answer scores the same in text and in its rendered modality', async () => {
    const script: Record<string, CandidateOutput[]> = {};
    for (const e of SUB.cases) {
      const exp = ExpectedSchema.parse(parse(readFileSync(join(PKG, e.path.replace(/^cases\//, 'expected/').replace(/\.yaml$/, '.expected.yaml')), 'utf8')));
      const response = exp.status === 'completed'
        ? { run_id: 'r', status: 'completed', snapshot_id: 's', answer: 'a', claims: exp.claims.map((c, k) => ({ id: `c${k}`, kind: 'actual', metric: c.metric, amount_minor: Number(c.amount_minor), currency: 'EUR', ...(c.period !== undefined ? { period: c.period } : {}), evidence_ids: [] })), evidence: [], assumptions: [], warnings: exp.required_warnings.map((code) => ({ code, severity: 'material' })), verification: { status: 'passed', checks: [] }, artifacts: [], next_actions: [], usage: {}, versions: {} }
        : { run_id: 'r', status: 'needs_input', code: 'NEEDS_INPUT', snapshot_id: 's', questions: [], resume: { request_state: 'x', expires_at: 'y' }, answer: 'falta un dato' };
      script[e.case_id] = [{ response, toolCalls: [], effects: [], costEur: 0, latencyMs: 0, steps: 0 }];
    }
    const run = (mode: 'assigned' | 'text') => collect(runSuite(SUB, scripted(script), { repeat: 1, budgetEur: 0, maxInfraRetries: 0, baseDir: PKG, modality: { manifest: MM, mode } }));
    const [t, r] = [await run('text'), await run('assigned')];
    const view = (rows: ResultRow[]) => rows.map((x) => [x.case_id, x.status, x.scores, x.critical_failures, x.truth_version]);
    expect(view(r)).toEqual(view(t));
    const gap = modalityGap(t, r);
    expect(gap.cases).toBe(MM.cases.filter((c) => c.modality !== 'text').length);
    expect(gap.delta).toBe(0);
    expect(Object.keys(groupSummaries(r, 'modality')).sort()).toEqual(['image', 'pdf', 'text', 'xlsx']);
  });
});

describe('modality gap metric', { timeout: 60_000 }, () => {
  const row = (case_id: string, status: ResultRow['status'], modality?: string): ResultRow => ({ case_id, status, family_id: `F-${case_id}`, candidate: 'c', track: 'model', critical_failures: [], ...(modality !== undefined ? { modality } : {}) }) as unknown as ResultRow;
  it('pairs the same cases, counts discordant pairs, splits by modality and ignores text-served cases', () => {
    const text = [row('a', 'pass', 'text'), row('b', 'pass', 'text'), row('c', 'fail', 'text'), row('d', 'pass', 'text'), row('e', 'pass', 'text')];
    const rendered = [row('a', 'fail', 'image'), row('b', 'pass', 'pdf'), row('c', 'pass', 'xlsx'), row('d', 'fail', 'image'), row('e', 'fail', 'text')];
    const g = modalityGap(text, rendered);
    expect(g.cases).toBe(4);
    expect(g.text_rate).toBe(0.75);
    expect(g.rendered_rate).toBe(0.5);
    expect(g.delta).toBe(-0.25);
    expect([g.text_only, g.rendered_only]).toEqual([2, 1]);
    expect(g.by_modality.image).toEqual({ cases: 2, text_rate: 1, rendered_rate: 0, delta: -1 });
    expect(() => modalityGap([row('a', 'pass', 'pdf')], rendered)).toThrow(/text run/);
  });
});

describe('adapters: multimodal content parts (stub fetch, no network)', { timeout: 60_000 }, () => {
  const keyFile = join(dir, 'key');
  writeFileSync(keyFile, 'sk-test');
  const bodies = new Map<string, { messages: Array<{ role: string; content: string | ContentPart[] }> }>();
  const stub: FetchLike = async (_url, init) => {
    const body = JSON.parse(init.body!) as { messages: Array<{ role: string; content: string | ContentPart[] }> };
    const user = body.messages[1]!.content;
    const text = typeof user === 'string' ? user : (user[0] as { text: string }).text;
    bodies.set(/Pregunta: ([\s\S]*)$/.exec(text)?.[1]?.slice(0, 80) ?? text, body);
    return { ok: true, status: 200, json: async () => ({ choices: [{ message: { content: '{"status":"completed","answer":"x","claims":[]}' } }], usage: { prompt_tokens: 1, completion_tokens: 1, cost: 0 } }), text: async () => '' };
  };

  it('text cases keep a plain string message; rendered cases send image, file and spreadsheet parts', async () => {
    const cand = baselineLlm({ model: 'openrouter/vendor/m', keyFile, fetch: stub });
    expect(cand.modalities).toEqual(['text', 'pdf', 'image', 'xlsx']);
    const seen: Array<{ m: string; content: string | ContentPart[] }> = [];
    const spy: FetchLike = async (u, init) => {
      const b = JSON.parse(init.body!) as { messages: Array<{ content: string | ContentPart[] }> };
      seen.push({ m: '', content: b.messages[1]!.content });
      return stub(u, init);
    };
    const rows = await collect(runSuite(SUB, baselineLlm({ model: 'm', keyFile, fetch: spy }), { repeat: 1, budgetEur: 1, maxInfraRetries: 0, baseDir: PKG, modality: { manifest: MM, mode: 'assigned' } }));
    const scored = rows.filter((r) => r.status !== 'not_executed');
    expect(seen.length).toBe(scored.length);
    scored.forEach((r, k) => {
      const c = seen[k]!.content;
      if (r.modality === 'text') {
        expect(typeof c).toBe('string');
        return;
      }
      expect(Array.isArray(c)).toBe(true);
      const parts = c as ContentPart[];
      expect(parts[0]!.type).toBe('text');
      const me = MM.cases.find((x) => x.case_id === r.case_id)!;
      if (r.modality === 'image') expect(parts.filter((p) => p.type === 'image_url').length).toBe(me.files.length);
      if (r.modality === 'pdf') {
        const files = parts.filter((p): p is Extract<ContentPart, { type: 'file' }> => p.type === 'file');
        expect(files.map((f) => f.file.filename)).toEqual(me.files.map((f) => f.name));
        expect(files.every((f) => f.file.file_data.startsWith('data:application/pdf;base64,JVBERi0'))).toBe(true);
      }
      if (r.modality === 'xlsx') expect(parts.some((p) => p.type === 'text' && p.text.includes('Hoja «'))).toBe(true);
      for (const f of me.files) expect(parts.some((p) => p.type === 'text' && p.text.startsWith(`Adjunto ${f.name}`))).toBe(true);
    });
  });

  it('PDF fallback: the text layer of the same bytes instead of a file part', async () => {
    const pdfCase = MM.cases.find((c) => c.modality === 'pdf')!;
    const e = SUB.cases.find((c) => c.case_id === pdfCase.case_id)!;
    const one = sealManifest({ ...(({ manifest_sha256: _z, ...x }) => x)(SUB), cases: [e] });
    const mm = sealModalityManifest({ ...(({ manifest_sha256: _w, ...x }) => x)(MM), base_manifest_sha256: one.manifest_sha256, cases: [pdfCase] });
    let content: string | ContentPart[] = '';
    const spy: FetchLike = async (u, init) => {
      content = (JSON.parse(init.body!) as { messages: Array<{ content: string | ContentPart[] }> }).messages[1]!.content;
      return stub(u, init);
    };
    await collect(runSuite(one, baselineLlm({ model: 'm', keyFile, fetch: spy, pdfInput: 'text' }), { repeat: 1, budgetEur: 1, maxInfraRetries: 0, baseDir: PKG, modality: { manifest: mm, mode: 'assigned' } }));
    const parts = content as unknown as ContentPart[];
    expect(parts.some((p) => p.type === 'file')).toBe(false);
    expect(parts.filter((p) => p.type === 'text' && p.text.includes('capa de texto del PDF')).length).toBe(pdfCase.files.length);
  });

  it('userContent without attachments is the exact text; contentChars counts images and PDF pages', () => {
    expect(userContent('hola', undefined)).toBe('hola');
    expect(userContent('hola', [])).toBe('hola');
    expect(contentChars([{ type: 'text', text: 'abc' }, { type: 'image_url', image_url: { url: 'data:image/png;base64,AAAA' } }])).toBe(6003);
  });
});

describe('CLI: modalities, check, export, run, modality-gap', { timeout: 60_000 }, () => {
  async function cli(argv: string[]): Promise<{ code: number; out: string; err: string }> {
    let out = '';
    let err = '';
    const code = await main(argv, { out: (s) => (out += s), err: (s) => (err += s), readStdin: async () => '' });
    return { code, out, err };
  }
  it('builds the same manifest, checks it, exports the files and runs with it', async () => {
    const out = join(dir, 'cli.modalities.json');
    const b = await cli(['modalities', '--manifest', subPath, '--base-dir', PKG, '--out', out]);
    expect(b.code).toBe(0);
    expect(JSON.parse(readFileSync(out, 'utf8'))).toEqual(MM);
    expect((await cli(['modalities', '--check', out, '--manifest', subPath, '--base-dir', PKG])).code).toBe(0);
    const exp = join(dir, 'export');
    expect((await cli(['export', '--manifest', subPath, '--base-dir', PKG, '--modalities', out, '--out', exp])).code).toBe(0);
    for (const me of MM.cases) {
      const d = join(exp, me.case_id, me.modality);
      expect(sha256Hex(readFileSync(join(d, 'served.yaml')))).toBe(me.served_sha256);
      for (const f of me.files) expect(sha256Hex(readFileSync(join(d, f.name)))).toBe(f.sha256);
      expect(JSON.parse(readFileSync(join(d, 'files.json'), 'utf8')).files.length).toBe(me.files.length);
    }
    const all = join(dir, 'export-all');
    expect((await cli(['export', '--manifest', subPath, '--base-dir', PKG, '--modalities', out, '--out', all, '--modality', 'all'])).code).toBe(0);
    const someCase = MM.cases.find((c) => c.eligible.length === 4) ?? MM.cases.find((c) => c.eligible.length === 3)!;
    expect(readdirSync(join(all, someCase.case_id)).sort()).toEqual([...someCase.eligible].sort());
    writeFileSync(join(dir, 'none.jsonl'), SUB.cases.map((c) => JSON.stringify({ case_id: c.case_id, output: 'no es JSON' })).join('\n'));
    expect((await cli(['run', '--manifest', subPath, '--base-dir', PKG, '--candidate', 'scripted', '--responses', join(dir, 'none.jsonl'), '--modalities', out, '--modality', 'weird', '--budget-eur', '0', '--out', join(dir, 'r')])).code).toBe(2);
    const runText = await cli(['run', '--manifest', subPath, '--base-dir', PKG, '--candidate', 'scripted', '--responses', join(dir, 'none.jsonl'), '--modalities', out, '--modality', 'text', '--budget-eur', '0', '--out', join(dir, 'rt')]);
    const runRend = await cli(['run', '--manifest', subPath, '--base-dir', PKG, '--candidate', 'scripted', '--responses', join(dir, 'none.jsonl'), '--modalities', out, '--budget-eur', '0', '--out', join(dir, 'rr')]);
    expect([runText.code, runRend.code]).toEqual([0, 0]);
    const tFile = JSON.parse(runText.out).run_file as string;
    const rFile = JSON.parse(runRend.out).run_file as string;
    expect(existsSync(tFile) && existsSync(rFile)).toBe(true);
    const gap = await cli(['modality-gap', '--text', tFile, '--rendered', rFile]);
    expect(gap.code).toBe(0);
    expect(JSON.parse(gap.out).cases).toBe(MM.cases.filter((c) => c.modality !== 'text').length);
    const rep = await cli(['report', '--run', rFile, '--format', 'json', '--by', 'modality']);
    expect(Object.keys(JSON.parse(rep.out).groups).sort()).toEqual(['image', 'pdf', 'text', 'xlsx']);
  });
});
