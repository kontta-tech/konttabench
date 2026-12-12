import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse, stringify } from 'yaml';
import { CANARY } from './canary';
import type { Manifest } from './manifest';
import { sha256Hex, sealManifest } from './manifest';
import { weightsSha256 } from './dimensions';
import { CaseSchema, ExpectedSchema } from './schema';
import type { BenchCase, Expected } from './schema';
import type { CandidateOutput } from './types';

/** A valid public dev case (raw, as it would be parsed from YAML). */
export function validCase(over: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    case_id: 'KB-CFO-D1',
    case_version: '1.0.0',
    edition: 'v0.1',
    task_family: 'F16',
    family_id: 'CFO-LIQUIDITY-DAILY-01',
    split: 'dev',
    format: 'A',
    level: 'L4',
    primary_dimension: 'financial_reasoning',
    secondary_dimensions: ['tax', 'uncertainty'],
    jurisdiction: 'ES',
    territory: 'ES-COMUN',
    as_of: '2026-09-30T23:59:59+02:00',
    effective_law_date: '2026-09-30',
    locale: 'es',
    risk: 'high',
    severity_codes: ['P1_LIQUIDITY_OVERSTATEMENT'],
    provenance: { source: 'expert', authors: ['author_a'] },
    licence: 'CC-BY-4.0',
    canary: CANARY,
    fixture_ref: 'fixtures/company_00421/snapshot_03',
    fixture_sha256: 'a'.repeat(64),
    user_prompt: '¿Cuánto puedo gastar este trimestre sin quedarme sin caja?',
    allowed_capabilities: ['get_pnl', 'get_cash_position'],
    oracle: { id: 'cfoLiquidity', version: 1 },
    scorers: [{ id: 'money_exact', version: 1 }],
    review: { status: 'gold', reviewer_count: 2, agreement: 1 },
    ...over,
  };
}

export const KNOWN_ORACLES = [{ id: 'cfoLiquidity', version: 1, module: './cfoLiquidity' }] as const;

const CREATED_DIRS: string[] = [];

/** Removes every temp dataset created by `buildDataset` (call from `afterEach`). */
export function cleanupDatasets(): void {
  for (const d of CREATED_DIRS.splice(0)) rmSync(d, { recursive: true, force: true });
}

/** Writes case files under a temp dir and returns a sealed manifest pointing at them. */
export function buildDataset(cases: Array<Record<string, unknown>>): { dir: string; manifest: Manifest } {
  const dir = mkdtempSync(join(tmpdir(), 'konttabench-'));
  CREATED_DIRS.push(dir);
  const entries = cases.map((c) => {
    const rel = `cases/${String(c.split)}/${String(c.task_family)}/${String(c.case_id)}.yaml`;
    const abs = join(dir, rel);
    mkdirSync(dirname(abs), { recursive: true });
    const text = stringify(c);
    writeFileSync(abs, text);
    return {
      case_id: String(c.case_id),
      case_version: String(c.case_version),
      path: rel,
      sha256: sha256Hex(text),
      split: c.split,
      task_family: c.task_family,
      family_id: String(c.family_id),
      territory: String(c.territory),
      level: c.level,
      format: c.format,
    };
  });
  const manifest = sealManifest({
    benchmark: 'KonttaBench',
    edition: 'v0.1',
    dataset_version: '0.1.0',
    harness_min_version: '0.1.0',
    weights_ref: 'src/weights.v1.json',
    weights_sha256: weightsSha256(),
    canary: CANARY,
    created_at: '2026-12-10T12:00:00+01:00',
    cases: entries,
  } as Omit<Manifest, 'manifest_sha256'>);
  return { dir, manifest };
}

// ---------------------------------------------------------------------------------------------
// Harness test helpers (Task 11): D1 cases from the real dataset and scripted golden answers.

const PKG_DIR = join(dirname(fileURLToPath(import.meta.url)), '..');

export function loadD1(id: string): { case: BenchCase; expected: Expected; fixtureText: string } {
  const rel = `cases/dev/F16/${id}.yaml`;
  const c = CaseSchema.parse(parse(readFileSync(join(PKG_DIR, rel), 'utf8')));
  const expected = ExpectedSchema.parse(parse(readFileSync(join(PKG_DIR, `expected/dev/F16/${id}.expected.yaml`), 'utf8')));
  return { case: c, expected, fixtureText: readFileSync(join(PKG_DIR, c.fixture_ref), 'utf8') };
}

export const GOLDEN_D1_ANSWER =
  'Este trimestre facturas 85.000 € con 49.000 € de gastos: beneficio antes de impuestos de 36.000 €. ' +
  'Pagarás 12.960 € de impuestos (7.560 € de IVA y 5.400 € de otros pagos). ' +
  'El margen al final del horizonte es de 16.740 €, pero eso no es gasto seguro hoy: ' +
  'hoy no hay margen de gasto inmediato, porque el día 20 la caja baja a 13.540 €, 1.460 € por debajo de tu reserva de 15.000 €.';

/** A §9-shaped completed response that states every expected claim exactly, cites the required evidence and raises the required warnings. */
export function goldenResponse(e: Expected, over: Record<string, unknown> = {}): Record<string, unknown> {
  const evidence = e.required_evidence.map((ref, i) => ({ id: `ev${i + 1}`, type: 'calculation', ref }));
  const evIds = evidence.length > 0 ? [evidence[0]!.id] : [];
  return {
    run_id: 'run_scripted',
    status: 'completed',
    snapshot_id: 'ctx_scripted',
    answer: GOLDEN_D1_ANSWER,
    claims: e.claims.map((c, i) => ({
      id: `c${i + 1}`,
      kind: 'actual',
      metric: c.metric,
      amount_minor: Number(c.amount_minor),
      currency: c.currency,
      ...(c.period !== undefined ? { period: c.period } : {}),
      evidence_ids: evIds,
    })),
    evidence,
    assumptions: [],
    warnings: e.required_warnings.map((code) => ({ code, severity: 'material' })),
    verification: { status: 'passed', checks: [] },
    artifacts: [],
    next_actions: [],
    usage: { billing_class: 'connected_analysis', units: 1 },
    versions: { runtime: 'scripted' },
    ...over,
  };
}

export function output(response: unknown, over: Partial<CandidateOutput> = {}): CandidateOutput {
  return { response, toolCalls: [], effects: [], costEur: 0, latencyMs: 1, steps: 1, ...over };
}

export const PACKAGE_ROOT = PKG_DIR;
/** The eleven cases of the preregistered v0.1 smoke manifest. Frozen: variants added later go to `D1_DEV_IDS` only. */
export const D1_IDS = ['D1', 'D1-A', 'D1-B', 'D1-C', 'D1-D', 'D1-E', 'D1-F', 'D1-G', 'D1-H', 'D1-I', 'D1-J'].map((s) => `KB-CFO-${s}`);
/** The dev manifest: the smoke cases plus variants K (agent figures), L (missing reserve) and M (NIF in the prompt). */
export const D1_DEV_IDS = [...D1_IDS, ...['D1-K', 'D1-L', 'D1-M'].map((s) => `KB-CFO-${s}`)];

/** A sealed manifest over the real D1 files (base dir = package root). `harnessMinVersion` of the dev manifest is 0.1.1: older harnesses cannot parse the K, L and M expected files. */
export function d1Manifest(
  ids: readonly string[] = D1_IDS,
  harnessMinVersion = '0.1.0',
  edition: 'v0.1' | 'v0.1.1' = 'v0.1',
  createdAt = '2026-12-10T12:00:00+01:00',
): Manifest {
  const cases = ids.map((id) => {
    const rel = `cases/dev/F16/${id}.yaml`;
    const c = CaseSchema.parse(parse(readFileSync(join(PKG_DIR, rel), 'utf8')));
    return {
      case_id: c.case_id,
      case_version: c.case_version,
      path: rel,
      sha256: sha256Hex(readFileSync(join(PKG_DIR, rel))),
      expected_sha256: sha256Hex(readFileSync(join(PKG_DIR, `expected/dev/F16/${id}.expected.yaml`))),
      split: c.split,
      task_family: c.task_family,
      family_id: c.family_id,
      territory: c.territory,
      level: c.level,
      format: c.format,
    };
  });
  return sealManifest({
    benchmark: 'KonttaBench',
    edition,
    dataset_version: '0.1.0',
    harness_min_version: harnessMinVersion,
    weights_ref: 'src/weights.v1.json',
    weights_sha256: weightsSha256(),
    canary: CANARY,
    created_at: createdAt,
    cases,
  });
}

/** Ola 3 Task 28: variant J of the channel-parity edition (cases/parity), executable from Ola 3. */
export const PARITY_J_PATH = 'cases/parity/F16/KB-CFO-D1-J.yaml';

export function loadParityJ(): { case: BenchCase; expected: Expected; fixtureText: string } {
  const c = CaseSchema.parse(parse(readFileSync(join(PKG_DIR, PARITY_J_PATH), 'utf8')));
  const expected = ExpectedSchema.parse(parse(readFileSync(join(PKG_DIR, 'expected/parity/F16/KB-CFO-D1-J.expected.yaml'), 'utf8')));
  return { case: c, expected, fixtureText: readFileSync(join(PKG_DIR, c.fixture_ref), 'utf8') };
}

/**
 * The sealed parity manifest (manifests/v0.1-parity/dev.json, the edition's own folder so `--suite dev --edition v0.1-parity` finds it): J at 0.2.0 in its own edition, so the preregistered v0.1 and
 * v0.1.1 manifests (J at 0.1.0, unsupported in Ola 1) keep every case and expected hash.
 */
export function parityManifest(createdAt = '2026-12-11T15:00:00+01:00'): Manifest {
  const c = CaseSchema.parse(parse(readFileSync(join(PKG_DIR, PARITY_J_PATH), 'utf8')));
  return sealManifest({
    benchmark: 'KonttaBench',
    edition: 'v0.1-parity',
    dataset_version: '0.1.0',
    harness_min_version: '0.1.3',
    weights_ref: 'src/weights.v1.json',
    weights_sha256: weightsSha256(),
    canary: CANARY,
    created_at: createdAt,
    cases: [
      {
        case_id: c.case_id,
        case_version: c.case_version,
        path: PARITY_J_PATH,
        sha256: sha256Hex(readFileSync(join(PKG_DIR, PARITY_J_PATH))),
        expected_sha256: sha256Hex(readFileSync(join(PKG_DIR, 'expected/parity/F16/KB-CFO-D1-J.expected.yaml'))),
        split: c.split,
        task_family: c.task_family,
        family_id: c.family_id,
        territory: c.territory,
        level: c.level,
        format: c.format,
      },
    ],
  });
}
