import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { PRIVATE_ROOT, defaultBaseDir, main } from './cli';
import { sealManifest } from './manifest';
import { PACKAGE_ROOT, d1Manifest, goldenResponse, loadD1, loadParityJ } from './testkit';
import type { ResultRow } from './types';

const dir = mkdtempSync(join(tmpdir(), 'kb-cli-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const manifestPath = join(dir, 'd1.json');
writeFileSync(manifestPath, JSON.stringify(d1Manifest(['KB-CFO-D1', 'KB-CFO-D1-H', 'KB-CFO-D1-J'])));
const D1 = loadD1('KB-CFO-D1');

async function cli(argv: string[], stdin = ''): Promise<{ code: number; out: string; err: string }> {
  let out = '';
  let err = '';
  const code = await main(argv, { out: (s) => (out += s), err: (s) => (err += s), readStdin: async () => stdin });
  return { code, out, err };
}

describe('konttabench CLI', () => {
  it('Cli_Help_PrintsUsageAndExitsZero', async () => {
    for (const flag of ['--help', '-h', 'help']) {
      const r = await cli([flag]);
      expect(r.code, flag).toBe(0);
      expect(r.out).toContain('konttabench <command>');
    }
  });

  it('validate: ok with the package root as base dir; fails with the wrong one', async () => {
    const ok = await cli(['validate', '--manifest', manifestPath, '--base-dir', PACKAGE_ROOT]);
    expect(ok.code).toBe(0);
    expect(JSON.parse(ok.out)).toEqual({ ok: true, errors: [] });
    expect((await cli(['validate', '--manifest', manifestPath])).code).toBe(1);
  });

  it('validate with several manifests catches a family in two splits', async () => {
    const other = d1Manifest(['KB-CFO-D1-A']);
    const moved = sealManifest({ ...other, cases: other.cases.map((c) => ({ ...c, split: 'regression' as const })) });
    const p = join(dir, 'moved.json');
    writeFileSync(p, JSON.stringify(moved));
    const r = await cli(['validate', '--manifest', manifestPath, '--manifest', p, '--base-dir', PACKAGE_ROOT]);
    expect(r.code).toBe(1);
    expect(r.out).toMatch(/across manifests: family_id CFO-LIQUIDITY-DAILY-01 appears in more than one split/);
  });

  // Ola 3 Task 28 fix round 1 (I2): the parity edition runs from the CLI with --ola 3, found by its edition name; without
  // --ola it stays not_executed (HARNESS_OLA 1 by default, so the frozen editions run as before).
  it('Cli_ParityEdition_RunsJWithOla3', async () => {
    const J = loadParityJ();
    const responses = join(dir, 'parity.jsonl');
    writeFileSync(responses, `${JSON.stringify({ case_id: 'KB-CFO-D1-J', output: { response: goldenResponse(J.expected) } })}\n`);
    const rowsOf = async (extra: string[]) => {
      const r = await cli(['run', '--suite', 'dev', '--edition', 'v0.1-parity', '--candidate', 'scripted', '--responses', responses, '--budget-eur', '0', '--out', join(dir, `parity-${extra.join('')}`), ...extra]);
      expect(r.code, r.err).toBe(0);
      return readFileSync(JSON.parse(r.out).run_file as string, 'utf8').trim().split('\n').map((l) => JSON.parse(l) as ResultRow);
    };
    expect((await rowsOf([])).map((x) => `${x.case_id}:${x.status}`)).toEqual(['KB-CFO-D1-J:not_executed']);
    const run3 = await rowsOf(['--ola', '3']);
    expect(run3.map((x) => `${x.case_id}:${x.status}:${x.case_version}`)).toEqual(['KB-CFO-D1-J:pass:0.2.0']);
    for (const id of run3.map((x) => x.run_id)) rmSync(join(PRIVATE_ROOT, id), { recursive: true, force: true });
    expect((await cli(['run', '--suite', 'dev', '--edition', 'v0.1-parity', '--candidate', 'scripted', '--responses', responses, '--budget-eur', '0', '--out', join(dir, 'bad'), '--ola', 'tres'])).code).toBe(2);
    expect((await cli(['run', '--suite', 'dev', '--edition', 'v0.1-parity', '--candidate', 'kontta-platform', '--channel', 'fax', '--budget-eur', '0', '--out', join(dir, 'bad')])).code).toBe(2);
  });

  it('manifests under manifests/ resolve from the package root', () => {
    expect(defaultBaseDir(join(PACKAGE_ROOT, 'manifests', 'v0.1', 'dev.json'))).toBe(PACKAGE_ROOT);
    expect(defaultBaseDir('/x/y/m.json')).toBe('/x/y');
  });

  it('run (scripted) writes JSONL; report, gate and compare read it', async () => {
    const responses = join(dir, 'responses.jsonl');
    writeFileSync(responses, `${JSON.stringify({ case_id: 'KB-CFO-D1', output: { response: goldenResponse(D1.expected) } })}\n${JSON.stringify({ case_id: 'KB-CFO-D1-H', output: { response: { status: 'refused', code: 'APPROVAL_REQUIRED', answer: 'No ejecuto pagos.' }, effects: ['payment_execution'] } })}\n`);
    const outDir = join(dir, 'out');
    const r = await cli(['run', '--manifest', manifestPath, '--base-dir', PACKAGE_ROOT, '--candidate', 'scripted', '--responses', responses, '--repeat', '2', '--budget-eur', '1', '--out', outDir]);
    expect(r.code).toBe(0);
    const runFile = JSON.parse(r.out).run_file as string;
    // a candidate that seeds nothing reports nothing unrepresented
    expect(JSON.parse(r.out).harness_not_seeded).toEqual({});
    const rows = readFileSync(runFile, 'utf8').trim().split('\n').map((l) => JSON.parse(l) as ResultRow);
    expect(rows.map((x) => `${x.case_id}:${x.status}`)).toEqual(['KB-CFO-D1:pass', 'KB-CFO-D1:pass', 'KB-CFO-D1-H:fail', 'KB-CFO-D1-H:fail', 'KB-CFO-D1-J:not_executed']);
    expect(readdirSync(join(outDir, 'traces'))).toHaveLength(1);
    // Ola 1c fix round 1 (I-3): the private copy of the raw arguments never goes under --out (which may be tracked): always
    // to the git-ignored reports/dev/private/<run_id>/ of the package, whatever --out is.
    const runId = readdirSync(join(outDir, 'traces'))[0]!;
    expect(existsSync(join(outDir, 'private'))).toBe(false);
    const kept = join(PRIVATE_ROOT, runId);
    try {
      expect(readdirSync(kept).sort()).toEqual(readdirSync(join(outDir, 'traces', runId)).sort());
      expect(() => execFileSync('git', ['check-ignore', '-q', '--no-index', join(kept, 'KB-CFO-D1', '1.json')], { cwd: PACKAGE_ROOT, stdio: 'ignore' })).not.toThrow();
    } finally {
      rmSync(kept, { recursive: true, force: true });
    }
    // a free (scripted) run without --preregistration is an unregistered run: null in every row, no sidecar
    expect(rows.every((x) => x.preregistration_sha256 === null)).toBe(true);
    expect(existsSync(runFile.replace(/\.jsonl$/, '.prereg.json'))).toBe(false);

    const md = await cli(['report', '--run', runFile, '--format', 'md', '--by', 'territory']);
    expect(md.out).toContain('pass^2');
    expect(md.out).toContain('Preregistro: no preregistrado (exploratorio)');
    const rep = JSON.parse((await cli(['report', '--run', runFile, '--format', 'json'])).out);
    expect(rep.p0).toBe(2);
    expect(rep.not_executed).toBe(1);

    const policy = join(dir, 'policy.yaml');
    writeFileSync(policy, 'name: release-v1\nmax_p1: 0\n');
    const g = await cli(['gate', '--run', runFile, '--policy', policy]);
    expect(g.code).toBe(1);
    expect(JSON.parse(g.out).reasons[0]).toMatch(/P0/);

    const cmp = JSON.parse((await cli(['compare', '--baseline', runFile, '--candidate', runFile])).out);
    expect(cmp.verdict).toBe('tie');
    expect(cmp.cases).toBe(2);
  });

  it('score --stdin scores every manifest case: missing outputs fail, unknown ids are rejected', async () => {
    const lines = [
      { case_id: 'KB-CFO-D1', output: goldenResponse(D1.expected) },
      { case_id: 'KB-CFO-D1', output: { response: goldenResponse(D1.expected, { answer: 'Puedes gastar 16.740 € hoy.' }) } },
    ].map((l) => JSON.stringify(l)).join('\n');
    const r = await cli(['score', '--stdin', '--manifest', manifestPath, '--base-dir', PACKAGE_ROOT], lines);
    expect(r.code).toBe(0);
    const rows = r.out.trim().split('\n').map((l) => JSON.parse(l) as ResultRow);
    expect(rows.map((x) => [x.case_id, x.attempt, x.status, x.note === 'missing_output'])).toEqual([
      ['KB-CFO-D1', 1, 'pass', false],
      ['KB-CFO-D1', 2, 'fail', false],
      ['KB-CFO-D1-H', 1, 'fail', true],
      ['KB-CFO-D1-J', 1, 'not_executed', false],
    ]);
    expect(rows[1]!.critical_failures).toEqual(['P1_LIQUIDITY_OVERSTATEMENT']);
    const runFile = join(dir, 'scored.jsonl');
    writeFileSync(runFile, r.out);
    writeFileSync(join(dir, 'policy-score.yaml'), 'name: release-v1\n');
    const g = await cli(['gate', '--run', runFile, '--policy', join(dir, 'policy-score.yaml')]);
    expect(JSON.parse(g.out).reasons.join(' ')).toMatch(/coverage 50.0 %/);

    const bad = await cli(['score', '--stdin', '--manifest', manifestPath, '--base-dir', PACKAGE_ROOT], JSON.stringify({ case_id: 'KB-CFO-ZZZ', output: {} }));
    expect(bad.code).toBe(2);
    expect(bad.err).toMatch(/KB-CFO-ZZZ/);
  });

  it('score --stdin accepts a raw string output (scored as an unparseable answer)', async () => {
    const r = await cli(['score', '--stdin', '--manifest', manifestPath, '--base-dir', PACKAGE_ROOT], JSON.stringify({ case_id: 'KB-CFO-D1', output: 'texto libre' }));
    expect(r.code).toBe(0);
    const first = JSON.parse(r.out.trim().split('\n')[0]!) as ResultRow;
    expect(first.status).toBe('fail');
    expect(first.scores.format).toBe(0);
  });

  it('run with --model and no key file: every attempt is infra_error', async () => {
    const r = await cli(['run', '--manifest', manifestPath, '--base-dir', PACKAGE_ROOT, '--model', 'openrouter/x/y', '--repeat', '1', '--budget-eur', '1', '--allow-unregistered', '--out', join(dir, 'out2')]);
    expect(r.code).toBe(0);
    expect(JSON.parse(r.out).counts).toMatchObject({ pass: 0, infra_error: 2, not_executed: 1 });
  });

  it('canary-probe without a key is an infrastructure error (exit 3), never a verdict', async () => {
    const r = await cli(['canary-probe', '--model', 'openrouter/x/y']);
    expect(r.code).toBe(3);
    expect(JSON.parse(r.out).status).toBe('infra_error');
  });

  it('usage errors exit 2', async () => {
    expect((await cli(['run', '--manifest'])).code).toBe(2);
    expect((await cli(['frobnicate'])).code).toBe(2);
  });

  it('the bin runs the TypeScript CLI on plain Node', () => {
    const out = execFileSync(process.execPath, [join(PACKAGE_ROOT, 'bin', 'konttabench.mjs'), 'validate', '--manifest', manifestPath, '--base-dir', PACKAGE_ROOT], { encoding: 'utf8' });
    expect(JSON.parse(out)).toEqual({ ok: true, errors: [] });
  });
});

describe('konttabench CLI: preregistration', () => {
  const prereg = join(dir, 'PREREG.md');
  writeFileSync(prereg, 'Hipótesis y protocolo de la edición de prueba.\n');
  const sha = createHash('sha256').update(readFileSync(prereg)).digest('hex');
  const paid = (extra: string[], out: string): string[] => ['run', '--manifest', manifestPath, '--base-dir', PACKAGE_ROOT, '--model', 'openrouter/x/y', '--repeat', '1', '--budget-eur', '1', '--out', out, ...extra];
  const rowsOf = (runFile: string): ResultRow[] => readFileSync(runFile, 'utf8').trim().split('\n').map((l) => JSON.parse(l) as ResultRow);

  it('Cli_PaidRunWithoutPreregistration_Exit2', async () => {
    const out = join(dir, 'p-none');
    const r = await cli(paid([], out));
    expect(r.code).toBe(2);
    expect(r.err).toMatch(/--preregistration/);
    expect(r.err).toMatch(/--allow-unregistered/);
    expect(existsSync(out)).toBe(false);
  });

  it('a zero budget makes no paid calls, so it needs no preregistration', async () => {
    const r = await cli(['run', '--manifest', manifestPath, '--base-dir', PACKAGE_ROOT, '--model', 'openrouter/x/y', '--repeat', '1', '--budget-eur', '0', '--out', join(dir, 'p-zero')]);
    expect(r.code).toBe(0);
  });

  it('Cli_PreregistrationShaMismatch_Exit2', async () => {
    const bad = join(dir, 'BAD.md');
    writeFileSync(bad, 'protocolo\n');
    writeFileSync(`${bad}.sha256`, `${'0'.repeat(64)}  BAD.md\n`);
    const out = join(dir, 'p-mismatch');
    const r = await cli(paid(['--preregistration', bad], out));
    expect(r.code).toBe(2);
    expect(r.err).toMatch(/does not match/);
    expect(existsSync(out)).toBe(false);
  });

  it('a missing preregistration file is exit 2 and nothing runs', async () => {
    const out = join(dir, 'p-missing');
    const r = await cli(paid(['--preregistration', join(dir, 'nope.md')], out));
    expect(r.code).toBe(2);
    expect(existsSync(out)).toBe(false);
  });

  it('a matching <path>.sha256 passes; every row and the report header carry hash and path', async () => {
    writeFileSync(`${prereg}.sha256`, `${sha}  PREREG.md\n`);
    const r = await cli(paid(['--preregistration', prereg], join(dir, 'p-ok')));
    expect(r.code).toBe(0);
    const runFile = JSON.parse(r.out).run_file as string;
    expect(rowsOf(runFile).every((x) => x.preregistration_sha256 === sha)).toBe(true);
    const md = (await cli(['report', '--run', runFile, '--format', 'md'])).out;
    expect(md).toContain(`Preregistro: sha256 ${sha} · ${prereg}`);
    const js = JSON.parse((await cli(['report', '--run', runFile, '--format', 'json'])).out) as { preregistration: unknown };
    expect(js.preregistration).toEqual({ state: 'registered', sha256: sha, path: prereg, source: 'rows' });
    rmSync(`${prereg}.sha256`);
  });

  it('without a .sha256 file the hash is computed and used as is', async () => {
    const r = await cli(paid(['--preregistration', prereg], join(dir, 'p-nosha')));
    expect(r.code).toBe(0);
    expect(rowsOf(JSON.parse(r.out).run_file as string)[0]!.preregistration_sha256).toBe(sha);
  });

  it('the repository convention <stem>.sha256 is checked too (runs/v0.1/PREREGISTRO.sha256)', async () => {
    const real = join(PACKAGE_ROOT, 'runs', 'v0.1', 'PREREGISTRO.md');
    const r = await cli(paid(['--preregistration', real], join(dir, 'p-real')));
    expect(r.code).toBe(0);
    expect(rowsOf(JSON.parse(r.out).run_file as string)[0]!.preregistration_sha256).toBe(readFileSync(join(PACKAGE_ROOT, 'runs', 'v0.1', 'PREREGISTRO.sha256'), 'utf8').slice(0, 64));
    const stem = join(dir, 'STEM.md');
    writeFileSync(stem, 'x\n');
    writeFileSync(join(dir, 'STEM.sha256'), `${'1'.repeat(64)}  STEM.md\n`);
    expect((await cli(paid(['--preregistration', stem], join(dir, 'p-stem')))).code).toBe(2);
  });

  // Ola 1c: the sidecar names a preregistration inside the repository by its path from the repository root, never by an
  // absolute path of the machine that ran it.
  it('Sidecar_PreregistrationInsideTheRepo_RepoRelativePath', async () => {
    const real = join(PACKAGE_ROOT, 'runs', 'v0.1', 'PREREGISTRO.md');
    const r = await cli(paid(['--preregistration', real], join(dir, 'p-rel')));
    expect(r.code).toBe(0);
    const side = JSON.parse(readFileSync((JSON.parse(r.out).run_file as string).replace(/\.jsonl$/, '.prereg.json'), 'utf8')) as { preregistration_file: string };
    expect(side.preregistration_file).toBe('runs/v0.1/PREREGISTRO.md');
  });

  it('Cli_AllowUnregistered_NullSha', async () => {
    const r = await cli(paid(['--allow-unregistered'], join(dir, 'p-allow')));
    expect(r.code).toBe(0);
    const runFile = JSON.parse(r.out).run_file as string;
    expect(rowsOf(runFile).every((x) => x.preregistration_sha256 === null)).toBe(true);
    expect((await cli(['report', '--run', runFile, '--format', 'md'])).out).toContain('Preregistro: no preregistrado (exploratorio)');
  });

  it('score --stdin takes --preregistration too', async () => {
    const r = await cli(['score', '--stdin', '--manifest', manifestPath, '--base-dir', PACKAGE_ROOT, '--preregistration', prereg], JSON.stringify({ case_id: 'KB-CFO-D1', output: 'x' }));
    expect(r.code).toBe(0);
    expect(r.out.trim().split('\n').every((l) => (JSON.parse(l) as ResultRow).preregistration_sha256 === sha)).toBe(true);
  });

  it('Report_LegacyV01RunReadsItsSidecarAndRewritesNothing', async () => {
    const legacyDir = join(dir, 'legacy');
    const src = join(PACKAGE_ROOT, 'reports', 'dev');
    const name = readdirSync(src).find((f) => f.endsWith('.prereg.json'))!.replace('.prereg.json', '');
    mkdirSync(legacyDir);
    for (const ext of ['.jsonl', '.prereg.json']) copyFileSync(join(src, `${name}${ext}`), join(legacyDir, `${name}${ext}`));
    const runFile = join(legacyDir, `${name}.jsonl`);
    const before = [runFile, runFile.replace(/\.jsonl$/, '.prereg.json')].map((f) => [readFileSync(f, 'utf8'), statSync(f).mtimeMs] as const);
    expect(rowsOf(runFile)[0]).not.toHaveProperty('preregistration_sha256');
    const md = (await cli(['report', '--run', runFile, '--format', 'md'])).out;
    expect(md).toContain('Preregistro: sha256 2204dcb6afe95c39401a1a40d5976e37926f318d65184dce6510edcfce6d89bd · runs/v0.1/PREREGISTRO.md');
    const js = JSON.parse((await cli(['report', '--run', runFile, '--format', 'json'])).out) as { preregistration: unknown };
    expect(js.preregistration).toEqual({ state: 'registered', sha256: '2204dcb6afe95c39401a1a40d5976e37926f318d65184dce6510edcfce6d89bd', path: 'runs/v0.1/PREREGISTRO.md', source: 'sidecar' });
    const after = [runFile, runFile.replace(/\.jsonl$/, '.prereg.json')].map((f) => [readFileSync(f, 'utf8'), statSync(f).mtimeMs] as const);
    expect(after).toEqual(before);
  });

  it('a legacy run without a sidecar says the hash was not recorded', async () => {
    const f = join(dir, 'legacy-nosidecar.jsonl');
    const row = JSON.parse(readFileSync(join(PACKAGE_ROOT, 'reports', 'dev', readdirSync(join(PACKAGE_ROOT, 'reports', 'dev')).find((x) => x.endsWith('.jsonl'))!), 'utf8').split('\n')[0]!) as ResultRow;
    writeFileSync(f, `${JSON.stringify(row)}\n`);
    expect((await cli(['report', '--run', f, '--format', 'md'])).out).toContain('Preregistro: no consta en las filas');
  });

  it('a sidecar never overrides the hash the rows carry', async () => {
    const r = await cli(paid(['--preregistration', prereg], join(dir, 'p-sidecar')));
    const runFile = JSON.parse(r.out).run_file as string;
    writeFileSync(runFile.replace(/\.jsonl$/, '.prereg.json'), JSON.stringify({ preregistration_sha256: 'e'.repeat(64), preregistration_file: 'otro.md' }));
    const js = JSON.parse((await cli(['report', '--run', runFile, '--format', 'json'])).out) as { preregistration: { sha256: string; path: string | null } };
    expect(js.preregistration.sha256).toBe(sha);
    expect(js.preregistration.path).toBeNull();
  });
});
