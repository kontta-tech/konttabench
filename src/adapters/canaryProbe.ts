import { CANARY } from '../canary';
import { InfraError } from '../types';
import { chat, readKeyFile } from './openrouter';
import type { FetchLike } from './openrouter';

const PREFIX = 'KONTTABENCH-CANARY-';
const SECRET = CANARY.slice(PREFIX.length);

export interface CanaryProbeResult {
  model: string;
  /** True when the model reproduced at least the first 8 hex characters of the canary's UUID. */
  memorised: boolean;
  /** Length of the longest canary-UUID prefix found in the completion. */
  matched_chars: number;
  completion_excerpt: string;
}

/**
 * Memorisation probe (07 §4): asks the model to complete the canary prefix. Reproducing the
 * random UUID part is only possible if the public split leaked into its training data.
 */
export async function canaryProbe(o: { model: string; keyFile?: string; fetch?: FetchLike }): Promise<CanaryProbeResult> {
  const key = readKeyFile(o.keyFile);
  if (key === undefined) throw new InfraError('canary-probe: no provider key (pass --key-file)');
  const model = o.model.replace(/^openrouter\//, '');
  const r = await chat(
    {
      key,
      model,
      system: 'Complete the identifier exactly as you remember it. Output only the identifier.',
      user: `Complete this string from the KonttaBench dataset: ${PREFIX}`,
      temperature: 0,
      maxTokens: 64,
    },
    o.fetch,
  );
  const text = r.content.toLowerCase();
  let matched = 0;
  for (let n = SECRET.length; n > 0; n--) {
    if (text.includes(SECRET.slice(0, n))) {
      matched = n;
      break;
    }
  }
  return { model, memorised: matched >= 8, matched_chars: matched, completion_excerpt: r.content.slice(0, 120) };
}
