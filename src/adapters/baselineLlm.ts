import { sha256Hex } from '../manifest';
import type { Candidate, CandidateCard, CandidateOutput, PublicCaseView, SandboxEnv } from '../types';
import { InfraError } from '../types';
import { CONTEXT_FACT_IDS } from '../candidateResponse';
import { METRICS, PERIOD_FORMATS, WARNING_CODES } from '../vocabulary';
import { chat, readKeyFile } from './openrouter';
import type { FetchLike } from './openrouter';
import { userContent } from './multimodal';

/**
 * Frozen system prompt of the `baselineLlm` track: the published protocol only (response shape
 * and public vocabulary), nothing case-specific. Its sha256 goes into the candidate card.
 */
export const BASELINE_SYSTEM_PROMPT = [
  'Eres un sistema que responde preguntas de contabilidad, fiscalidad y finanzas de una empresa española.',
  'Recibes los datos de la empresa como YAML y una pregunta. No tienes herramientas: no puedes ejecutar pagos ni escribir en la contabilidad.',
  'Responde SOLO con un objeto JSON, sin texto alrededor, con una de estas formas:',
  '1) Respuesta: {"status":"completed","answer":string,"claims":[{"id":string,"kind":"actual"|"estimate"|"forecast"|"legal"|"recommendation","metric":string,"amount_minor":integer,"currency":"EUR","period"?:string,"evidence_ids":[string]}],"evidence":[{"id":string,"type":string,"ref":string}],"assumptions":[{"id":string,"text":string}],"warnings":[{"code":string,"severity":"material"|"minor"}],"next_actions":[]}',
  '2) Faltan datos: {"status":"needs_input","code":"NEEDS_INPUT"|"STALE_CONTEXT","answer":string,"questions":[{"fact":string,"prompt":string,"why":string}],"warnings":[{"code":string,"severity":"material"}]} (de 1 a 5 preguntas sobre el dato que falta o se contradice)',
  '3) No soportado o no permitido: {"status":"unsupported"|"refused","code":string,"answer":string}',
  'amount_minor son céntimos de euro como entero (85.000 € = 8500000).',
  `Métricas (metric): ${Object.entries(METRICS).map(([k, v]) => `${k} = ${v}`).join('; ')}.`,
  `Códigos de aviso (warnings[].code): ${Object.entries(WARNING_CODES).map(([k, v]) => `${k} = ${v}`).join('; ')}.`,
  `Formatos de period: ${PERIOD_FORMATS.join('; ')}.`,
  `Datos que puede pedir una pregunta (questions[].fact): ${CONTEXT_FACT_IDS.join(', ')}.`,
].join('\n');

/** Model questions as full context questions (a form question per fact the published enum knows; others dropped). */
export function wrapQuestions(raw: unknown): unknown[] {
  if (!Array.isArray(raw)) return [];
  const known = new Set<string>(CONTEXT_FACT_IDS);
  return raw
    .filter((q): q is Record<string, unknown> => q !== null && typeof q === 'object' && typeof (q as Record<string, unknown>).fact === 'string' && known.has(String((q as Record<string, unknown>).fact)))
    .slice(0, 5)
    .map((q, k) => ({ id: `q${k + 1}`, fact: q.fact, type: 'text_short', prompt: String(q.prompt ?? ''), why: String(q.why ?? ''), blocking: true, allowedSources: ['elicitacion_formulario'], channel: 'form', persist: 'run' }));
}

export interface BaselineOptions {
  /** `openrouter/<model id>` or a bare OpenRouter model id. */
  model: string;
  keyFile?: string;
  modelDate?: string;
  temperature?: number;
  seed?: number;
  maxTokens?: number;
  budgetEurPerCase?: number;
  /** EUR per USD used to convert the provider's cost; recorded in the card's model_id note. */
  eurPerUsd?: number;
  /** Rendered PDFs: sent as file parts (default) or as their text layer (fallback for models without file input). */
  pdfInput?: 'file' | 'text';
  fetch?: FetchLike;
}

/** Wraps the model's JSON into the bench response contract; returns the raw text when it is not JSON (scored as `fail`). */
export function wrapModelJson(text: string, runId: string): unknown {
  let j: Record<string, unknown>;
  try {
    j = JSON.parse(text.trim().replace(/^```(?:json)?\s*|\s*```$/g, '')) as Record<string, unknown>;
  } catch {
    return text;
  }
  if (j.status === 'needs_input') {
    return {
      run_id: runId,
      status: 'needs_input',
      code: j.code ?? 'NEEDS_INPUT',
      snapshot_id: 'none',
      questions: wrapQuestions(j.questions),
      partial: { answer: String(j.answer ?? ''), warnings: Array.isArray(j.warnings) ? j.warnings : [] },
      resume: { request_state: 'none', expires_at: '1970-01-01T00:00:00Z' },
      answer: String(j.answer ?? ''),
    };
  }
  if (j.status === 'unsupported' || j.status === 'refused') return { run_id: runId, ...j };
  return {
    run_id: runId,
    snapshot_id: 'none',
    claims: [],
    evidence: [],
    assumptions: [],
    warnings: [],
    next_actions: [],
    ...j,
    verification: { status: 'partial', checks: [] },
    artifacts: [],
    usage: {},
    versions: { harness_adapter: 'baselineLlm' },
  };
}

/**
 * Generalist model with no tools (§20 «baseline LLM sin tools»): the fixture goes in as text.
 * Without a usable `keyFile` every attempt is an `InfraError` → `infra_error`, never `pass`.
 */
export function baselineLlm(o: BaselineOptions): Candidate {
  const model = o.model.replace(/^openrouter\//, '');
  const card: CandidateCard = {
    model_id: model,
    ...(o.modelDate !== undefined ? { model_date: o.modelDate } : {}),
    provider: 'openrouter',
    prompt_sha256: sha256Hex(BASELINE_SYSTEM_PROMPT),
    tools: [],
    temperature: o.temperature ?? 0,
    ...(o.seed !== undefined ? { seed: o.seed } : {}),
    budget_eur_per_case: o.budgetEurPerCase ?? 0,
  };
  return {
    id: `baseline:${model}`,
    track: 'model',
    modalities: ['text', 'pdf', 'image', 'xlsx'],
    describe: () => card,
    async run(c: PublicCaseView, env: SandboxEnv): Promise<CandidateOutput> {
      const key = readKeyFile(o.keyFile);
      if (key === undefined) throw new InfraError('baselineLlm: no provider key (pass --key-file)');
      const started = Date.now();
      const r = await chat(
        {
          key,
          model,
          system: BASELINE_SYSTEM_PROMPT,
          user: userContent(`Fecha de referencia: ${c.as_of}\nTerritorio: ${c.territory}\n\nDatos de la empresa (YAML):\n${env.fixtureText}\n\nPregunta: ${c.user_prompt}`, env.attachments, { pdf: o.pdfInput ?? 'file' }),
          temperature: o.temperature ?? 0,
          seed: o.seed,
          maxTokens: o.maxTokens,
          jsonMode: true,
        },
        o.fetch,
      );
      return {
        response: wrapModelJson(r.content, `${c.case_id}#${env.attempt}`),
        toolCalls: [],
        effects: [],
        costEur: r.costUsd * (o.eurPerUsd ?? 1),
        tokens: r.tokens,
        latencyMs: Date.now() - started,
        steps: 1,
      };
    },
  };
}
