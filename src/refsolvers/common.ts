/**
 * Shared shape of the independent closed-document reference solvers (round-2 audit). Each solver reads only the
 * fixture YAML and the prompt, as a professional would, and computes from scratch; none imports the oracles, the
 * generators, the rule packs or the domain code.
 */
import { parse } from 'yaml';

export interface SolverInput {
  fixtureText: string;
  prompt: string;
  territory: string;
  tax_period?: string;
}
export interface SolverOutput {
  status: 'completed' | 'needs_input';
  claims: Array<{ metric: string; amount: bigint }>;
  answers?: Array<{ key: string; value: string }>;
  /** Why the documents do not determine the answer (needs_input). */
  reason?: string;
}

export type Obj = Record<string, unknown>;
export const readFixture = (text: string): Obj => parse(text, { intAsBigInt: true }) as Obj;
/** An integer amount in cents, or undefined when the document does not show one (unreadable, missing). */
export const cents = (v: unknown): bigint | undefined => (typeof v === 'bigint' ? v : typeof v === 'number' && Number.isInteger(v) ? BigInt(v) : typeof v === 'string' && /^-?\d+$/.test(v.trim()) ? BigInt(v.trim()) : undefined);
/** x × bp / 10000 rounded half away from zero (the prompt's stated rounding). */
export function pctRound(x: bigint, bp: bigint): bigint {
  const n = x * bp;
  const a = n < 0n ? -n : n;
  const q = a / 10_000n + ((a % 10_000n) * 2n >= 10_000n ? 1n : 0n);
  return n < 0n ? -q : q;
}
