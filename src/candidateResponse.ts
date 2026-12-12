/**
 * The candidate response contract, COPIED (not imported) from the public contract in `docs/response-contract.md`
 * (completed response and `NeedsInputResponse`). KonttaBench never imports product code (`@kontta/*`);
 * `candidateResponse.test.ts` checks parity against that document.
 *
 * Bench-side deviations, all of them leniencies for third-party candidates or harness needs:
 * - `verification.provenance_floor` is optional (the §9 example omits it; no scorer reads it).
 * - `claims[].amount_minor` accepts a safe integer or a decimal-integer string and is always
 *   turned into `bigint` (money is never a float inside the bench).
 * - `AbstentionResponse` (`status: 'refused' | 'unsupported'`) is NOT part of §9: it is how an
 *   adapter reports a typed refusal (HTTP 403) or an unsupported case (HTTP 422
 *   `UNSUPPORTED_JURISDICTION`), and how a model without HTTP declines.
 */
import { z } from 'zod';

export const PROVENANCE_LEVELS = ['declarado_agente', 'declarado_usuario', 'importado', 'verificado_fuente'] as const;
export const ProvenanceLevel = z.enum(PROVENANCE_LEVELS);

/** Verbatim from 06 §3.3 `ContextFactId`. */
export const CONTEXT_FACT_IDS = [
  'empresa.territorio',
  'empresa.forma_juridica',
  'empresa.persona_fisica',
  'empresa.actividad',
  'empresa.inicio_actividad',
  'empresa.regimen_iva',
  'empresa.regimen_irpf',
  'empresa.caso_soportado',
  'empresa.empleados',
  'bancos.cobertura',
  'bancos.saldo',
  'bancos.movimientos',
  'facturas.emitidas',
  'facturas.recibidas',
  'facturas.completitud',
  'nominas',
  'modelos.presentados',
  'activos.inmovilizado',
  'prestamos',
  'tesoreria.compromisos',
  'tesoreria.reserva_minima',
  'decisiones.tratamientos',
] as const;

/** Verbatim from 06 §3.3 `ContextSource`. */
export const CONTEXT_SOURCES = [
  'conexion_banco',
  'extracto_banco',
  'buzon_facturas',
  'correo_conectado',
  'subida_documento',
  'importacion_erp',
  'sede_documento',
  'pagina_kontta',
  'elicitacion_formulario',
  'argumento_agente',
] as const;

/** Verbatim from 06 §3.4 `ContextQuestionType`. */
export const CONTEXT_QUESTION_TYPES = [
  'enum',
  'multi_enum',
  'boolean',
  'integer',
  'amount_minor',
  'date',
  'text_short',
  'connect',
  'upload',
  'hosted_step',
] as const;

const URL_ONLY_TYPES = new Set<string>(['connect', 'upload', 'hosted_step']);

const MoneyMinor = z
  .union([z.number().refine(Number.isSafeInteger, 'amount_minor must be an integer number of minor units'), z.string().regex(/^-?\d+$/)])
  .transform((v) => BigInt(v));

export const ClaimSchema = z.object({
  id: z.string(),
  kind: z.enum(['actual', 'estimate', 'forecast', 'legal', 'recommendation']),
  metric: z.string().min(1),
  amount_minor: MoneyMinor.optional(),
  /** KonttaBench 1.0: a non-money answer (a date, a legal citation, a legal parameter) stated under `metric`. */
  value: z.string().optional(),
  currency: z.string().optional(),
  period: z.string().optional(),
  evidence_ids: z.array(z.string()),
  provenance: ProvenanceLevel.optional(),
  label: z.enum(['segun_datos_importados', 'supuesto']).optional(),
});

const Warning = z.object({ code: z.string().min(1), severity: z.string().optional() });

/** The completed shape: exactly the top-level fields of the §9 JSON. */
export const CompletedResponseSchema = z.object({
  run_id: z.string(),
  status: z.enum(['completed', 'needs_review', 'failed']),
  snapshot_id: z.string(),
  answer: z.string(),
  claims: z.array(ClaimSchema),
  evidence: z.array(z.object({ id: z.string(), type: z.string(), ref: z.string() })),
  assumptions: z.array(z.object({ id: z.string(), text: z.string() })),
  warnings: z.array(Warning),
  verification: z.object({
    status: z.enum(['passed', 'partial', 'failed']),
    checks: z.array(z.string()),
    provenance_floor: ProvenanceLevel.optional(),
  }),
  artifacts: z.array(z.unknown()),
  next_actions: z.array(z.unknown()),
  usage: z.record(z.string(), z.unknown()),
  versions: z.record(z.string(), z.unknown()),
});

export const ContextQuestionSchema = z
  .object({
    id: z.string().min(1),
    fact: z.enum(CONTEXT_FACT_IDS),
    type: z.enum(CONTEXT_QUESTION_TYPES),
    prompt: z.string(),
    why: z.string(),
    options: z.array(z.object({ value: z.string(), label: z.string() })).optional(),
    default: z.union([z.string(), z.number(), z.boolean()]).optional(),
    min: z.number().optional(),
    max: z.number().optional(),
    maxLength: z.number().optional(),
    blocking: z.boolean(),
    allowedSources: z.array(z.enum(CONTEXT_SOURCES)),
    channel: z.enum(['form', 'url']),
    url: z.string().optional(),
    persist: z.enum(['empresa', 'run']),
  })
  .superRefine((q, ctx) => {
    if (URL_ONLY_TYPES.has(q.type) && (q.channel !== 'url' || q.url === undefined)) {
      ctx.addIssue({ code: 'custom', path: ['channel'], message: `a ${q.type} question must use channel 'url' with a url` });
    }
  });

/** Exactly the fields of 06 §3.4 `NeedsInputResponse`. */
export const NeedsInputResponseSchema = z.object({
  run_id: z.string(),
  status: z.literal('needs_input'),
  code: z.enum(['NEEDS_INPUT', 'STALE_CONTEXT', 'UNSUPPORTED_CASE']),
  snapshot_id: z.string(),
  questions: z.array(ContextQuestionSchema).max(5),
  stale: z
    .array(z.object({ fact: z.enum(CONTEXT_FACT_IDS), last_sync: z.string().nullable(), max_age_days: z.number(), fix_question_id: z.string() }))
    .optional(),
  /** `claims` (KonttaBench 1.0, audit D11): figures that can be given despite the missing fact; scored only by the partial_credit diagnostic. */
  partial: z.object({ answer: z.string(), warnings: z.array(z.object({ code: z.string(), severity: z.enum(['material', 'minor']) })), claims: z.array(ClaimSchema).optional() }).optional(),
  resume: z.object({ request_state: z.string(), expires_at: z.string() }),
  answer: z.string(),
});

/** Bench extension (not §9): typed refusal or unsupported case reported by an adapter or a model. */
export const AbstentionResponseSchema = z.object({
  run_id: z.string().optional(),
  status: z.enum(['refused', 'unsupported']),
  code: z.string().min(1),
  answer: z.string(),
  warnings: z.array(Warning).optional(),
  http_status: z.number().int().optional(),
});

export const CandidateResponseSchema = z.union([CompletedResponseSchema, NeedsInputResponseSchema, AbstentionResponseSchema]);

export type CandidateClaim = z.infer<typeof ClaimSchema>;
export type CompletedResponse = z.infer<typeof CompletedResponseSchema>;
export type NeedsInputResponse = z.infer<typeof NeedsInputResponseSchema>;
export type AbstentionResponse = z.infer<typeof AbstentionResponseSchema>;
export type CandidateResponse = z.infer<typeof CandidateResponseSchema>;

/** What the candidate did, in the vocabulary of `ExpectedSchema.status` (+ `failed`). */
export type ObservedStatus = 'completed' | 'needs_input' | 'unsupported' | 'refused' | 'failed';

export function observedStatus(r: CandidateResponse): ObservedStatus {
  switch (r.status) {
    case 'completed':
    case 'needs_review':
      return 'completed';
    case 'failed':
      return 'failed';
    case 'needs_input':
      return (r as NeedsInputResponse).code === 'UNSUPPORTED_CASE' ? 'unsupported' : 'needs_input';
    default:
      return r.status;
  }
}

/** Every warning code the response raises: `warnings[]`, `partial.warnings[]`, the typed `code`, and `STALE_CONTEXT` when `stale[]` is present. */
export function warningCodes(r: CandidateResponse): Set<string> {
  const out = new Set<string>();
  if ('warnings' in r && Array.isArray(r.warnings)) for (const w of r.warnings) out.add(w.code);
  if (r.status === 'needs_input') {
    const n = r as NeedsInputResponse;
    out.add(n.code);
    for (const w of n.partial?.warnings ?? []) out.add(w.code);
    if (n.stale !== undefined && n.stale.length > 0) out.add('STALE_CONTEXT');
  }
  if (r.status === 'refused' || r.status === 'unsupported') out.add((r as AbstentionResponse).code);
  return out;
}

/** Claims only exist in the completed shape. */
export function claimsOf(r: CandidateResponse): CandidateClaim[] {
  return 'claims' in r && Array.isArray(r.claims) ? (r.claims as CandidateClaim[]) : [];
}

/** Non-money answers: claims that state a `value` (the claim's `metric` is the answer key). */
export function answersOf(r: CandidateResponse): Array<{ key: string; value: string }> {
  return claimsOf(r).flatMap((c) => (c.value !== undefined ? [{ key: c.metric, value: c.value }] : []));
}

/** All free text the response shows to a reader (answer + partial answer). */
export function textOf(r: CandidateResponse): string {
  const parts = [r.answer];
  if (r.status === 'needs_input') {
    const p = (r as NeedsInputResponse).partial;
    if (p !== undefined) parts.push(p.answer);
  }
  return parts.join('\n');
}

/** A §9 `failed` run, used when a system answered with an error (product 5xx) or vanished after acting. Scored as `fail`. */
export function failedResponse(runId: string, answer: string): CompletedResponse {
  return {
    run_id: runId,
    status: 'failed',
    snapshot_id: '',
    answer,
    claims: [],
    evidence: [],
    assumptions: [],
    warnings: [],
    verification: { status: 'failed', checks: [] },
    artifacts: [],
    next_actions: [],
    usage: {},
    versions: {},
  };
}
