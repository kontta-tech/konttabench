/**
 * Minimal client for drand's public HTTP API, used only by the CLI (tests never touch the network).
 * GET <base>/public/<round> → { round, randomness, signature, ... }. The randomness is sha256 of the
 * round's BLS signature; this helper does not verify the signature (a verifier can, from the
 * published round), it only fetches the published value.
 */
export const DRAND_DEFAULT_BASE = 'https://api.drand.sh';

export interface DrandRound {
  round: number;
  randomness: string;
  signature?: string;
}

export async function fetchDrandRound(round: number, base = DRAND_DEFAULT_BASE, fetchImpl: typeof fetch = fetch): Promise<DrandRound> {
  if (!Number.isInteger(round) || round < 1) throw new RangeError('round must be a positive integer');
  const res = await fetchImpl(`${base.replace(/\/$/, '')}/public/${round}`);
  if (!res.ok) throw new Error(`drand: HTTP ${res.status} for round ${round}`);
  const body = (await res.json()) as Partial<DrandRound>;
  if (body.round !== round || typeof body.randomness !== 'string' || !/^[0-9a-f]{64}$/.test(body.randomness)) throw new Error('drand: unexpected response');
  return { round: body.round, randomness: body.randomness, ...(typeof body.signature === 'string' ? { signature: body.signature } : {}) };
}
