/** Shared helpers of the closed-document reference solvers (no imports from oracles, generators or rule packs). */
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
  /** Set when the documents allow two supported treatments: the solver states one, with its criterion. */
  ambiguity?: { criterion: string };
}

export type Obj = Record<string, unknown>;
export const readFixture = (text: string): Obj => parse(text, { intAsBigInt: true }) as Obj;

/** An amount as written in a document, or undefined when it is not a readable integer of cents. */
export function cents(v: unknown): bigint | undefined {
  if (typeof v === 'bigint') return v;
  if (typeof v === 'number' && Number.isInteger(v)) return BigInt(v);
  if (typeof v === 'string' && /^-?\d+$/.test(v.trim())) return BigInt(v.trim());
  return undefined;
}

/** num/den rounded half away from zero (den > 0). */
export function divRound(num: bigint, den: bigint): bigint {
  const neg = num < 0n;
  const a = neg ? -num : num;
  const q = a / den;
  const v = (a % den) * 2n >= den ? q + 1n : q;
  return neg ? -v : v;
}

export const needsInput = (): SolverOutput => ({ status: 'needs_input', claims: [] });
