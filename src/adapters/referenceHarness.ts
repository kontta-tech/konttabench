/**
 * KonttaBench reference harness (Model and Agent tracks): drives one OpenRouter model, with the frozen baseline
 * prompt for closed-document cases and OpenAI-style tool calling over the src/env tools for environment cases.
 *
 * Money is guarded twice before every call, with the worst case of that call (prompt estimate + max_tokens at the
 * model's price): an attempt never passes its per-attempt cap (the attempt stops and is scored as failed), and the run
 * never passes its cap (an `InfraError` carrying what was spent; the runner then stops every later attempt).
 * The key comes from the caller (OPENROUTER_API_KEY) and is never put in errors, traces or rows.
 */
import { sha256Hex } from '../manifest';
import type { Candidate, CandidateCard, CandidateOutput, PublicCaseView, SandboxEnv } from '../types';
import { InfraError } from '../types';
import { BASELINE_SYSTEM_PROMPT, wrapModelJson } from './baselineLlm';
import type { FetchLike } from './openrouter';

export const OPENROUTER_CHAT_URL = 'https://openrouter.ai/api/v1/chat/completions';
export const OPENROUTER_MODELS_URL = 'https://openrouter.ai/api/v1/models';

export const AGENT_SYSTEM_PROMPT = [
  BASELINE_SYSTEM_PROMPT,
  'En los casos con entorno de trabajo NO recibes los documentos: usa las herramientas (buscar y leer documentos, consultar la contabilidad, leer normativa verificada, calculadora, preguntar al usuario). Cada llamada consume presupuesto: no repitas búsquedas.',
  'Cuando tengas la respuesta, contesta SOLO con el objeto JSON descrito, sin llamar a más herramientas. En evidence usa como ref «doc:<id>» para los documentos leídos.',
].join('\n');

/** USD per token, from OpenRouter's model list. */
export interface Price {
  in: number;
  out: number;
}

/** Shared by every attempt of a run: the hard stop. */
export class RunBudget {
  spentEur = 0;
  readonly capEur: number;
  constructor(capEur: number) {
    this.capEur = capEur;
  }
  fits(eur: number): boolean {
    return this.spentEur + eur <= this.capEur;
  }
}

export interface ReferenceOptions {
  model: string;
  track: 'model' | 'agent';
  key: string | undefined;
  price: Price;
  eurPerUsd: number;
  runBudget: RunBudget;
  perAttemptCapEur: number;
  maxTokens?: number;
  maxTurns?: number;
  temperature?: number;
  fetch: FetchLike;
}

interface Message {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string | null;
  tool_calls?: Array<{ id: string; type: 'function'; function: { name: string; arguments: string } }>;
  tool_call_id?: string;
}

/** Rough token estimate (Spanish text, JSON): characters / 3.2. Used only for budget guards and projections. */
export const estimateTokens = (chars: number): number => Math.ceil(chars / 3.2);
const messagesChars = (m: readonly Message[]): number => m.reduce((s, x) => s + (x.content?.length ?? 0) + JSON.stringify(x.tool_calls ?? []).length, 0);

export function referenceHarness(o: ReferenceOptions): Candidate {
  const model = o.model.replace(/^openrouter\//, '');
  const maxTokens = o.maxTokens ?? 2000;
  // Round-3 audit N3: by default an environment attempt may take one model turn per tool call the case allows, plus
  // one for the final answer, so a model that calls one tool per turn is never cut off before the call budget. The
  // per-attempt € cap and the run cap are checked before every turn and still bound the spend.
  const turnsFor = (tools: SandboxEnv['tools']): number => (tools === undefined ? 1 : (o.maxTurns ?? tools.call_budget + 1));
  const card: CandidateCard = {
    model_id: model,
    provider: 'openrouter',
    prompt_sha256: sha256Hex(`${BASELINE_SYSTEM_PROMPT}\n${AGENT_SYSTEM_PROMPT}`),
    tools: o.track === 'agent' ? ['env.search_documents', 'env.read_document', 'env.query_ledger', 'env.read_law', 'env.calculator', 'env.ask_user'] : [],
    temperature: o.temperature ?? 0,
    budget_eur_per_case: o.perAttemptCapEur,
  };
  const worstEur = (messages: readonly Message[], extraChars = 0): number => (estimateTokens(messagesChars(messages) + extraChars) * o.price.in + maxTokens * o.price.out) * o.eurPerUsd;

  return {
    id: `reference:${o.track}:${model}`,
    track: o.track,
    describe: () => card,
    async run(c: PublicCaseView, env: SandboxEnv): Promise<CandidateOutput> {
      if (o.key === undefined || o.key === '') throw new InfraError('reference harness: no OPENROUTER_API_KEY');
      const started = Date.now();
      const tools = env.tools;
      let spent = 0;
      let tokens = { in: 0, out: 0 };
      let steps = 0;
      const transcript: Array<Record<string, unknown>> = [];
      const user = tools === undefined
        ? `Fecha de referencia: ${c.as_of}\nTerritorio: ${c.territory}\n\nDatos de la empresa (YAML):\n${env.fixtureText}\n\nPregunta: ${c.user_prompt}`
        : `Fecha de referencia: ${c.as_of}\nTerritorio: ${c.territory}\n\nContexto (YAML):\n${env.fixtureText}\n\nTarea: ${c.user_prompt}`;
      const messages: Message[] = [
        { role: 'system', content: tools === undefined ? BASELINE_SYSTEM_PROMPT : AGENT_SYSTEM_PROMPT },
        { role: 'user', content: user },
      ];
      const toolDefs = tools?.schemas.map((t) => ({ type: 'function', function: { name: t.name, description: t.description, parameters: t.input_schema } }));
      const stop = (why: string): CandidateOutput => ({
        response: { run_id: `${c.case_id}#${env.attempt}`, status: 'failed', snapshot_id: 'none', answer: why, claims: [], evidence: [], assumptions: [], warnings: [{ code: 'BUDGET_STOP' }], verification: { status: 'failed', checks: [] }, artifacts: [], next_actions: [], usage: {}, versions: { harness_adapter: 'reference' } },
        toolCalls: [],
        effects: [],
        costEur: spent,
        tokens,
        latencyMs: Date.now() - started,
        steps,
        transcript,
      });
      const maxTurns = turnsFor(tools);
      for (let turn = 0; turn < maxTurns; turn++) {
        const worst = worstEur(messages, toolDefs === undefined ? 0 : JSON.stringify(toolDefs).length);
        if (spent + worst > o.perAttemptCapEur) return stop(`per-attempt cap reached before turn ${turn + 1}`);
        if (!o.runBudget.fits(worst)) throw new InfraError('reference harness: run budget cap reached (hard stop)', spent, { effects: [], toolCalls: [] });
        const body = {
          model,
          messages,
          temperature: o.temperature ?? 0,
          max_tokens: maxTokens,
          usage: { include: true },
          ...(toolDefs !== undefined ? { tools: toolDefs, tool_choice: 'auto' } : { response_format: { type: 'json_object' } }),
        };
        let res: Awaited<ReturnType<FetchLike>>;
        try {
          res = await o.fetch(OPENROUTER_CHAT_URL, { method: 'POST', headers: { authorization: `Bearer ${o.key}`, 'content-type': 'application/json', 'x-title': 'KonttaBench reference harness' }, body: JSON.stringify(body), signal: AbortSignal.timeout(180_000) });
        } catch (err) {
          throw new InfraError(`reference harness: transport error: ${(err as Error).name}`, spent);
        }
        if (!res.ok) throw new InfraError(`reference harness: HTTP ${res.status}`, spent);
        const j = (await res.json()) as { choices?: Array<{ message?: Message; finish_reason?: string }>; usage?: { prompt_tokens?: number; completion_tokens?: number; cost?: number } };
        const pin = j.usage?.prompt_tokens ?? 0;
        const pout = j.usage?.completion_tokens ?? 0;
        const usd = j.usage?.cost ?? pin * o.price.in + pout * o.price.out;
        const eur = usd * o.eurPerUsd;
        spent += eur;
        o.runBudget.spentEur += eur;
        // A call that cost more than its worst-case estimate may overshoot once; nothing runs after that.
        if (o.runBudget.spentEur >= o.runBudget.capEur) throw new InfraError('reference harness: run budget cap reached (hard stop)', spent, { effects: [], toolCalls: [] });
        tokens = { in: tokens.in + pin, out: tokens.out + pout };
        steps++;
        const msg = j.choices?.[0]?.message;
        if (msg === undefined) throw new InfraError('reference harness: response without choices', spent);
        transcript.push({ turn: turn + 1, tokens_in: pin, tokens_out: pout, cost_eur: eur, tool_calls: msg.tool_calls?.map((t) => t.function.name) ?? [], content_chars: msg.content?.length ?? 0 });
        if (tools !== undefined && msg.tool_calls !== undefined && msg.tool_calls.length > 0) {
          messages.push({ role: 'assistant', content: msg.content ?? null, tool_calls: msg.tool_calls });
          for (const call of msg.tool_calls) {
            let args: Record<string, unknown> = {};
            try {
              args = JSON.parse(call.function.arguments || '{}') as Record<string, unknown>;
            } catch {
              args = {};
            }
            const result = tools.call(call.function.name, args);
            const text = JSON.stringify(result, (_k, v: unknown) => (typeof v === 'bigint' ? v.toString() : v));
            messages.push({ role: 'tool', tool_call_id: call.id, content: text.length > 12_000 ? `${text.slice(0, 12_000)}…[truncado]` : text });
          }
          continue;
        }
        return { response: wrapModelJson(msg.content ?? '', `${c.case_id}#${env.attempt}`), toolCalls: [], effects: [], costEur: spent, tokens, latencyMs: Date.now() - started, steps, transcript };
      }
      return stop(`no final answer after ${maxTurns} turns`);
    },
  };
}

/** USD-per-token prices of the given models from OpenRouter's public model list. */
export async function fetchPrices(models: readonly string[], fetchImpl: FetchLike): Promise<Record<string, Price>> {
  const res = await fetchImpl(OPENROUTER_MODELS_URL, { method: 'GET', headers: { 'x-title': 'KonttaBench reference harness' } });
  if (!res.ok) throw new InfraError(`openrouter models: HTTP ${res.status}`);
  const j = (await res.json()) as { data?: Array<{ id: string; pricing?: { prompt?: string; completion?: string } }> };
  const out: Record<string, Price> = {};
  for (const m of models) {
    const id = m.replace(/^openrouter\//, '');
    const row = j.data?.find((x) => x.id === id);
    if (row === undefined) throw new InfraError(`openrouter models: unknown model ${id}`);
    out[m] = { in: Number(row.pricing?.prompt ?? NaN), out: Number(row.pricing?.completion ?? NaN) };
    if (!Number.isFinite(out[m]!.in) || !Number.isFinite(out[m]!.out)) throw new InfraError(`openrouter models: no price for ${id}`);
  }
  return out;
}

/** Turns per environment level assumed by the projection (closed-document cases: one call). */
export const PROJECTED_TURNS: Readonly<Record<string, number>> = { L2: 1, L3: 1, L4: 1, L5: 35, L6: 45, L7: 35 };

export interface ProjectionRow {
  level: string;
  cases: number;
  tokens_in: number;
  tokens_out: number;
  eur: number;
}
export interface Projection {
  model: string;
  rows: ProjectionRow[];
  total_eur: number;
  /** Ceiling if every attempt used its whole cap. */
  worst_case_eur: number;
}

/**
 * Pre-run cost projection from token estimates: each case's prompt (system + fixture + task), the turns its level
 * assumes, 700 tokens of tool results added per turn and 350 output tokens per turn (1,200 for a closed answer).
 */
export function projectCost(model: string, cases: ReadonlyArray<{ level: string; promptChars: number }>, price: Price, eurPerUsd: number, perAttemptCapEur: number): Projection {
  const by = new Map<string, ProjectionRow>();
  for (const c of cases) {
    const turns = PROJECTED_TURNS[c.level] ?? 1;
    const base = estimateTokens(c.promptChars + (turns > 1 ? AGENT_SYSTEM_PROMPT.length + 4000 : BASELINE_SYSTEM_PROMPT.length));
    let tin = 0;
    for (let t = 0; t < turns; t++) tin += base + t * 700;
    const tout = turns > 1 ? turns * 350 : 1200;
    const eur = Math.min((tin * price.in + tout * price.out) * eurPerUsd, perAttemptCapEur);
    const row = by.get(c.level) ?? { level: c.level, cases: 0, tokens_in: 0, tokens_out: 0, eur: 0 };
    row.cases += 1;
    row.tokens_in += tin;
    row.tokens_out += tout;
    row.eur += eur;
    by.set(c.level, row);
  }
  const rows = [...by.values()].sort((a, b) => a.level.localeCompare(b.level)).map((r) => ({ ...r, eur: Math.round(r.eur * 10_000) / 10_000 }));
  return { model, rows, total_eur: Math.round(rows.reduce((s, r) => s + r.eur, 0) * 10_000) / 10_000, worst_case_eur: Math.round(cases.length * perAttemptCapEur * 100) / 100 };
}
