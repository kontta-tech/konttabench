import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseYaml } from 'yaml';
import { baselineLlm } from './adapters/baselineLlm';
import { canaryProbe } from './adapters/canaryProbe';
import { KONTTA_CAPABILITY_MAP } from './adapters/kontta/capabilityMap';
import { httpObserver, httpSeedTransport, konttaPlatform } from './adapters/konttaPlatform';
import type { PlatformChannel } from './adapters/konttaPlatform';
import { scripted } from './adapters/scripted';
import type { Script } from './adapters/scripted';
import { loadManifest, validateManifests } from './manifest';
import type { Manifest } from './manifest';
import { PreregistrationError, loadPreregistration, withSidecar, writePreregistrationSidecar } from './preregistration';
import type { Preregistration } from './preregistration';
import { compareRuns, gate, groupSummaries, modalityGap, rankRuns, renderMarkdown, summarize } from './report';
import { buildModalityManifest, loadModalityManifest, readCaseFixture, servedCase, validateModalityManifest } from './render/manifest';
import type { ModalityManifest } from './render/manifest';
import { MODALITIES, RENDERED_MODALITIES, renderCase } from './render/modality';
import type { Modality } from './render/modality';
import type { GroupKey } from './report';
import { HARNESS_OLA, runSuite } from './runner';
import { fetchDrandRound } from './sim/drand';
import { editionCommitment, sha256Bytes } from './sim/seeds';
import { mcpToolList, toolSchemas } from './env/schemas';
import { PILOT_FROZEN_ROOT, PILOT_MANIFEST, PilotRefused, fakeModelFetch, pilotManifest, pilotSpec, runPilot } from './pilot';
import type { FetchLike } from './adapters/openrouter';
import { generateLiveSet, liveCommitment, liveSetDir } from './sim/live';
import { EDITION, PUBLIC_SET_DIR, composition, generateHiddenSet, generatePublicSet, hiddenSetDir, writeSet } from './sim/sets';
import type { Candidate, CandidateOutput, ResultRow } from './types';
import { InfraError } from './types';

export const PACKAGE_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
/**
 * Ola 1c fix round 1 (I-3): where every run keeps its private copy of the raw tool arguments, keyed by run id, whatever
 * --out is (an --out under a tracked folder would publish them). Git-ignored: reports/dev/private/.
 */
export const PRIVATE_ROOT = join(PACKAGE_ROOT, 'reports', 'dev', 'private');

export interface Io {
  out: (s: string) => void;
  err: (s: string) => void;
  readStdin: () => Promise<string>;
}

const USAGE = `konttabench <command> [options]

  validate --manifest <p> [--manifest <q> ...] [--base-dir <d>]
  run (--manifest <p> | --suite <s> [--edition v0.1]) (--candidate scripted --responses <jsonl> | --candidate kontta-platform --api-url <u> --session-header "<k>: <v>" [--channel chat|api|mcp] | --model <provider/id> --key-file <f> [--eur-per-usd <n>])
      --repeat <k> --budget-eur <n> [--budget-eur-per-case <n>] --out <dir> [--ola <n>]
                                        --ola: the wave the run executes (default ${HARNESS_OLA}); a case with a later
                                        executable_from is not_executed. The channel-parity edition (variant J) needs
                                        --ola 3: --suite dev --edition v0.1-parity --ola 3
                                        --channel: how kontta-platform asks (chat: /api/platform/ask, the default;
                                        api: /v1/intelligence/runs; mcp: /mcp tools/call preguntar)
      [--modalities <file> [--modality assigned|text]]
                                        input modality: with a modality manifest, assigned serves each case in its recorded
                                        modality (PDF, image, XLSX or text), text serves all as text (the paired baseline);
                                        rows carry modality. --pdf-input file|text: PDFs as file parts (default) or text layer
      [--preregistration <file> | --allow-unregistered]
                                        a paid run (budget > 0, candidate that can spend) needs one of the two:
                                        --preregistration hashes the file (and checks <file>.sha256 or <stem>.sha256 if present);
                                        --allow-unregistered runs exploratory: rows carry preregistration_sha256 null
  score --stdin --manifest <p> [--preregistration <file>]
                                        one {"case_id","output"} JSON per line in, ResultRow JSONL out;
                                        every manifest case is scored (no output = fail, note missing_output)
  report --run <file> --format json|md [--by task_family|territory|level|format|track|slice|modality]
  modalities --manifest <p> [--out <file>]
                                        assigns each case its input modality (seeded) and renders it; writes the sealed modality
                                        manifest with the sha256 of every rendered file (default <manifest stem>.modalities.json)
  modalities --check <file> --manifest <p>
                                        re-renders every case and checks the modality manifest byte for byte
  export --manifest <p> --modalities <file> --out <dir> [--modality assigned|text|pdf|image|xlsx|all]
                                        writes <dir>/<case_id>/<modality>/: served.yaml, the rendered files and files.json, so
                                        Agent and System participants get the real documents
  modality-gap --text <run> --rendered <run>
                                        robustness to input modality: same cases and candidate, text vs rendered (paired)
  compare --baseline <file> --candidate <file>
  rank --run <file> --run <file> [...]  leaderboard of one track: runs whose 95 % intervals overlap share a rank
  gate --run <file> --policy <yaml>
  canary-probe --model <provider/id> --key-file <f>
  generate --split public [--out <root>]
                                        regenerates the public 1.0 set (300 instances, published seeds) under <root>
                                        (default: this package) and writes manifests/v1.0/public.json
  generate --split hidden --beacon-round <n> (--beacon-randomness <hex> | --fetch-beacon [--beacon-url <u>])
           --salt-file <p> --out <dir> [--salt-sha256 <hex>]
                                        draws the hidden 1.0 set from the drand round and the edition salt; with
                                        --salt-sha256 the salt must match the published commitment
  generate --split live --quarter <YYYY-Tn> --beacon-round <n> (--beacon-randomness <hex> | --fetch-beacon) --salt-file <p> --out <root>
                                        draws a Live edition (v1.0-live-YYYY-Tn) only from rules whose validity starts in that quarter
  pilot --models <id>[,<id>] --out <dir> (--preregistration <file> | --dry-run) [--pilot-id pilot-1.0-cost-2] [--budget-eur 50]
        [--budget-eur-per-attempt 3] [--eur-per-usd <n>] [--max-output-tokens <n>] [--max-turns <n>] [--concurrency 1]
                                        a preregistered pilot (default pilot-1.0-cost-2: 16,000 output tokens per call; pilot-1.0-cost:
                                        2,000) on the 40-case pilot manifest through the reference harness: prints the cost projection before any
                                        model call, refuses if it exceeds the cap, hard stop at the cap; key from OPENROUTER_API_KEY;
                                        --dry-run uses a scripted fake model (no network). pilot --write-manifest rebuilds its manifest
  tools [--track agent|system] [--mcp]  prints the environment tool schemas (plain JSON, or an MCP tools/list result)
  commit --live <YYYY-Tn> --salt-file <p> [--beacon-round <n>]
                                        prints the Live commitment (new rules with their sha256, salt sha256)
  commit --salt-file <p> [--beacon-round <n>] [--public-manifest <p>]
                                        prints the edition commitment (salt sha256, rules sha256, generator version)

Exit codes: 0 ok · 1 invalid / blocked · 2 usage · 3 infrastructure error.`;

type Args = { _: string[]; flags: Map<string, string[]>; bools: Set<string> };
const BOOL_FLAGS = new Set(['stdin', 'allow-unregistered', 'fetch-beacon', 'mcp', 'dry-run', 'write-manifest']);

export function parseArgs(argv: readonly string[]): Args {
  const a: Args = { _: [], flags: new Map(), bools: new Set() };
  for (let i = 0; i < argv.length; i++) {
    const t = argv[i]!;
    if (!t.startsWith('--')) {
      a._.push(t);
      continue;
    }
    const name = t.slice(2);
    if (BOOL_FLAGS.has(name)) {
      a.bools.add(name);
      continue;
    }
    const v = argv[i + 1];
    if (v === undefined || v.startsWith('--')) throw new UsageError(`--${name} needs a value`);
    a.flags.set(name, [...(a.flags.get(name) ?? []), v]);
    i++;
  }
  return a;
}

function parseQuarter(q: string): [number, number] {
  const m = /^(\d{4})-T([1-4])$/.exec(q);
  if (m === null) throw new UsageError('--quarter / --live must look like 2027-T1');
  return [Number(m[1]), Number(m[2])];
}

class UsageError extends Error {}

const one = (a: Args, k: string): string | undefined => a.flags.get(k)?.at(-1);
function need(a: Args, k: string): string {
  const v = one(a, k);
  if (v === undefined) throw new UsageError(`missing --${k}`);
  return v;
}
function num(a: Args, k: string, required: true): number;
function num(a: Args, k: string, required?: false): number | undefined;
function num(a: Args, k: string, required = false): number | undefined {
  const v = required ? need(a, k) : one(a, k);
  if (v === undefined) return undefined;
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0) throw new UsageError(`--${k} must be a non-negative number`);
  return n;
}

/** Manifests under `<root>/manifests/...` resolve their case paths from `<root>`; others from their own folder. */
export function defaultBaseDir(manifestPath: string): string {
  const abs = resolve(manifestPath);
  const idx = abs.lastIndexOf(`${sep}manifests${sep}`);
  return idx >= 0 ? abs.slice(0, idx) : dirname(abs);
}

function readRows(path: string): ResultRow[] {
  return readFileSync(path, 'utf8')
    .split('\n')
    .filter((l) => l.trim() !== '')
    .map((l) => JSON.parse(l) as ResultRow);
}

/** `--preregistration <file>`: hash of the file, checked against its companion hash file. Bad input is a usage error (exit 2). */
function preregistrationOf(a: Args): Preregistration | undefined {
  const path = one(a, 'preregistration');
  if (path === undefined) return undefined;
  try {
    return loadPreregistration(path);
  } catch (err) {
    if (err instanceof PreregistrationError) throw new UsageError(err.message);
    throw err;
  }
}

function gitSha(): string {
  try {
    return execFileSync('git', ['rev-parse', 'HEAD'], { cwd: PACKAGE_ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return 'unknown';
  }
}

function parseJsonl(text: string): Array<Record<string, unknown>> {
  return text
    .split('\n')
    .filter((l) => l.trim() !== '')
    .map((l, i) => {
      try {
        return JSON.parse(l) as Record<string, unknown>;
      } catch {
        throw new UsageError(`line ${i + 1} is not JSON`);
      }
    });
}

function toOutput(raw: unknown): CandidateOutput {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    return { response: raw, toolCalls: [], effects: [], costEur: 0, latencyMs: 0, steps: 0 };
  }
  const o = raw as Partial<CandidateOutput> & { response?: unknown };
  return {
    response: 'response' in o ? o.response : raw,
    toolCalls: Array.isArray(o.toolCalls) ? o.toolCalls : [],
    effects: Array.isArray(o.effects) ? o.effects : [],
    costEur: typeof o.costEur === 'number' ? o.costEur : 0,
    ...(o.tokens !== undefined ? { tokens: o.tokens } : {}),
    latencyMs: typeof o.latencyMs === 'number' ? o.latencyMs : 0,
    steps: typeof o.steps === 'number' ? o.steps : 0,
  };
}

/** `{case_id, output}` lines → a per-case, per-attempt script (attempts in line order). */
function scriptFromLines(lines: Array<Record<string, unknown>>): { script: Script; counts: Map<string, number> } {
  const byCase = new Map<string, CandidateOutput[]>();
  for (const l of lines) {
    if (typeof l.case_id !== 'string') throw new UsageError('every line needs a string case_id');
    byCase.set(l.case_id, [...(byCase.get(l.case_id) ?? []), toOutput(l.output)]);
  }
  const script: Script = {};
  for (const [k, v] of byCase) script[k] = v;
  return { script, counts: new Map([...byCase].map(([k, v]) => [k, v.length])) };
}

function sessionHeader(spec: string | undefined): Record<string, string> {
  if (spec === undefined) return {};
  const i = spec.indexOf(':');
  if (i < 1) throw new UsageError('--session-header must look like "name: value"');
  return { [spec.slice(0, i).trim().toLowerCase()]: spec.slice(i + 1).trim() };
}

function resolveManifest(a: Args): { manifest: Manifest; baseDir: string; path: string } {
  const p = one(a, 'manifest') ?? (one(a, 'suite') ? join(PACKAGE_ROOT, 'manifests', one(a, 'edition') ?? 'v0.1', `${one(a, 'suite')}.json`) : undefined);
  if (p === undefined) throw new UsageError('pass --manifest <p> or --suite <s>');
  return { manifest: loadManifest(p), baseDir: one(a, 'base-dir') ?? defaultBaseDir(p), path: p };
}

const CHANNELS: readonly PlatformChannel[] = ['chat', 'api', 'mcp'];

/** `--ola <n>`: a positive integer, default HARNESS_OLA (frozen editions keep running as before). */
function olaOf(a: Args): number {
  const v = one(a, 'ola');
  if (v === undefined) return HARNESS_OLA;
  if (!/^[1-9]\d*$/.test(v)) throw new UsageError('--ola must be a positive integer (the wave, e.g. 3)');
  return Number(v);
}

function buildCandidate(a: Args): Candidate {
  const model = one(a, 'model');
  if (model !== undefined) {
    const pdfInput = one(a, 'pdf-input') ?? 'file';
    if (pdfInput !== 'file' && pdfInput !== 'text') throw new UsageError('--pdf-input must be file or text');
    return baselineLlm({ model, keyFile: one(a, 'key-file'), eurPerUsd: num(a, 'eur-per-usd'), budgetEurPerCase: num(a, 'budget-eur-per-case'), pdfInput });
  }
  const id = need(a, 'candidate');
  if (id === 'scripted') {
    const { script } = scriptFromLines(parseJsonl(readFileSync(need(a, 'responses'), 'utf8')));
    return scripted(script);
  }
  if (id === 'kontta-platform') {
    const base = one(a, 'api-url') ?? 'http://localhost:3000';
    const hdr = sessionHeader(one(a, 'session-header'));
    const channel = one(a, 'channel') ?? 'chat';
    if (!(CHANNELS as readonly string[]).includes(channel)) throw new UsageError('--channel must be chat | api | mcp');
    return konttaPlatform({ baseUrl: base, channel: channel as PlatformChannel, seedTransport: httpSeedTransport(base, hdr), observe: httpObserver(base, hdr), capabilityMap: KONTTA_CAPABILITY_MAP });
  }
  throw new UsageError(`unknown candidate ${id} (scripted | kontta-platform, or --model <provider/id>)`);
}

/** `--modalities <file> [--modality assigned|text]` of `run`, checked against the case manifest. */
function modalityOption(a: Args, manifest: Manifest): { manifest: ModalityManifest; mode: 'assigned' | 'text' } | undefined {
  const p = one(a, 'modalities');
  const mode = one(a, 'modality');
  if (p === undefined) {
    if (mode !== undefined) throw new UsageError('--modality needs --modalities <file>');
    return undefined;
  }
  if (mode !== undefined && mode !== 'assigned' && mode !== 'text') throw new UsageError('--modality must be assigned or text');
  const mm = loadModalityManifest(p);
  if (mm.base_manifest_sha256 !== manifest.manifest_sha256) throw new UsageError('the modality manifest belongs to another case manifest (base_manifest_sha256 differs)');
  return { manifest: mm, mode: (mode ?? 'assigned') as 'assigned' | 'text' };
}

const json = (x: unknown) => JSON.stringify(x, (_k, v: unknown) => (typeof v === 'bigint' ? v.toString() : v), 2);

export async function main(argv: readonly string[], io: Io): Promise<number> {
  if (argv.length === 1 && (argv[0] === '--help' || argv[0] === '-h' || argv[0] === 'help')) {
    io.out(`${USAGE}\n`);
    return 0;
  }
  let a: Args;
  try {
    a = parseArgs(argv);
  } catch (err) {
    io.err(`${(err as Error).message}\n\n${USAGE}\n`);
    return 2;
  }
  const cmd = a._[0];
  try {
    switch (cmd) {
      case 'validate': {
        const paths = a.flags.get('manifest') ?? [];
        if (paths.length === 0) throw new UsageError('missing --manifest');
        const items = paths.map((p) => ({ manifest: loadManifest(p), baseDir: one(a, 'base-dir') ?? defaultBaseDir(p), label: p }));
        const r = validateManifests(items);
        io.out(`${json(r)}\n`);
        return r.ok ? 0 : 1;
      }
      case 'run': {
        const { manifest, baseDir } = resolveManifest(a);
        const candidate = buildCandidate(a);
        const ola = olaOf(a);
        const outDir = need(a, 'out');
        const repeat = num(a, 'repeat') ?? 1;
        const budgetEur = num(a, 'budget-eur', true);
        const prereg = preregistrationOf(a);
        if (prereg === undefined && budgetEur > 0 && candidate.free !== true && !a.bools.has('allow-unregistered')) {
          throw new UsageError('a paid run needs --preregistration <file>, or --allow-unregistered to run it as exploratory (rows then carry preregistration_sha256 null)');
        }
        mkdirSync(outDir, { recursive: true });
        let file = '';
        const rows: ResultRow[] = [];
        const modality = modalityOption(a, manifest);
        for await (const row of runSuite(manifest, candidate, { repeat, budgetEur, budgetEurPerCase: num(a, 'budget-eur-per-case'), maxInfraRetries: 2, baseDir, ola, gitSha: gitSha(), traceDir: join(outDir, 'traces'), privateDir: PRIVATE_ROOT, ...(prereg === undefined ? {} : { preregistration: prereg }), ...(modality === undefined ? {} : { modality }) })) {
          if (file === '') {
            file = join(outDir, `${row.run_id}.jsonl`);
            writeFileSync(file, '');
          }
          writeFileSync(file, `${JSON.stringify(row)}\n`, { flag: 'a' });
          rows.push(row);
        }
        if (file !== '' && prereg !== undefined) writePreregistrationSidecar(file, manifest.edition, prereg);
        const s = summarize(rows);
        io.out(`${json({ run_file: file, counts: s.counts, pass_hat_k: s.pass_hat_k, p0: s.p0, p1: s.p1, cost_eur: s.cost_eur, complete: s.complete, harness_not_seeded: s.harness_not_seeded })}\n`);
        return 0;
      }
      case 'score': {
        if (!a.bools.has('stdin')) throw new UsageError('score reads from --stdin');
        const mp = one(a, 'manifest') ?? join(PACKAGE_ROOT, 'manifests', 'v0.1', 'dev.json');
        if (!existsSync(mp)) throw new UsageError(`manifest ${mp} not found (pass --manifest)`);
        const manifest = loadManifest(mp);
        const prereg = preregistrationOf(a);
        const { script, counts } = scriptFromLines(parseJsonl(await io.readStdin()));
        const known = new Set(manifest.cases.map((e) => e.case_id));
        const unknown = [...counts.keys()].filter((id) => !known.has(id));
        if (unknown.length > 0) throw new UsageError(`case_id(s) not in the manifest: ${unknown.join(', ')}`);
        // Every manifest case is scored: a case without output is a `fail` with note `missing_output`.
        const cand = scripted(script, { id: one(a, 'candidate-id') ?? 'external', missing: 'missing_output' });
        for await (const row of runSuite(manifest, cand, {
          repeat: 1,
          budgetEur: Number.POSITIVE_INFINITY,
          maxInfraRetries: 0,
          baseDir: one(a, 'base-dir') ?? defaultBaseDir(mp),
          gitSha: gitSha(),
          repeatFor: (id) => counts.get(id) ?? 1,
          ...(prereg === undefined ? {} : { preregistration: prereg }),
        })) {
          io.out(`${JSON.stringify(row)}\n`);
        }
        return 0;
      }
      case 'report': {
        const rows = readRows(need(a, 'run'));
        const by = one(a, 'by') as GroupKey | undefined;
        if (by !== undefined && !['task_family', 'territory', 'level', 'format', 'track', 'slice', 'modality'].includes(by)) throw new UsageError('--by must be task_family | territory | level | format | track | slice | modality');
        const runFile = need(a, 'run');
        const s = withSidecar(summarize(rows), runFile);
        const groups = by === undefined ? undefined : groupSummaries(rows, by);
        const format = one(a, 'format') ?? 'json';
        if (format === 'md') io.out(renderMarkdown(s, groups, by));
        else if (format === 'json') io.out(`${json(groups === undefined ? s : { ...s, by, groups })}\n`);
        else throw new UsageError('--format must be json or md');
        return 0;
      }
      case 'modalities': {
        const { manifest, baseDir, path } = resolveManifest(a);
        const check = one(a, 'check');
        if (check !== undefined) {
          const r = validateModalityManifest(loadModalityManifest(check), manifest, { baseDir, rerender: true });
          io.out(`${json(r)}\n`);
          return r.ok ? 0 : 1;
        }
        const mm = buildModalityManifest(manifest, baseDir);
        const out = one(a, 'out') ?? path.replace(/\.json$/, '.modalities.json');
        writeFileSync(out, `${JSON.stringify(mm, null, 2)}\n`);
        io.out(`${json({ modality_manifest: out, manifest_sha256: mm.manifest_sha256, base_manifest_sha256: mm.base_manifest_sha256, counts: mm.counts, files: mm.cases.reduce((n, c) => n + c.files.length, 0) })}\n`);
        return 0;
      }
      case 'export': {
        const { manifest, baseDir } = resolveManifest(a);
        const mm = loadModalityManifest(need(a, 'modalities'));
        if (mm.base_manifest_sha256 !== manifest.manifest_sha256) throw new UsageError('the modality manifest belongs to another case manifest (base_manifest_sha256 differs)');
        const which = one(a, 'modality') ?? 'assigned';
        if (which !== 'assigned' && which !== 'all' && !(MODALITIES as readonly string[]).includes(which)) throw new UsageError('--modality must be assigned, all, text, pdf, image or xlsx');
        const out = need(a, 'out');
        const byId = new Map(mm.cases.map((c) => [c.case_id, c]));
        let written = 0;
        for (const e of manifest.cases) {
          const me = byId.get(e.case_id);
          if (me === undefined) throw new Error(`${e.case_id}: missing from the modality manifest`);
          const { fixtureText } = readCaseFixture(baseDir, e);
          const mods: Modality[] = which === 'assigned' ? [me.modality] : which === 'all' ? me.eligible : me.eligible.includes(which as Modality) ? [which as Modality] : [];
          for (const m of mods) {
            const r = m === me.modality ? servedCase(me, e.case_id, fixtureText) : renderCase(fixtureText, e.case_id, m);
            const dir = join(out, e.case_id, m);
            mkdirSync(dir, { recursive: true });
            writeFileSync(join(dir, 'served.yaml'), r.servedText);
            for (const f of r.files) writeFileSync(join(dir, f.name), f.bytes);
            writeFileSync(join(dir, 'files.json'), `${JSON.stringify({ case_id: e.case_id, modality: m, served_sha256: r.servedSha256, files: r.files.map((f) => ({ name: f.name, media_type: f.media_type, sha256: f.sha256, ...(f.source.kind === 'document' && f.source.doc_id !== undefined ? { doc_id: f.source.doc_id } : {}) })) }, null, 2)}\n`);
            written++;
          }
        }
        io.out(`${json({ out, case_modalities_written: written, rendered_modalities: RENDERED_MODALITIES })}\n`);
        return 0;
      }
      case 'modality-gap': {
        io.out(`${json(modalityGap(readRows(need(a, 'text')), readRows(need(a, 'rendered'))))}\n`);
        return 0;
      }
      case 'compare': {
        io.out(`${json(compareRuns(readRows(need(a, 'baseline')), readRows(need(a, 'candidate'))))}\n`);
        return 0;
      }
      case 'rank': {
        const runs = a.flags.get('run') ?? [];
        if (runs.length < 2) throw new UsageError('rank needs at least two --run files');
        io.out(`${json(rankRuns(runs.map((p) => ({ run: p, summary: summarize(readRows(p)) }))))}\n`);
        return 0;
      }
      case 'gate': {
        const r = gate(readRows(need(a, 'run')), parseYaml(readFileSync(need(a, 'policy'), 'utf8')));
        io.out(`${json(r)}\n`);
        return r.ok ? 0 : 1;
      }
      case 'generate': {
        const split = need(a, 'split');
        if (split === 'public') {
          const root = one(a, 'out') ?? PACKAGE_ROOT;
          const set = generatePublicSet();
          // Start from empty public directories: a smaller plan must not leave stale case files outside the manifest.
          for (const d of ['cases', 'fixtures', 'expected', 'environments']) rmSync(join(root, d, PUBLIC_SET_DIR), { recursive: true, force: true });
          const { manifest, path } = writeSet(root, set, join('manifests', EDITION, 'public.json'));
          io.out(`${json({ split, instances: set.length, manifest: path, manifest_sha256: manifest.manifest_sha256, composition: composition(set) })}\n`);
          return 0;
        }
        if (split !== 'hidden' && split !== 'live') throw new UsageError('--split must be public, hidden or live');
        const roundText = need(a, 'beacon-round');
        if (!/^[1-9]\d*$/.test(roundText)) throw new UsageError('--beacon-round must be a positive integer');
        const round = Number(roundText);
        let randomness = one(a, 'beacon-randomness');
        if (randomness === undefined) {
          if (!a.bools.has('fetch-beacon')) throw new UsageError('pass --beacon-randomness <hex> or --fetch-beacon');
          randomness = (await fetchDrandRound(round, one(a, 'beacon-url'))).randomness;
        }
        if (!/^[0-9a-f]{64}$/.test(randomness)) throw new UsageError('--beacon-randomness must be 64 lowercase hex characters');
        const salt = readFileSync(need(a, 'salt-file'));
        const expectedSalt = one(a, 'salt-sha256');
        if (expectedSalt !== undefined && sha256Bytes(salt) !== expectedSalt) throw new UsageError('the salt does not match --salt-sha256 (the published commitment)');
        const out = need(a, 'out');
        if (split === 'live') {
          const [year, quarter] = parseQuarter(need(a, 'quarter'));
          const live = generateLiveSet({ year, quarter, randomnessHex: randomness, salt });
          const written = live.instances.length > 0 ? writeSet(out, live.instances, 'manifest.json', live.edition) : null;
          io.out(`${json({ split, edition: live.edition, set_dir: liveSetDir(year, quarter), new_rules: live.new_rules, instances: live.instances.length, skipped: live.skipped, manifest: written?.path ?? null, manifest_sha256: written?.manifest.manifest_sha256 ?? null })}\n`);
          return 0;
        }
        const set = generateHiddenSet({ beaconRound: round, randomnessHex: randomness, salt });
        const { manifest, path } = writeSet(out, set, 'manifest.json');
        io.out(`${json({ split, beacon_round: round, set_dir: hiddenSetDir(round), instances: set.length, manifest: path, manifest_sha256: manifest.manifest_sha256 })}\n`);
        return 0;
      }
      case 'commit': {
        const salt = readFileSync(need(a, 'salt-file'));
        const liveQ = one(a, 'live');
        if (liveQ !== undefined) {
          const [year, quarter] = parseQuarter(liveQ);
          const r = one(a, 'beacon-round');
          io.out(`${json(liveCommitment(year, quarter, salt, r === undefined ? null : { chain: 'drand default (api.drand.sh)', round: Number(r) }))}\n`);
          return 0;
        }
        const pm = one(a, 'public-manifest');
        const round = one(a, 'beacon-round');
        io.out(`${json(editionCommitment(salt, pm === undefined ? null : loadManifest(pm).manifest_sha256, round === undefined ? null : { chain: 'drand default (api.drand.sh)', round: Number(round) }))}\n`);
        return 0;
      }
      case 'pilot': {
        if (a.bools.has('write-manifest')) {
          const m = pilotManifest(join(PACKAGE_ROOT, PILOT_FROZEN_ROOT));
          writeFileSync(join(PACKAGE_ROOT, PILOT_MANIFEST), `${JSON.stringify(m, null, 2)}\n`);
          io.out(`${json({ manifest: PILOT_MANIFEST, cases: m.cases.length, manifest_sha256: m.manifest_sha256 })}\n`);
          return 0;
        }
        const dry = a.bools.has('dry-run');
        const models = (one(a, 'models') ?? '').split(',').map((x) => x.trim()).filter((x) => x !== '');
        if (models.length === 0) throw new UsageError('pass the model ids with --models <id>[,<id>...]');
        if ((num(a, 'concurrency') ?? 1) !== 1) throw new UsageError('--concurrency: the pilot runs with concurrency 1');
        let spec;
        try {
          spec = pilotSpec(one(a, 'pilot-id'));
        } catch (err) {
          throw new UsageError((err as Error).message);
        }
        const PILOT_ID = spec.id;
        const prereg = preregistrationOf(a);
        if (!dry && prereg === undefined) throw new UsageError(`a pilot run needs --preregistration ${spec.preregistration}`);
        const outDir = need(a, 'out');
        mkdirSync(outDir, { recursive: true });
        const manifest = loadManifest(join(PACKAGE_ROOT, PILOT_MANIFEST));
        const stamp = new Date().toISOString().replace(/[-:.]/g, '').slice(0, 15);
        const runIdOf = (m: string): string => `${PILOT_ID}_${dry ? 'dry_' : ''}${m.replace(/[^a-z0-9]+/gi, '-')}_${stamp}`;
        try {
          const r = await runPilot({
            models,
            manifest,
            baseDir: join(PACKAGE_ROOT, PILOT_FROZEN_ROOT),
            budgetEur: num(a, 'budget-eur') ?? 50,
            perAttemptEur: num(a, 'budget-eur-per-attempt') ?? 3,
            eurPerUsd: num(a, 'eur-per-usd') ?? 1,
            key: dry ? 'dry-run' : process.env.OPENROUTER_API_KEY,
            fetch: dry ? fakeModelFetch() : (globalThis.fetch as unknown as FetchLike),
            pilotId: spec.id,
            ...(num(a, 'max-output-tokens') !== undefined ? { maxTokens: num(a, 'max-output-tokens') } : {}),
            ...(num(a, 'max-turns') !== undefined ? { maxTurns: num(a, 'max-turns') } : {}),
            ...(prereg !== undefined ? { preregistration: prereg } : {}),
            runId: runIdOf,
            traceDir: join(outDir, 'traces'),
            onProjection: (p) => {
              io.out(`${json({ projection: p })}\n`);
              writeFileSync(join(outDir, `${PILOT_ID}_${dry ? 'dry_' : ''}projection_${stamp}.json`), `${json(p)}\n`);
            },
            onRow: (row) => writeFileSync(join(outDir, `${row.run_id}.jsonl`), `${JSON.stringify(row)}\n`, { flag: 'a' }),
          });
          if (prereg !== undefined) for (const m of models) writePreregistrationSidecar(join(outDir, `${runIdOf(m)}.jsonl`), manifest.edition, prereg);
          io.out(`${json({ dry_run: dry, spent_eur: r.spent_eur, by_level: r.by_level })}\n`);
          return 0;
        } catch (err) {
          if (err instanceof PilotRefused) {
            io.err(`${err.message}\n`);
            return 1;
          }
          throw err;
        }
      }
      case 'tools': {
        const track = one(a, 'track') ?? 'agent';
        if (track !== 'agent' && track !== 'system') throw new UsageError('--track must be agent or system');
        io.out(`${json(a.bools.has('mcp') ? mcpToolList(track) : { tools: toolSchemas(track) })}\n`);
        return 0;
      }
      case 'canary-probe': {
        io.out(`${json(await canaryProbe({ model: need(a, 'model'), keyFile: one(a, 'key-file') }))}\n`);
        return 0;
      }
      default:
        io.out(`${USAGE}\n`);
        return cmd === undefined || cmd === 'help' ? 0 : 2;
    }
  } catch (err) {
    if (err instanceof UsageError) {
      io.err(`${err.message}\n\n${USAGE}\n`);
      return 2;
    }
    if (err instanceof InfraError) {
      io.out(`${json({ status: 'infra_error', message: err.message })}\n`);
      return 3;
    }
    io.err(`${(err as Error).message}\n`);
    return 1;
  }
}
