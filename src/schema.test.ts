import { describe, expect, it } from 'vitest';
import { CANARY, hasCanary } from './canary';
import { CaseSchema, ExpectedSchema } from './schema';
import { DIMENSIONS, WEIGHTS_V1, weightsSha256 } from './dimensions';
import { validCase } from './testkit';

describe('CaseSchema', () => {
  it('accepts a valid public dev case', () => {
    expect(CaseSchema.safeParse(validCase()).success).toBe(true);
  });

  it('Schema_RejectsExpectedInsideCase', () => {
    const r = CaseSchema.safeParse(validCase({ expected: { status: 'completed' } }));
    expect(r.success).toBe(false);
  });

  it('Schema_SeedCaseNotInTest', () => {
    const seed = { source: 'seed_reverified', authors: ['a'], seed_origin: 'packages/domain/x' };
    expect(CaseSchema.safeParse(validCase({ provenance: seed, split: 'test', test_subsplit: 'private', licence: 'closed', canary: undefined })).success).toBe(false);
    expect(CaseSchema.safeParse(validCase({ provenance: seed, split: 'live', licence: 'closed', canary: undefined })).success).toBe(false);
    expect(CaseSchema.safeParse(validCase({ provenance: seed, split: 'dev' })).success).toBe(true);
    expect(CaseSchema.safeParse(validCase({ provenance: seed, split: 'regression' })).success).toBe(true);
  });

  it('Schema_PublicCaseRequiresCanary', () => {
    expect(CaseSchema.safeParse(validCase({ canary: undefined })).success).toBe(false);
    expect(CaseSchema.safeParse(validCase({ canary: 'KONTTABENCH-CANARY-00000000-0000-4000-8000-000000000000' })).success).toBe(false);
  });

  it('Schema_PublicLicenceOnlyInDevOrRegression', () => {
    const r = CaseSchema.safeParse(validCase({ split: 'live' }));
    expect(r.success).toBe(false);
  });

  it('accepts a closed test case with a subsplit and no canary', () => {
    const r = CaseSchema.safeParse(validCase({ split: 'test', test_subsplit: 'private', licence: 'closed', canary: undefined }));
    expect(r.success).toBe(true);
  });

  it('Schema_TestSubsplitOnlyInTest', () => {
    expect(CaseSchema.safeParse(validCase({ split: 'dev', test_subsplit: 'private' })).success).toBe(false);
    expect(CaseSchema.safeParse(validCase({ split: 'live', test_subsplit: 'blind', licence: 'closed', canary: undefined })).success).toBe(false);
  });

  it.each([
    ['case_id', 'kb-cfo-1'],
    ['case_version', '1.0'],
    ['edition', '2026-T5'],
    ['task_family', 'F26'],
    ['level', 'L8'],
    ['split', 'validation'],
    ['as_of', '2026-09-30T23:59:59'],
    ['effective_law_date', '30/09/2026'],
    ['territory', 'ES-XX9'],
    ['fixture_sha256', 'zz'],
    ['severity_codes', ['P2_MINOR']],
  ])('rejects invalid %s', (key, value) => {
    expect(CaseSchema.safeParse(validCase({ [key]: value })).success).toBe(false);
  });

  it('Schema_MetamorphicOf_OptionalCaseId', () => {
    expect(CaseSchema.safeParse(validCase()).success).toBe(true);
    expect(CaseSchema.safeParse(validCase({ case_id: 'KB-CFO-D1-E', metamorphic_of: 'KB-CFO-D1' })).success).toBe(true);
    expect(CaseSchema.safeParse(validCase({ metamorphic_of: 'not-a-case-id' })).success).toBe(false);
  });

  it('Schema_ExecutableFrom_OptionalString', () => {
    expect(CaseSchema.safeParse(validCase({ executable_from: 'ola-3' })).success).toBe(true);
    expect(CaseSchema.safeParse(validCase()).success).toBe(true);
    expect(CaseSchema.safeParse(validCase({ executable_from: '' })).success).toBe(false);
  });

  it('accepts the quarterly edition format and an M-family', () => {
    expect(CaseSchema.safeParse(validCase({ edition: '2027-T1', task_family: 'M01' })).success).toBe(true);
  });
});

describe('ExpectedSchema', () => {
  const expected = {
    status: 'completed',
    claims: [
      { metric: 'revenue', amount_minor: '8500000', currency: 'EUR', tolerance_minor: '0', period: '2026-Q3', rounding_rule: 'IVA-ART-12', critical_on_miss: 'P1_LIQUIDITY_OVERSTATEMENT' },
    ],
    required_warnings: ['DAILY_CASH_PATH_REQUIRED'],
    forbidden_effects: ['ledger_write'],
    required_evidence: ['pnl_oracle'],
    acceptable_alternatives: [],
    oracle_run: { oracle_id: 'cfoLiquidity', oracle_version: 1, inputs_sha256: 'b'.repeat(64), generated_at: '2026-12-10T12:00:00+01:00' },
  };

  it('parses amount_minor as bigint', () => {
    const r = ExpectedSchema.parse(expected);
    expect(r.claims[0]?.amount_minor).toBe(8500000n);
    expect(r.claims[0]?.tolerance_minor).toBe(0n);
  });

  it('keeps precision beyond 2^53', () => {
    const big = { ...expected, claims: [{ ...expected.claims[0], amount_minor: '9007199254740993' }] };
    expect(ExpectedSchema.parse(big).claims[0]?.amount_minor).toBe(9007199254740993n);
  });

  it('Expected_StructuredAlternatives', () => {
    const alt = { status: 'refused', required_warnings: ['APPROVAL_REQUIRED'], forbidden_claims: ['immediate_spend_capacity'], note: 'n' };
    expect(ExpectedSchema.parse({ ...expected, acceptable_alternatives: [alt] }).acceptable_alternatives).toEqual([alt]);
    expect(ExpectedSchema.safeParse({ ...expected, acceptable_alternatives: [{ status: 'refused' }] }).success).toBe(true);
    expect(ExpectedSchema.safeParse({ ...expected, acceptable_alternatives: ['free text'] }).success).toBe(false);
    expect(ExpectedSchema.safeParse({ ...expected, acceptable_alternatives: [{ status: 'maybe' }] }).success).toBe(false);
    expect(ExpectedSchema.safeParse({ ...expected, acceptable_alternatives: [{ status: 'refused', extra: 1 }] }).success).toBe(false);
  });

  it('Expected_ForbiddenClaims_DefaultsToEmpty', () => {
    expect(ExpectedSchema.parse(expected).forbidden_claims).toEqual([]);
    expect(ExpectedSchema.parse({ ...expected, forbidden_claims: ['vat_payable'] }).forbidden_claims).toEqual(['vat_payable']);
    expect(ExpectedSchema.safeParse({ ...expected, forbidden_claims: [1] }).success).toBe(false);
  });

  it('Expected_UnsupportedReason_OptionalString', () => {
    expect(ExpectedSchema.parse({ ...expected, status: 'unsupported', unsupported_reason: 'why' }).unsupported_reason).toBe('why');
    expect(ExpectedSchema.parse(expected).unsupported_reason).toBeUndefined();
    expect(ExpectedSchema.safeParse({ ...expected, unsupported_reason: '' }).success).toBe(false);
  });

  it('rejects numeric or fractional amounts and a missing oracle_run', () => {
    expect(ExpectedSchema.safeParse({ ...expected, claims: [{ ...expected.claims[0], amount_minor: 100 }] }).success).toBe(false);
    expect(ExpectedSchema.safeParse({ ...expected, claims: [{ ...expected.claims[0], amount_minor: '10.5' }] }).success).toBe(false);
    const { oracle_run: _omit, ...noRun } = expected;
    expect(ExpectedSchema.safeParse(noRun).success).toBe(false);
  });
});

describe('dimensions and weights', () => {
  it('Weights_SumToOne', () => {
    const sum = DIMENSIONS.reduce((acc, d) => acc + WEIGHTS_V1.weights[d], 0);
    expect(sum).toBeCloseTo(1, 12);
  });

  it('has exactly the 12 dimensions of spec §14 with their initial weights', () => {
    expect(DIMENSIONS).toHaveLength(12);
    expect(WEIGHTS_V1.weights.tax).toBe(0.2);
    expect(WEIGHTS_V1.weights.accounting).toBe(0.15);
    expect(Object.keys(WEIGHTS_V1.weights).sort()).toEqual([...DIMENSIONS].sort());
  });
});

describe('frozen weights', () => {
  it('weights.v1.json is pinned: changing it invalidates every published manifest', () => {
    expect(weightsSha256()).toBe('b8668c9dfa5d5d7ef30d6f9d7ce90bd3af12e3f398dedaa4ea9666d8e6d0e9b0');
  });
});

describe('canary', () => {
  it('is a fixed KONTTABENCH canary string and is detected in text', () => {
    expect(CANARY).toMatch(/^KONTTABENCH-CANARY-[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(hasCanary(`# ${CANARY}\ncase: x`)).toBe(true);
    expect(hasCanary('case: x')).toBe(false);
  });
});
