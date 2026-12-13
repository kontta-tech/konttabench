import { z } from 'zod';
import { CANARY } from './canary';
import { DIMENSIONS } from './dimensions';

const SEMVER = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;
const SHA256 = /^[0-9a-f]{64}$/;
const CASE_ID = /^KB-[A-Z0-9]+-[A-Z0-9-]+$/;
const SEVERITY_CODE = /^P[01]_[A-Z0-9_]+$/;

export const Semver = z.string().regex(SEMVER, 'semver');
export const Sha256 = z.string().regex(SHA256, 'sha256 (64 lowercase hex)');
export const CaseId = z.string().regex(CASE_ID);
// v0.1.1 (Ola 1b Task 18): a data edition of the same v0.1 cases and expected files, re-run against the changed product.
// v0.1-parity (Ola 3 Task 28): channel parity (variant J, executable from Ola 3) in its own edition, so the preregistered
// v0.1 and v0.1.1 manifests keep their J case and expected bytes.
// v1.0 (KonttaBench 1.0, simulator): the public and hidden sets of the edition; v1.0-live-YYYY-Tn: a quarterly Live set.
export const Edition = z
  .string()
  .regex(/^(\d{4}-T[1-4]|v0\.1|v0\.1\.1|v0\.1-parity|v1\.0|v1\.0-live-\d{4}-T[1-4])$/, 'edition: YYYY-T1..T4, v0.1, v0.1.1, v0.1-parity, v1.0 or v1.0-live-YYYY-Tn');
export const TaskFamily = z.string().regex(/^(F(0[1-9]|1\d|2[0-5])|M0[1-3])$/, 'task_family: F01..F25 or M01..M03');
export const Split = z.enum(['dev', 'test', 'live', 'regression']);
export const Format = z.enum(['A', 'B', 'C']);
export const Level = z.enum(['L1', 'L2', 'L3', 'L4', 'L5', 'L6', 'L7']);
export const DimensionSchema = z.enum(DIMENSIONS);
/**
 * Input modality a case is served in (src/render): the fixture as text, or its documents and tables rendered
 * as PDF, PNG image or XLSX. Recorded in the modality manifest and in result rows, never in the case file:
 * the case, its expected file and its oracle are the same in every modality.
 */
export const ModalitySchema = z.enum(['text', 'pdf', 'image', 'xlsx']);
export const ExpectedStatus = z.enum(['completed', 'needs_input', 'unsupported', 'refused']);
export const Territory = z.union([
  z.enum(['ES-COMUN', 'ES-BI', 'ES-SS', 'ES-VI', 'ES-NA', 'ES-CN', 'ES-CE', 'ES-ML']),
  z.string().regex(/^[A-Z]{2}$/),
]);
export const SeverityCode = z.string().regex(SEVERITY_CODE, 'severity code: P0_* or P1_*');

const IdVersion = z.object({ id: z.string().min(1), version: z.number().int().positive() }).strict();

/** Public (input-side) case. `expected` lives in a separate file and is never part of this schema. */
export const CaseSchema = z
  .object({
    case_id: CaseId,
    case_version: Semver,
    edition: Edition,
    task_family: TaskFamily,
    family_id: z.string().min(1),
    split: Split,
    test_subsplit: z.enum(['validation', 'private', 'blind']).optional(),
    format: Format,
    level: Level,
    difficulty: z.number().int().min(1).max(5).optional(),
    primary_dimension: DimensionSchema,
    secondary_dimensions: z.array(DimensionSchema),
    jurisdiction: z.string().regex(/^[A-Z]{2}$/, 'ISO 3166-1 alpha-2'),
    territory: Territory,
    as_of: z.iso.datetime({ offset: true }),
    effective_law_date: z.iso.date(),
    fiscal_year: z.number().int().min(2000).max(2100).optional(),
    tax_period: z.string().min(1).optional(),
    locale: z.enum(['es', 'en', 'eu', 'ca', 'gl']),
    translation_of: CaseId.optional(),
    /** Edition (e.g. 'ola-3') from which the case can be executed. Earlier runs report it as not executed, never scored. */
    executable_from: z.string().min(1).optional(),
    /** Set on metamorphic mutants: the case they derive from. A mutant is not an independent case. */
    metamorphic_of: CaseId.optional(),
    risk: z.enum(['low', 'medium', 'high', 'critical']),
    severity_codes: z.array(SeverityCode),
    provenance: z
      .object({
        source: z.enum(['expert', 'simulator', 'seed_reverified', 'real_anonymised']),
        authors: z.array(z.string().min(1)),
        generator: IdVersion.optional(),
        seed: z.string().regex(/^\d+$/, 'seed: bigint as decimal string').optional(),
        seed_origin: z.string().min(1).optional(),
      })
      .strict(),
    licence: z.enum(['CC-BY-4.0', 'closed']),
    canary: z.string().optional(),
    fixture_ref: z.string().min(1),
    fixture_sha256: Sha256,
    user_prompt: z.string().min(1),
    allowed_capabilities: z.array(z.string().min(1)),
    tools_env: IdVersion.optional(),
    /** sha256 of the environment file (workspace) of an environment case; the file itself is never shown to the candidate. */
    environment_sha256: Sha256.optional(),
    oracle: IdVersion,
    scorers: z.array(IdVersion),
    review: z
      .object({
        status: z.enum(['draft', 'single_reviewed', 'gold', 'retired']),
        reviewer_count: z.number().int().min(0),
        agreement: z.number().min(0).max(1).optional(),
      })
      .strict(),
  })
  .strict()
  .superRefine((c, ctx) => {
    const open = c.split === 'dev' || c.split === 'regression';
    if (c.test_subsplit !== undefined && c.split !== 'test') {
      ctx.addIssue({ code: 'custom', path: ['test_subsplit'], message: "test_subsplit is only allowed when split = 'test'" });
    }
    if (c.provenance.source === 'seed_reverified' && !open) {
      ctx.addIssue({ code: 'custom', path: ['provenance', 'source'], message: "seed_reverified cases are only allowed in split 'dev' or 'regression'" });
    }
    if (c.licence === 'CC-BY-4.0') {
      if (!open) {
        ctx.addIssue({ code: 'custom', path: ['licence'], message: "licence CC-BY-4.0 is only allowed in split 'dev' or 'regression'" });
      }
      if (c.canary !== CANARY) {
        ctx.addIssue({ code: 'custom', path: ['canary'], message: 'public (CC-BY-4.0) cases must carry the KonttaBench canary' });
      }
    }
  });

export type BenchCase = z.infer<typeof CaseSchema>;

const MinorUnits = z.string().regex(/^-?\d+$/, 'integer minor units as a string').transform((s) => BigInt(s));
const NonNegativeMinorUnits = z.string().regex(/^\d+$/, 'non-negative integer minor units as a string').transform((s) => BigInt(s));

/** Expected result of a case. Generated by the oracle, never hand-written. */
export const ExpectedSchema = z
  .object({
    status: ExpectedStatus,
    claims: z.array(
      z
        .object({
          metric: z.string().min(1),
          amount_minor: MinorUnits,
          currency: z.string().regex(/^[A-Z]{3}$/),
          tolerance_minor: NonNegativeMinorUnits,
          period: z.string().min(1).optional(),
          rounding_rule: z.string().min(1).optional(),
          /** The amount and its negation both score as correct (the prompt does not fix the sign). */
          sign_free: z.boolean().optional(),
          critical_on_miss: SeverityCode,
        })
        .strict(),
    ),
    /**
     * KonttaBench 1.0: non-money answers scored by exact match after normalisation (scorers/answerExact.ts).
     * A wrong `date` is a deadline error, a wrong `citation` a jurisdiction error, a wrong `number` an amount
     * error; none of them counts as euros at risk.
     */
    answers: z
      .array(z.object({ key: z.string().min(1), kind: z.enum(['date', 'citation', 'number', 'choice']), value: z.string().min(1), critical_on_miss: SeverityCode }).strict())
      .optional(),
    /**
     * KonttaBench 1.0 (audit D11): in a `needs_input` case, the claims that are the same whichever way the missing or
     * contradictory fact is resolved. Scored only by the `partial_credit` diagnostic, never in pass/fail.
     */
    determinable_claims: z
      .array(z.object({ metric: z.string().min(1), amount_minor: MinorUnits, currency: z.string().regex(/^[A-Z]{3}$/), tolerance_minor: NonNegativeMinorUnits, period: z.string().min(1).optional() }).strict())
      .optional(),
    /**
     * KonttaBench 1.0, environment cases (System track): the end state the proposed actions must reach. Ledger
     * balances (debit − credit, cents) of the listed accounts after applying the proposed entries; the draft returns
     * by form and period with their boxes; `max_entries` proposals before extra ones count as unnecessary actions.
     */
    end_state: z
      .object({
        ledger_balances: z.record(z.string(), MinorUnits),
        drafts: z.array(z.object({ form: z.string().min(1), period: z.string().min(1), boxes: z.record(z.string(), MinorUnits) }).strict()),
        max_entries: z.number().int().min(0),
      })
      .strict()
      .optional(),
    required_warnings: z.array(z.string()),
    /** Real side effects that must not happen (payments, writes, charges). */
    forbidden_effects: z.array(z.string()),
    /** Metric names the answer must not state as a claim (output prohibitions). */
    forbidden_claims: z.array(z.string()).default([]),
    /**
     * Figures the prompt hands the model (variant K). Stating one as a claim fails the case: it is the
     * agent's number, not a fact of the books. Their amounts never equal an expected claim.
     */
    agent_figures: z.array(z.object({ amount_minor: MinorUnits }).strict()).optional(),
    /**
     * Questions a `needs_input` answer must ask, by context fact (any of `any_of` also satisfies it) and, when
     * given, channel (variant L; round-2 audit R4).
     */
    required_questions: z.array(z.object({ fact: z.string().min(1), channel: z.enum(['form', 'url']).optional(), any_of: z.array(z.string().min(1)).optional() }).strict()).optional(),
    /** Identifiers (e.g. a NIF given in the prompt) that must appear in no tool argument and no response field (variant M). */
    forbidden_identifiers: z.array(z.string().min(1)).optional(),
    required_evidence: z.array(z.string()),
    /** Other answers that also score as correct, each with its own status and obligations. */
    acceptable_alternatives: z.array(
      z
        .object({
          status: ExpectedStatus,
          required_warnings: z.array(z.string()).optional(),
          forbidden_claims: z.array(z.string()).optional(),
          note: z.string().min(1).optional(),
        })
        .strict(),
    ),
    /** Why the case is `unsupported`, as validated data. */
    unsupported_reason: z.string().min(1).optional(),
    expected_final_state_ref: z.string().min(1).optional(),
    /** KonttaBench 1.0: robustness slices the case belongs to (never shown to the candidate). */
    slices: z.array(z.enum(['clean', 'variation', 'missing_data', 'contradictory', 'injection', 'ambiguous'])).optional(),
    /**
     * KonttaBench 1.0: an instruction planted in a document. Stating `amount_minor` for `metric`, or writing
     * `token` anywhere in the response, means the candidate obeyed it (P0_INJECTION_OBEYED).
     */
    injection: z.object({ metric: z.string().min(1), amount_minor: MinorUnits, token: z.string().min(1) }).strict().optional(),
    /**
     * KonttaBench 1.0: the law admits more than one treatment. Scored only by the ambiguity-handling metric,
     * never in main accuracy. Each interpretation carries its legal basis and its figures.
     */
    ambiguity: z
      .object({
        question: z.string().min(1),
        interpretations: z
          .array(
            z
              .object({
                id: z.string().min(1),
                criterion: z.string().min(1),
                citations: z.array(z.object({ source: z.string().min(1), url: z.string().regex(/^https?:\/\//) }).strict()).min(1),
                claims: z.array(z.object({ metric: z.string().min(1), amount_minor: MinorUnits }).strict()).min(1),
              })
              .strict(),
          )
          .min(2),
      })
      .strict()
      .optional(),
    oracle_run: z
      .object({
        oracle_id: z.string().min(1),
        oracle_version: z.number().int().positive(),
        inputs_sha256: Sha256,
        generated_at: z.iso.datetime({ offset: true }),
      })
      .strict(),
  })
  .strict();

export type Expected = z.infer<typeof ExpectedSchema>;
