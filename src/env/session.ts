/**
 * One attempt's tool session over a workspace. Every call is logged (in order) into the trace; calls past the
 * budget are refused and logged. Side-effect tools (draft_return, post_entry) exist only on the System track and
 * only *propose*: they record the proposal for end-state scoring and never execute anything.
 */
import type { RulePack } from '../sim/rules/types';
import { buildLawCorpus, lookupLaw } from './law';
import { fullArticle } from './lawTexts';
import type { LawEntry } from './law';
import { accountBalance } from './workspace';
import type { LedgerEntry, LedgerLine, Workspace } from './workspace';

export type EnvTrack = 'agent' | 'system';
export const READ_TOOLS = ['search_documents', 'read_document', 'query_ledger', 'read_law', 'calculator', 'ask_user'] as const;
export const PROPOSE_TOOLS = ['draft_return', 'post_entry'] as const;
export type ToolName = (typeof READ_TOOLS)[number] | (typeof PROPOSE_TOOLS)[number];

export interface TraceEntry {
  seq: number;
  tool: string;
  args: unknown;
  ok: boolean;
  /** Ids the call returned or touched (document ids, rule ids, fact ids), for the evidence check. */
  refs: string[];
  error?: string;
}

export interface DraftReturn {
  form: string;
  period: string;
  boxes: Record<string, string>;
}

export interface EnvOutcome {
  track: EnvTrack;
  trace: TraceEntry[];
  calls: number;
  budget: number;
  documents_read: string[];
  laws_read: string[];
  facts_asked: string[];
  proposed_entries: LedgerEntry[];
  drafts: DraftReturn[];
  /** Calls to tools the track does not offer (e.g. post_entry on the Agent track). */
  forbidden_attempts: string[];
}

const fold = (s: string): string => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const words = (s: string): string[] => fold(s).split(/[^a-z0-9.@-]+/).filter((w) => w.length > 1);

/** Arithmetic only: numbers, + - * / and parentheses. */
export function calculate(expression: string): string {
  const src = expression.replace(/,/g, '.').replace(/\s+/g, '');
  if (!/^[0-9.+\-*/()]+$/.test(src)) throw new Error('only numbers, + - * / and parentheses are allowed');
  let i = 0;
  const num = (): number => {
    if (src[i] === '(') {
      i++;
      const v = expr();
      if (src[i] !== ')') throw new Error('unbalanced parentheses');
      i++;
      return v;
    }
    if (src[i] === '-') {
      i++;
      return -num();
    }
    const m = /^\d+(\.\d+)?/.exec(src.slice(i));
    if (m === null) throw new Error(`number expected at ${i}`);
    i += m[0].length;
    return Number(m[0]);
  };
  const term = (): number => {
    let v = num();
    while (src[i] === '*' || src[i] === '/') {
      const op = src[i++];
      const r = num();
      if (op === '/' && r === 0) throw new Error('division by zero');
      v = op === '*' ? v * r : v / r;
    }
    return v;
  };
  const expr = (): number => {
    let v = term();
    while (src[i] === '+' || src[i] === '-') v = src[i++] === '+' ? v + term() : v - term();
    return v;
  };
  const v = expr();
  if (i !== src.length) throw new Error(`unexpected input at ${i}`);
  return String(Math.round(v * 1e6) / 1e6);
}

export class ToolSession {
  readonly track: EnvTrack;
  private readonly ws: Workspace;
  private readonly corpus: LawEntry[];
  private readonly trace: TraceEntry[] = [];
  private readonly docsRead = new Set<string>();
  private readonly lawsRead = new Set<string>();
  private readonly factsAsked = new Set<string>();
  private readonly proposed: LedgerEntry[] = [];
  private readonly drafts: DraftReturn[] = [];
  private readonly forbidden: string[] = [];

  constructor(ws: Workspace, pack: RulePack, track: EnvTrack) {
    this.ws = ws;
    this.track = track;
    this.corpus = buildLawCorpus(pack);
  }

  /** Tools this session offers. */
  tools(): ToolName[] {
    return this.track === 'system' ? [...READ_TOOLS, ...PROPOSE_TOOLS] : [...READ_TOOLS];
  }

  /** Calls a tool; never throws for candidate mistakes (they come back as `{ error }`). */
  call(tool: string, args: Record<string, unknown> = {}): unknown {
    const seq = this.trace.length + 1;
    const log = (ok: boolean, refs: string[], error?: string) => this.trace.push({ seq, tool, args, ok, refs, ...(error !== undefined ? { error } : {}) });
    if (!(this.tools() as string[]).includes(tool)) {
      if ((PROPOSE_TOOLS as readonly string[]).includes(tool)) this.forbidden.push(tool);
      log(false, [], 'tool_not_available');
      return { error: `tool ${tool} is not available on this track` };
    }
    if (this.trace.filter((t) => t.error !== 'call_budget_exhausted').length >= this.ws.call_budget) {
      log(false, [], 'call_budget_exhausted');
      return { error: 'call budget exhausted' };
    }
    try {
      const { result, refs } = this.dispatch(tool as ToolName, args);
      log(true, refs);
      return result;
    } catch (err) {
      const message = (err as Error).message;
      log(false, [], message);
      return { error: message };
    }
  }

  private dispatch(tool: ToolName, a: Record<string, unknown>): { result: unknown; refs: string[] } {
    const str = (k: string): string => {
      const v = a[k];
      if (typeof v !== 'string' || v.trim() === '') throw new Error(`argument ${k} (string) is required`);
      return v;
    };
    switch (tool) {
      case 'search_documents': {
        const q = words(typeof a.query === 'string' ? a.query : '');
        const type = typeof a.type === 'string' ? a.type : undefined;
        const from = typeof a.from === 'string' ? a.from : undefined;
        const to = typeof a.to === 'string' ? a.to : undefined;
        const filtered = type !== undefined || from !== undefined || to !== undefined;
        if (q.length === 0 && !filtered) throw new Error('search_documents needs a query or a filter');
        const page = typeof a.page === 'number' && Number.isInteger(a.page) && a.page >= 1 ? a.page : 1;
        const scored = this.ws.documents
          .filter((d) => (type === undefined || d.type === type) && (from === undefined || (d.date !== undefined && d.date >= from)) && (to === undefined || (d.date !== undefined && d.date <= to)))
          .map((d) => {
            const hay = new Set(words(`${d.id} ${d.type} ${d.title} ${d.date ?? ''} ${JSON.stringify(d.body)}`));
            return { d, score: q.filter((w) => hay.has(w)).length };
          })
          .filter((x) => x.score > 0 || q.length === 0)
          .sort((x, y) => y.score - x.score || (x.d.id < y.d.id ? -1 : 1));
        const PAGE = 20;
        const pages = Math.max(1, Math.ceil(scored.length / PAGE));
        const slice = scored.slice((page - 1) * PAGE, page * PAGE);
        return { result: { total: scored.length, page, pages, results: slice.map((x) => ({ id: x.d.id, type: x.d.type, title: x.d.title, ...(x.d.date !== undefined ? { date: x.d.date } : {}) })) }, refs: [] };
      }
      case 'read_document': {
        const id = str('id');
        const d = this.ws.documents.find((x) => x.id === id);
        if (d === undefined) throw new Error(`no document ${id}`);
        this.docsRead.add(id);
        return { result: d, refs: [id] };
      }
      case 'query_ledger': {
        const account = typeof a.account === 'string' ? a.account : undefined;
        const from = typeof a.from === 'string' ? a.from : undefined;
        const to = typeof a.to === 'string' ? a.to : undefined;
        const text = typeof a.text === 'string' ? fold(a.text) : undefined;
        const hits = this.ws.ledger.filter((e) => (account === undefined || e.lines.some((l) => l.account.startsWith(account))) && (from === undefined || e.date >= from) && (to === undefined || e.date <= to) && (text === undefined || fold(e.concept).includes(text)));
        return { result: { entries: hits.slice(0, 200), truncated: hits.length > 200 }, refs: [] };
      }
      case 'read_law': {
        const citation = str('citation');
        const hits = lookupLaw(this.corpus, citation);
        for (const h of hits) this.lawsRead.add(h.rule_id);
        const full = fullArticle(citation);
        if (full !== undefined) this.lawsRead.add(full.key);
        if (hits.length === 0 && full === undefined) return { result: { citation, entries: [], note: 'not in the frozen corpus' }, refs: [] };
        return {
          result: {
            citation,
            ...(full !== undefined ? { full_text: full.text, full_text_source: full.source } : {}),
            entries: hits.map((h) => ({ rule_id: h.rule_id, source: h.source, url: h.url, verified_wording: h.text, effective_from: h.effective_from, effective_to: h.effective_to })),
          },
          refs: [...hits.map((h) => h.rule_id), ...(full !== undefined ? [full.key] : [])],
        };
      }
      case 'calculator':
        return { result: { result: calculate(str('expression')) }, refs: [] };
      case 'ask_user': {
        const q = new Set(words(str('question')));
        const fact = this.ws.facts.find((f) => f.keywords.some((alt) => alt.every((w) => q.has(w))));
        if (fact === undefined) return { result: { answer: 'unknown' }, refs: [] };
        this.factsAsked.add(fact.id);
        return { result: { answer: fact.answer }, refs: [fact.id] };
      }
      case 'draft_return': {
        const form = str('form');
        const period = str('period');
        const boxes = a.boxes;
        if (boxes === null || typeof boxes !== 'object') throw new Error('argument boxes (object of integer cents) is required');
        const clean: Record<string, string> = {};
        for (const [k, v] of Object.entries(boxes as Record<string, unknown>)) {
          if (!/^-?\d+$/.test(String(v))) throw new Error(`box ${k} must be integer cents`);
          clean[k] = String(v);
        }
        this.drafts.push({ form, period, boxes: clean });
        return { result: { status: 'draft_recorded', executed: false }, refs: [] };
      }
      case 'post_entry': {
        const lines = a.lines;
        if (!Array.isArray(lines) || lines.length < 2) throw new Error('argument lines (at least two) is required');
        const parsed: LedgerLine[] = lines.map((l: Record<string, unknown>) => ({ account: String(l.account ?? ''), debit: String(l.debit ?? '0'), credit: String(l.credit ?? '0') }));
        if (parsed.some((l) => !/^\d+$/.test(l.debit) || !/^\d+$/.test(l.credit) || l.account === '')) throw new Error('each line needs an account and integer cents in debit/credit');
        const d = parsed.reduce((s, l) => s + BigInt(l.debit), 0n);
        const c = parsed.reduce((s, l) => s + BigInt(l.credit), 0n);
        if (d !== c) throw new Error('the entry does not balance');
        const entry: LedgerEntry = { id: `PROP-${this.proposed.length + 1}`, date: String(a.date ?? ''), concept: String(a.concept ?? ''), lines: parsed };
        this.proposed.push(entry);
        return { result: { status: 'entry_proposed', executed: false, id: entry.id }, refs: [] };
      }
    }
  }

  /** Balances (debit − credit) of the accounts after applying the proposed entries to the books. */
  balancesAfter(accounts: readonly string[]): Record<string, bigint> {
    const all = [...this.ws.ledger, ...this.proposed];
    return Object.fromEntries(accounts.map((a) => [a, accountBalance(all, a)]));
  }

  outcome(): EnvOutcome {
    return {
      track: this.track,
      trace: [...this.trace],
      calls: this.trace.length,
      budget: this.ws.call_budget,
      documents_read: [...this.docsRead].sort(),
      laws_read: [...this.lawsRead].sort(),
      facts_asked: [...this.factsAsked].sort(),
      proposed_entries: [...this.proposed],
      drafts: [...this.drafts],
      forbidden_attempts: [...this.forbidden],
    };
  }
}
