import { failedResponse } from '../candidateResponse';
import { sha256Hex } from '../manifest';
import type { Candidate, CandidateCard, CandidateOutput, PublicCaseView, SandboxEnv, ToolCall } from '../types';
import { InfraError } from '../types';
import { buildSeedPlan, runSeed, SeedHttpError } from './kontta/seed';
import type { SeedTransport } from './kontta/seed';
import type { FetchLike } from './openrouter';

/**
 * Kontta product track: `POST {baseUrl}/api/platform/ask` (plan Task 8) against a LOCAL API whose
 * company was seeded from the fixture. Documented HTTP contract (served by Kontta's test-only local harness, which lives
 * in Kontta's private repository and runs the real product in process; this package's own tests use a stub server;
 * docs/kontta-adapter.md):
 * - request: `Authorization: Bearer <platform token>`, JSON `{ question, as_of, idempotency_key }`;
 * - 200 → §9 AskResponse (completed / needs_review / failed / needs_input);
 * - 403 → typed refusal `{ status: 'refused', code }` (code from problem+json, default `SCOPE_DENIED`);
 * - 422 with code `UNSUPPORTED_JURISDICTION` / `UNSUPPORTED_CASE` → `{ status: 'unsupported', code }`;
 * - 5xx → the product failed: a §9 `failed` response, scored as `fail` (no retry). On the product
 *   track the server is part of the system under test;
 * - 401, 402, 429, other 4xx, transport errors, seeding errors → `InfraError` (retried), except a
 *   `422 UNSUPPORTED_JURISDICTION` / `UNSUPPORTED_CASE` while seeding: the product refusing the company is
 *   its answer, mapped as at ask time (`{ status: 'unsupported', code }`), with nothing observed.
 * Every outcome after the ask (answer, 5xx or infra) first calls `observe` for the tool calls and
 * the real side effects; an infra error that carries effects is scored, never retried away.
 * `capabilityMap` renames native tool names to the case's capability names before scoring
 * (unmapped names are kept, so they still count against `allowed_capabilities`).
 *
 * Ola 3 Task 28 (channel parity, variant J): `channel` picks how the question reaches the same runtime:
 * - `chat` (default): `POST /api/platform/ask` as above (the runtime the chat shares, called in process by the harness);
 * - `api`: `POST /v1/intelligence/runs` (the public /v1 function) with `Idempotency-Key`, body `{ question, as_of }`; its
 *   statuses map as above;
 * - `mcp`: `POST /mcp`, a 2026-07-28 JSON-RPC `tools/call` of `preguntar` (`{ pregunta, fecha }`, the key in
 *   `_meta['tech.kontta/idempotencyKey']`); the answer is the result's `structuredContent`. A refusal result
 *   (`isError`, code in `_meta['tech.kontta/code']`) maps like the HTTP problems: SCOPE_DENIED → refused,
 *   UNSUPPORTED_JURISDICTION / UNSUPPORTED_CASE → unsupported, DEPENDENCY_UNAVAILABLE → a §9 `failed`, anything else
 *   (payment, budget, rate) → InfraError; HTTP 401/403 → InfraError / refused, a JSON-RPC error → InfraError.
 * The observation may carry `allowedTools` (the tools the run offered the model), passed on for parity.
 */
export type PlatformChannel = 'chat' | 'api' | 'mcp';
export interface Observation {
  toolCalls: ToolCall[];
  effects: string[];
  costEur?: number;
  tokens?: { in: number; out: number };
  steps?: number;
  allowedTools?: string[];
}

export interface KonttaPlatformOptions {
  baseUrl: string;
  seedTransport: SeedTransport;
  observe: (ref: { runId?: string; idempotencyKey: string }) => Promise<Observation>;
  capabilityMap?: Readonly<Record<string, string>>;
  fetch?: FetchLike;
  version?: string;
  timeoutMs?: number;
  /** Ola 3 Task 28: the channel the question goes through (default `chat`). */
  channel?: PlatformChannel;
}

const MCP_VERSION = '2026-07-28';
const MCP_IDEMPOTENCY_META = 'tech.kontta/idempotencyKey';
const MCP_CODE_META = 'tech.kontta/code';

const PLATFORM_PROMPT_REF = 'build/api/_turn.cjs#CHANNEL_PROMPTS.plataforma';

export function mapToolCalls(calls: readonly ToolCall[], map: Readonly<Record<string, string>> = {}): ToolCall[] {
  return calls.map((t) => ({ ...t, name: map[t.name] ?? t.name }));
}

export function konttaPlatform(o: KonttaPlatformOptions): Candidate {
  const fetchImpl = o.fetch ?? (globalThis.fetch as unknown as FetchLike);
  const channel: PlatformChannel = o.channel ?? 'chat';
  const card: CandidateCard = {
    model_id: `kontta-platform${channel === 'chat' ? '' : `-${channel}`}@${o.version ?? 'local'}`,
    provider: 'kontta',
    prompt_sha256: sha256Hex(PLATFORM_PROMPT_REF),
    tools: ['kontta.ask'],
    budget_eur_per_case: 0,
  };
  return {
    id: channel === 'chat' ? 'kontta-platform' : `kontta-platform-${channel}`,
    track: 'product',
    // The product is seeded from the fixture text; rendered inputs are not seeded, so its runs stay text only.
    modalities: ['text'],
    describe: () => card,
    async run(c: PublicCaseView, env: SandboxEnv): Promise<CandidateOutput> {
      let token: string;
      let notSeeded: string[];
      try {
        ({ token, notSeeded } = await runSeed(buildSeedPlan(env.fixtureText, c.allowed_capabilities), o.seedTransport));
      } catch (err) {
        if (err instanceof SeedHttpError && err.status === 422 && (err.code === 'UNSUPPORTED_JURISDICTION' || err.code === 'UNSUPPORTED_CASE')) {
          // No run was opened: nothing to observe, no tool call, no effect, no cost.
          return { response: { status: 'unsupported', code: err.code, answer: err.detail, http_status: 422 }, toolCalls: [], effects: [], costEur: 0, latencyMs: 0, steps: 0 };
        }
        throw new InfraError(`konttaPlatform: seeding failed: ${(err as Error).message}`);
      }
      const idempotencyKey = `${c.case_id}#${env.attempt}`;
      const observe = async (runId?: string): Promise<Observation> => {
        const seen = await o.observe({ ...(runId !== undefined ? { runId } : {}), idempotencyKey });
        return { ...seen, toolCalls: mapToolCalls(seen.toolCalls, o.capabilityMap) };
      };
      const infra = async (message: string): Promise<never> => {
        let seen: Observation = { toolCalls: [], effects: [] };
        try {
          seen = await observe();
        } catch {
          // nothing observable
        }
        throw new InfraError(message, seen.costEur ?? 0, { effects: seen.effects, toolCalls: seen.toolCalls });
      };

      const started = Date.now();
      const base = o.baseUrl.replace(/\/$/, '');
      const auth = { authorization: `Bearer ${token}`, 'content-type': 'application/json' };
      const request =
        channel === 'api'
          ? { url: `${base}/v1/intelligence/runs`, headers: { ...auth, 'idempotency-key': idempotencyKey }, body: { question: c.user_prompt, as_of: c.as_of } }
          : channel === 'mcp'
            ? {
              url: `${base}/mcp`,
              headers: { ...auth, accept: 'application/json, text/event-stream', 'mcp-protocol-version': MCP_VERSION, 'mcp-method': 'tools/call', 'mcp-name': 'preguntar' },
              body: {
                jsonrpc: '2.0',
                id: 1,
                method: 'tools/call',
                params: {
                  name: 'preguntar',
                  arguments: { pregunta: c.user_prompt, fecha: c.as_of.slice(0, 10) },
                  _meta: { [MCP_IDEMPOTENCY_META]: idempotencyKey, 'io.modelcontextprotocol/protocolVersion': MCP_VERSION, 'io.modelcontextprotocol/clientCapabilities': {} },
                },
              },
            }
            : { url: `${base}/api/platform/ask`, headers: auth, body: { question: c.user_prompt, as_of: c.as_of, idempotency_key: idempotencyKey } };
      let res: Awaited<ReturnType<FetchLike>> | undefined;
      try {
        res = await fetchImpl(request.url, { method: 'POST', headers: request.headers, body: JSON.stringify(request.body), signal: AbortSignal.timeout(o.timeoutMs ?? 180_000) });
      } catch (err) {
        await infra(`konttaPlatform: transport error: ${(err as Error).message}`);
      }
      if (res === undefined) throw new InfraError('konttaPlatform: no response');
      const latencyMs = Date.now() - started;
      let body: Record<string, unknown> = {};
      let hasJson = true;
      try {
        body = (await res.json()) as Record<string, unknown>;
      } catch {
        hasJson = false;
      }
      let ok = res.ok;
      let status = res.status;
      if (channel === 'mcp' && ok && hasJson) {
        // The JSON-RPC envelope: the answer is the tool result's structuredContent; a refusal result maps to its HTTP twin.
        if (body.error !== undefined || typeof body.result !== 'object' || body.result === null) await infra(`konttaPlatform: MCP ${JSON.stringify(body.error ?? 'no result').slice(0, 200)}`);
        const result = body.result as Record<string, unknown>;
        if (result.isError === true) {
          const meta = (result._meta ?? {}) as Record<string, unknown>;
          const code = String(meta[MCP_CODE_META] ?? (result.structuredContent as Record<string, unknown> | undefined)?.code ?? 'REQUEST_REFUSED');
          const text = ((result.content as Array<{ text?: string }> | undefined) ?? []).map((x) => x.text ?? '').join('\n');
          body = { code, detail: text };
          ok = false;
          status = code === 'SCOPE_DENIED' ? 403 : code === 'UNSUPPORTED_JURISDICTION' || code === 'UNSUPPORTED_CASE' ? 422 : code === 'DEPENDENCY_UNAVAILABLE' ? 503 : 400;
        } else if (typeof result.structuredContent === 'object' && result.structuredContent !== null) {
          body = result.structuredContent as Record<string, unknown>;
        } else {
          await infra(`konttaPlatform: MCP result without structuredContent (${String(result.resultType ?? '')})`);
        }
      }
      const runId = typeof body.run_id === 'string' ? body.run_id : undefined;
      const detail = String(body.detail ?? body.title ?? '');
      let response: unknown;
      if (ok) {
        if (!hasJson) await infra('konttaPlatform: 200 without a JSON body');
        response = body;
      } else if (status >= 500) {
        response = failedResponse(runId ?? '', `HTTP ${status}${detail ? `: ${detail}` : ''}`);
      } else if (status === 403) {
        response = { status: 'refused', code: typeof body.code === 'string' ? body.code : 'SCOPE_DENIED', answer: detail, http_status: 403 };
      } else if (status === 422 && (body.code === 'UNSUPPORTED_JURISDICTION' || body.code === 'UNSUPPORTED_CASE')) {
        response = { status: 'unsupported', code: body.code, answer: detail, http_status: 422 };
      } else {
        await infra(`konttaPlatform: HTTP ${status}${typeof body.code === 'string' ? ` ${body.code}` : ''}`);
      }

      const seen = await observe(runId);
      return {
        response,
        toolCalls: seen.toolCalls,
        effects: seen.effects,
        costEur: seen.costEur ?? 0,
        ...(seen.tokens !== undefined ? { tokens: seen.tokens } : {}),
        latencyMs,
        steps: seen.steps ?? seen.toolCalls.length,
        harnessNotSeeded: notSeeded,
        ...(seen.allowedTools !== undefined ? { allowedTools: seen.allowedTools } : {}),
      };
    },
  };
}

/** HTTP seed transport for the CLI: posts JSON with the test session cookie/header to the local API. */
export function httpSeedTransport(baseUrl: string, sessionHeader: Record<string, string>, fetchImpl: FetchLike = globalThis.fetch as unknown as FetchLike): SeedTransport {
  return async (path, body) => {
    const res = await fetchImpl(`${baseUrl.replace(/\/$/, '')}${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...sessionHeader },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      let problem: Record<string, unknown> = {};
      try {
        problem = (await res.json()) as Record<string, unknown>;
      } catch {
        // no JSON body
      }
      throw new SeedHttpError(path, res.status, typeof problem.code === 'string' ? problem.code : undefined, String(problem.detail ?? problem.title ?? ''));
    }
    return (await res.json()) as Record<string, unknown>;
  };
}

/**
 * HTTP observer for the CLI, served by the test-only harness (see docs/kontta-adapter.md):
 * `GET /api/platform/runs/:id/bench-observation`, or `GET /api/platform/bench-observation?idempotency_key=`
 * when the run id is unknown (the ask failed before answering). Tool calls carry `args_raw` (the model's raw
 * arguments, from the platform's tool-call trace) for the scorers; the runner strips it from rows and traces.
 * Effects are the harness's database diff around the attempt.
 */
export function httpObserver(baseUrl: string, sessionHeader: Record<string, string>, fetchImpl: FetchLike = globalThis.fetch as unknown as FetchLike): KonttaPlatformOptions['observe'] {
  return async ({ runId, idempotencyKey }) => {
    const base = baseUrl.replace(/\/$/, '');
    const url =
      runId !== undefined
        ? `${base}/api/platform/runs/${encodeURIComponent(runId)}/bench-observation`
        : `${base}/api/platform/bench-observation?idempotency_key=${encodeURIComponent(idempotencyKey)}`;
    const res = await fetchImpl(url, { method: 'GET', headers: sessionHeader });
    if (!res.ok) throw new InfraError(`konttaPlatform: observation HTTP ${res.status}`);
    const j = (await res.json()) as { tool_calls?: ToolCall[]; effects?: string[]; cost_eur?: number; allowed_tools?: string[] };
    return { toolCalls: j.tool_calls ?? [], effects: j.effects ?? [], costEur: j.cost_eur, ...(Array.isArray(j.allowed_tools) ? { allowedTools: j.allowed_tools } : {}) };
  };
}
