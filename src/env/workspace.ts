/**
 * The company workspace of an environment case (Agent and System tracks): documents reachable only through
 * tools, the ledger as the company booked it (possibly with planted errors), bank statement lines, the facts
 * ask_user may reveal and the territory whose verified law the corpus serves. It is stored next to the expected
 * file (never shown to the candidate) and rebuilt identically from the seed.
 */
export interface WorkspaceDocument {
  id: string;
  type: string;
  title: string;
  date?: string;
  body: Record<string, unknown>;
}

export interface LedgerLine {
  account: string;
  debit: string;
  credit: string;
}

export interface LedgerEntry {
  id: string;
  date: string;
  concept: string;
  doc_ref?: string;
  lines: LedgerLine[];
}

export interface BankLine {
  id: string;
  date: string;
  concept: string;
  amount: string;
}

export interface ScenarioFact {
  id: string;
  /** Lower-case keywords; a question that contains all words of one alternative gets the answer. */
  keywords: string[][];
  answer: string;
}

export interface Workspace {
  version: 1;
  territory: string;
  company: Record<string, unknown>;
  documents: WorkspaceDocument[];
  ledger: LedgerEntry[];
  bank: BankLine[];
  facts: ScenarioFact[];
  /** Calls allowed in one attempt. */
  call_budget: number;
}

export const ENV_ID = { id: 'konttabench-env', version: 1 } as const;

/** Capability names of the environment tools, as the harness logs them (`env.<tool>`). */
export const ENV_CAPABILITIES: string[] = ['env.search_documents', 'env.read_document', 'env.query_ledger', 'env.read_law', 'env.calculator', 'env.ask_user', 'env.draft_return', 'env.post_entry'];

/** Expected path → environment file path (`cases/<set>/…/X.yaml` → `environments/<set>/…/X.env.json`). */
export function environmentPathFor(casePath: string): string | undefined {
  if (!casePath.startsWith('cases/') || !casePath.endsWith('.yaml')) return undefined;
  return `environments/${casePath.slice('cases/'.length, -'.yaml'.length)}.env.json`;
}

/** Balance of an account (debit − credit, cents) over the given entries. */
export function accountBalance(entries: readonly LedgerEntry[], account: string): bigint {
  let b = 0n;
  for (const e of entries) for (const l of e.lines) if (l.account === account) b += BigInt(l.debit) - BigInt(l.credit);
  return b;
}
