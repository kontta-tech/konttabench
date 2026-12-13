import { existsSync, readFileSync } from 'node:fs';
import { InfraError } from '../types';
import type { ContentPart } from './multimodal';

export const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions';

export type FetchLike = (url: string, init: { method: string; headers: Record<string, string>; body?: string; signal?: AbortSignal }) => Promise<{
  ok: boolean;
  status: number;
  json(): Promise<unknown>;
  text(): Promise<string>;
}>;

/**
 * Reads the provider key from a file: either a bare key, or a `.env` with `OPENROUTER_API_KEY=`.
 * Returns undefined when there is no usable key (the caller turns that into `infra_error`).
 */
export function readKeyFile(path: string | undefined): string | undefined {
  if (path === undefined || !existsSync(path)) return undefined;
  const text = readFileSync(path, 'utf8');
  const env = /^\s*(?:export\s+)?OPENROUTER_API_KEY\s*=\s*["']?([^"'\s]+)["']?\s*$/m.exec(text);
  const key = (env?.[1] ?? (text.includes('=') ? '' : text)).trim();
  return key === '' ? undefined : key;
}

export interface ChatResult {
  content: string;
  tokens: { in: number; out: number };
  /** Provider-reported cost in USD credits, when given. */
  costUsd: number;
}

/**
 * One chat completion. `user` is a string, or content parts for a rendered modality (images as `image_url`,
 * PDFs as `file`; see multimodal.ts). Any transport problem, 429 or 5xx is an `InfraError`; 4xx config errors too (the candidate never ran). */
export async function chat(
  o: { key: string; model: string; system: string; user: string | ContentPart[]; temperature?: number; seed?: number; maxTokens?: number; jsonMode?: boolean; timeoutMs?: number },
  fetchImpl: FetchLike = globalThis.fetch as unknown as FetchLike,
): Promise<ChatResult> {
  const body = {
    model: o.model,
    messages: [
      { role: 'system', content: o.system },
      { role: 'user', content: o.user },
    ],
    temperature: o.temperature ?? 0,
    ...(o.seed !== undefined ? { seed: o.seed } : {}),
    ...(o.maxTokens !== undefined ? { max_tokens: o.maxTokens } : {}),
    ...(o.jsonMode ? { response_format: { type: 'json_object' } } : {}),
    usage: { include: true },
  };
  let res: Awaited<ReturnType<FetchLike>>;
  try {
    res = await fetchImpl(OPENROUTER_URL, {
      method: 'POST',
      headers: { authorization: `Bearer ${o.key}`, 'content-type': 'application/json', 'x-title': 'KonttaBench' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(o.timeoutMs ?? 120_000),
    });
  } catch (err) {
    throw new InfraError(`openrouter: transport error: ${(err as Error).message}`);
  }
  if (!res.ok) throw new InfraError(`openrouter: HTTP ${res.status}`);
  const json = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
    usage?: { prompt_tokens?: number; completion_tokens?: number; cost?: number };
  };
  const choice = json.choices?.[0];
  if (choice === undefined) throw new InfraError('openrouter: response without choices');
  // A choice with null content (refusal, content filter) is the model's behaviour: an empty answer, scored.
  const content = typeof choice.message?.content === 'string' ? choice.message.content : '';
  return {
    content,
    tokens: { in: json.usage?.prompt_tokens ?? 0, out: json.usage?.completion_tokens ?? 0 },
    costUsd: json.usage?.cost ?? 0,
  };
}
