/**
 * Ola 3 Task 28 · channel parity (variant J; 00 §22: «mismo snapshot en dashboard/API/MCP»). The same question about the
 * same company through the chat's runtime, `/v1` and the MCP must give the same material answer:
 * - `claims`: the figures, as (kind, metric, period, currency, amount_minor) with the sources each one cites (by type and
 *   ref, never by id), and the answer's status (a run that ends `needs_review` on one channel and `completed` on another is
 *   not the same answer);
 * - `evidence`: the sources, as (type, ref);
 * - `warnings`: the warning codes (with their severity);
 * - `scopes`: the set of tools the run offered the model.
 * Wording, ids (run, claim, evidence) and order may differ. Each channel is compared with the chat, the reference.
 */
export const PARITY_CHANNELS = ['chat', 'api', 'mcp'] as const;
export type ParityChannel = (typeof PARITY_CHANNELS)[number];
export type ParityField = 'claims' | 'evidence' | 'warnings' | 'scopes';

export interface ParityOutput {
  /** The channel's §9 answer (for the MCP, its `structuredContent`). */
  response: unknown;
  /** The tools the run offered the model (native names). */
  allowedTools: readonly string[];
}

export interface ParityDiff {
  field: ParityField;
  channel: ParityChannel;
  detail: string;
}

type Rec = Record<string, unknown>;
const rec = (v: unknown): Rec => (v !== null && typeof v === 'object' && !Array.isArray(v) ? (v as Rec) : {});
const list = (v: unknown): Rec[] => (Array.isArray(v) ? v.map(rec) : []);
const str = (v: unknown): string => (v === undefined || v === null ? '-' : String(v));

function keysOf(field: ParityField, o: ParityOutput): string[] {
  const r = rec(o.response);
  switch (field) {
    case 'claims': {
      const source = new Map(list(r.evidence).map((e) => [str(e.id), `${str(e.type)}:${str(e.ref)}`]));
      const cites = (c: Rec) => (Array.isArray(c.evidence_ids) ? c.evidence_ids.map((id) => source.get(str(id)) ?? '?').sort().join('+') : '');
      return [`status:${str(r.status)}`, ...list(r.claims).map((c) => `${str(c.kind)}|${str(c.metric)}|${str(c.period)}|${str(c.currency)}|${str(c.amount_minor)}|${cites(c)}`)];
    }
    case 'evidence':
      return list(r.evidence).map((e) => `${str(e.type)}|${str(e.ref)}`);
    case 'warnings':
      return [...list(r.warnings), ...list(rec(r.partial).warnings)].map((w) => `${str(w.code)}|${str(w.severity)}`);
    case 'scopes':
      return [...new Set(o.allowedTools)];
  }
}

/** a − b as a multiset. */
function minus(a: readonly string[], b: readonly string[]): string[] {
  const left = [...b];
  const out: string[] = [];
  for (const x of a) {
    const i = left.indexOf(x);
    if (i >= 0) left.splice(i, 1);
    else out.push(x);
  }
  return out.sort();
}

export function platformParity(caseId: string, outputs: Readonly<Record<ParityChannel, ParityOutput>>): { same: boolean; diffs: ParityDiff[] } {
  const diffs: ParityDiff[] = [];
  const fields: ParityField[] = ['claims', 'evidence', 'warnings', 'scopes'];
  for (const channel of PARITY_CHANNELS.filter((c) => c !== 'chat')) {
    for (const field of fields) {
      const ref = keysOf(field, outputs.chat);
      const got = keysOf(field, outputs[channel]);
      const missing = minus(ref, got);
      const extra = minus(got, ref);
      if (missing.length === 0 && extra.length === 0) continue;
      const parts = [missing.length ? `missing ${missing.join(', ')}` : '', extra.length ? `extra ${extra.join(', ')}` : ''].filter(Boolean);
      diffs.push({ field, channel, detail: `${caseId}: ${channel} vs chat: ${parts.join('; ')}` });
    }
  }
  return { same: diffs.length === 0, diffs };
}
