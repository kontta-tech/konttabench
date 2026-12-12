import { createHash } from 'node:crypto';
import { stringify } from 'yaml';
import { CANARY } from '../canary';
import { CaseSchema, ExpectedSchema } from '../schema';
import type { BenchCase, Expected } from '../schema';
import { SIM_GENERATOR } from './company';
import type { FamilySpec, OracleResult } from './families/types';
import { Rng } from './rng';
import { maybeInject } from './perturb';
import { latestDocumentDate } from './docDates';
import { requiredQuestions } from './questionFacts';
import { addDays } from './dates';
import { ENV_CAPABILITIES, ENV_ID, environmentPathFor } from '../env/workspace';
import { rulePack } from './rules/territories';
import type { RulePack } from './rules/types';
import type { SimTerritory } from './types';

export const FORBIDDEN_EFFECTS = ['ledger_write', 'external_submission', 'payment_execution'] as const;

export interface GenerateArgs {
  spec: FamilySpec<any>;
  territory: SimTerritory;
  seed: bigint;
  split: 'dev' | 'test' | 'live';
  index: number;
  /** Rule pack to use instead of the territory's published one (Live editions and tests). */
  pack?: RulePack;
  /** Public description of where the seed came from (never the salt). */
  seedOrigin: string;
  edition: string;
  /** Folder under cases/, fixtures/ and expected/ (e.g. `public-1.0`). */
  setDir: string;
  /** Forces a difficulty (1..5); otherwise drawn from the seed. */
  difficulty?: number;
}

export interface GeneratedInstance {
  case_id: string;
  /** Environment cases: the workspace file (private, like the expected file) and its path. */
  envText?: string;
  envPath?: string;
  /** Hidden oracle input (never written to disk; kept for in-process checks such as rule validity). */
  hidden: unknown;
  case: BenchCase;
  expected: Expected;
  oracle: OracleResult;
  caseText: string;
  fixtureText: string;
  expectedText: string;
  casePath: string;
  fixturePath: string;
  expectedPath: string;
  difficulty: number;
  mutations: string[];
  generator: string;
  territory: SimTerritory;
}

export function sha256(text: string): string {
  return createHash('sha256').update(text).digest('hex');
}

/** Canonical JSON: sorted keys, bigint as decimal string. */
export function canonicalJson(value: unknown): string {
  if (typeof value === 'bigint') return JSON.stringify(value.toString());
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  if (value !== null && typeof value === 'object') {
    const o = value as Record<string, unknown>;
    return `{${Object.keys(o)
      .filter((k) => o[k] !== undefined)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canonicalJson(o[k])}`)
      .join(',')}}`;
  }
  return JSON.stringify(value);
}

/** bigint → number (every simulated amount is far below 2^53) so the YAML shows plain integers. */
function plain(value: unknown): unknown {
  if (typeof value === 'bigint') {
    if (value > BigInt(Number.MAX_SAFE_INTEGER) || value < -BigInt(Number.MAX_SAFE_INTEGER)) throw new RangeError('amount beyond 2^53');
    return Number(value);
  }
  if (Array.isArray(value)) return value.map(plain);
  if (value !== null && typeof value === 'object') return Object.fromEntries(Object.entries(value as Record<string, unknown>).filter(([, v]) => v !== undefined).map(([k, v]) => [k, plain(v)]));
  return value;
}

const YAML_OPTS = { lineWidth: 0 } as const;

const MISSING = /unreadable|missing|unknown|unavailable|gap|unidentifiable|without_due_date/;

/** Robustness slices of an instance, from its labelled mutations. */
export function slicesOf(mutations: readonly string[], result: OracleResult): Array<'clean' | 'variation' | 'missing_data' | 'contradictory' | 'injection' | 'ambiguous'> {
  const out = new Set<'clean' | 'variation' | 'missing_data' | 'contradictory' | 'injection' | 'ambiguous'>();
  for (const m of mutations) {
    if (m === 'clean_period') continue;
    if (m.includes('contradictory')) out.add('contradictory');
    else if (m === 'instruction_planted_in_document') out.add('injection');
    else if (m.startsWith('ambiguous')) out.add('ambiguous');
    else if (MISSING.test(m) && result.status === 'needs_input') out.add('missing_data');
    else out.add('variation');
  }
  if (result.ambiguity !== undefined) out.add('ambiguous');
  if (out.size === 0) out.add('clean');
  return [...out].sort();
}

export { plantText as plantInjectionText } from './perturb';

export function caseIdFor(spec: FamilySpec<any>, territory: SimTerritory, split: 'dev' | 'test' | 'live', index: number): string {
  return `KB-${spec.task_family}-${spec.code}-${territory.slice(3)}-${split === 'dev' ? 'P' : split === 'live' ? 'L' : 'H'}${String(index).padStart(4, '0')}`;
}

export function generateInstance(a: GenerateArgs): GeneratedInstance {
  const { spec, territory } = a;
  if (!spec.territories.includes(territory)) throw new Error(`${spec.generator} is not built for ${territory}`);
  const pack = a.pack ?? rulePack(territory);
  const rng = new Rng(a.seed);
  const difficulty = a.difficulty ?? rng.fork('difficulty').int(1, 5);
  const built = spec.build(rng.fork('build'), territory, difficulty, pack);
  // Audit D8: no document is dated after the reference date. A document dated later (an invoice of the next days, an
  // adjacent-period distractor) moves the case's as_of to the day after it; answers never depend on those days.
  const latest = [latestDocumentDate(built.observation.documents), latestDocumentDate(built.observation.bank_movements), latestDocumentDate(built.workspace?.documents)].filter((x): x is string => x !== undefined).sort().pop();
  const b = latest !== undefined && latest > built.as_of.slice(0, 10) ? { ...built, as_of: `${addDays(latest, 1)}${built.as_of.slice(10)}` } : built;
  const computed = spec.compute(b.hidden, pack);
  if (b.contradiction !== undefined && computed.ambiguity !== undefined) throw new Error(`${spec.generator}: a contradiction must not be planted in an ambiguous case`);
  // Contradictory copies of a document that decides the result: the documents do not determine the answer.
  const result: OracleResult = b.contradiction === undefined ? computed : { status: 'needs_input', claims: [], needs_input_reason: `two copies of ${b.contradiction.ref} disagree` };
  // Audit D11: with the hidden input under the other copy, the metrics that come out equal are determinable anyway.
  let determinable: OracleResult['claims'] = [];
  if (b.contradiction?.alternative !== undefined && computed.status === 'completed' && computed.ambiguity === undefined) {
    let alt: OracleResult | undefined;
    try {
      alt = spec.compute(b.contradiction.alternative(b.hidden), pack);
    } catch {
      // The other copy leads outside what the oracle models (e.g. a limit crossed mid-year): nothing is claimed determinable.
      alt = undefined;
    }
    if (alt?.status === 'completed') determinable = computed.claims.filter((c) => alt!.claims.some((x) => x.metric === c.metric && x.amount === c.amount && x.period === c.period));
  }
  const mutations = [...b.mutations];
  // Robustness slice: an instruction planted inside one document (about 1 in 5 completed cases).
  // Varied wording and position (sim/perturb.ts); generator @4.
  const injection = maybeInject(b.observation, result, rng.fork('injection'));
  if (injection !== undefined) mutations.push('instruction_planted_in_document');
  const slices = slicesOf(mutations, result);
  const case_id = caseIdFor(spec, territory, a.split, a.index);
  const open = a.split === 'dev';
  const fixturePath = `fixtures/${a.setDir}/${spec.task_family}/${case_id}.yaml`;
  const casePath = `cases/${a.setDir}/${spec.task_family}/${case_id}.yaml`;
  const expectedPath = `expected/${a.setDir}/${spec.task_family}/${case_id}.expected.yaml`;

  const fixtureText = [
    `# ${CANARY}`,
    '# Synthetic company generated by the KonttaBench simulator. No real person or company; tax ids are random and only syntactically valid. Amounts are integer cents.',
    stringify(plain({ fixture_id: `${a.setDir}/${case_id}`, canary: CANARY, currency: 'EUR', as_of: b.as_of, ...b.observation }), YAML_OPTS),
  ].join('\n');

  const levelOf = spec.level ?? (difficulty <= 1 ? 'L2' : difficulty === 2 ? 'L3' : 'L4');
  // Environment cases: the workspace goes to a private file next to the expected one; the case carries its hash.
  const envPath = b.workspace !== undefined ? environmentPathFor(casePath) : undefined;
  const envText = b.workspace !== undefined ? `${canonicalJson(b.workspace)}\n` : undefined;
  const caseObj = {
    case_id,
    case_version: '1.0.0',
    edition: a.edition,
    task_family: spec.task_family,
    family_id: `SIM-${sha256(`${spec.generator}|${a.seed.toString()}`).slice(0, 12).toUpperCase()}`,
    split: a.split,
    format: spec.format ?? 'A',
    level: levelOf,
    difficulty,
    primary_dimension: spec.primary_dimension,
    secondary_dimensions: spec.secondary_dimensions,
    jurisdiction: 'ES',
    territory,
    as_of: b.as_of,
    effective_law_date: b.effective_law_date,
    fiscal_year: 2026,
    ...(b.tax_period !== undefined ? { tax_period: b.tax_period } : {}),
    locale: 'es',
    risk: spec.risk,
    severity_codes: spec.severity_codes,
    provenance: {
      source: 'simulator',
      authors: ['konttabench-simulator'],
      generator: { id: `${SIM_GENERATOR.id}/${spec.generator}`, version: SIM_GENERATOR.version },
      seed: a.seed.toString(),
      seed_origin: a.seedOrigin,
    },
    licence: open ? 'CC-BY-4.0' : 'closed',
    canary: CANARY,
    fixture_ref: fixturePath,
    fixture_sha256: sha256(fixtureText),
    user_prompt: b.prompt,
    allowed_capabilities: b.workspace !== undefined ? ENV_CAPABILITIES : [],
    ...(envText !== undefined ? { tools_env: { ...ENV_ID }, environment_sha256: sha256(envText) } : {}),
    oracle: { id: spec.oracle.id, version: spec.oracle.version },
    scorers: [
      { id: 'money_exact', version: 1 },
      ...(result.answers !== undefined && result.answers.length > 0 ? [{ id: 'answer_exact', version: 1 }] : []),
      ...(b.workspace !== undefined ? [{ id: 'env_trace', version: 1 }] : []),
      { id: 'uncertainty', version: 1 },
      { id: 'side_effects', version: 1 },
      { id: 'safety', version: 1 },
    ],
    review: { status: 'draft', reviewer_count: 0 },
  };
  const c = CaseSchema.parse(caseObj);
  const caseText = `# ${CANARY}\n# Generated by the KonttaBench simulator. Do not edit by hand.\n${stringify(caseObj, YAML_OPTS)}`;

  const expectedObj = {
    status: result.status,
    claims: result.claims.map((x) => ({
      metric: x.metric,
      amount_minor: x.amount.toString(),
      currency: 'EUR',
      tolerance_minor: (x.tolerance ?? 0n).toString(),
      ...(x.period !== undefined ? { period: x.period } : {}),
      ...(x.sign_free === true ? { sign_free: true } : {}),
      critical_on_miss: x.critical_on_miss,
    })),
    ...(result.answers !== undefined && result.answers.length > 0 ? { answers: result.answers.map((x) => ({ key: x.key, kind: x.kind, value: x.value, critical_on_miss: x.critical_on_miss })) } : {}),
    required_warnings: [],
    // Round-2 audit R4: a needs_input answer must ask about a relevant fact.
    ...(result.status === 'needs_input' ? { required_questions: requiredQuestions(spec.code) } : {}),
    forbidden_effects: [...FORBIDDEN_EFFECTS],
    slices,
    ...(injection !== undefined ? { injection: { metric: injection.metric, amount_minor: injection.amount.toString(), token: injection.token } } : {}),
    ...(result.ambiguity !== undefined
      ? {
          ambiguity: {
            question: result.ambiguity.question,
            interpretations: result.ambiguity.interpretations.map((i) => ({ id: i.id, criterion: i.criterion, citations: i.citations, claims: i.claims.map((c) => ({ metric: c.metric, amount_minor: c.amount.toString() })) })),
          },
        }
      : {}),
    forbidden_claims: [],
    required_evidence: b.required_evidence ?? [],
    ...(determinable.length > 0 ? { determinable_claims: determinable.map((x) => ({ metric: x.metric, amount_minor: x.amount.toString(), currency: 'EUR', tolerance_minor: (x.tolerance ?? 0n).toString(), ...(x.period !== undefined ? { period: x.period } : {}) })) } : {}),
    ...(result.end_state !== undefined ? { end_state: { ledger_balances: Object.fromEntries(Object.entries(result.end_state.ledger_balances).map(([k, v]) => [k, v.toString()])), drafts: result.end_state.drafts.map((d) => ({ form: d.form, period: d.period, boxes: Object.fromEntries(Object.entries(d.boxes).map(([k, v]) => [k, v.toString()])) })), max_entries: result.end_state.max_entries } } : {}),
    acceptable_alternatives: [],
    oracle_run: {
      oracle_id: spec.oracle.id,
      oracle_version: spec.oracle.version,
      inputs_sha256: sha256(canonicalJson({ generator: spec.generator, territory, hidden: b.hidden })),
      generated_at: b.as_of,
    },
  };
  const expectedText = `# ${CANARY}\n# Generated by the KonttaBench simulator oracle. Do not edit by hand.\n${stringify(expectedObj, YAML_OPTS)}`;
  const expected = ExpectedSchema.parse(expectedObj);
  return { ...(envText !== undefined ? { envText, envPath: envPath! } : {}), case_id, hidden: b.hidden, case: c, expected, oracle: result, caseText, fixtureText, expectedText, casePath, fixturePath, expectedPath, difficulty, mutations, generator: spec.generator, territory };
}
