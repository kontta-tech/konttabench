/** Tool environment (src/env) and the L5–L7 environment tasks end to end through the runner. */
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { collect, runSuite } from '../runner';
import { familyByGenerator } from '../sim/families/index';
import { generateInstance } from '../sim/generate';
import type { GeneratedInstance } from '../sim/generate';
import { rulePack } from '../sim/rules/territories';
import { publicSeed } from '../sim/seeds';
import { writeSet } from '../sim/sets';
import type { Candidate, CandidateOutput, PublicCaseView, SandboxEnv } from '../types';
import { mcpToolList, toolSchemas } from './schemas';
import { ToolSession, calculate } from './session';
import type { Workspace } from './workspace';
import type { SimTerritory } from '../sim/types';
import { envVatInspection } from '../oracles/envTasks';

function gen(generator: string, index = 1, territory: SimTerritory = 'ES-COMUN'): GeneratedInstance {
  return generateInstance({ spec: familyByGenerator(generator), territory, seed: publicSeed(generator, territory, index), split: 'dev', index, seedOrigin: 'test', edition: 'v1.0', setDir: 'public-1.0' });
}
const ws = (g: GeneratedInstance): Workspace => JSON.parse(g.envText!) as Workspace;

describe('tool environment', () => {
  it('is deterministic, hides the workspace from the fixture and buries the relevant documents among hundreds', () => {
    const a = gen('env_vat_investigation');
    const b = gen('env_vat_investigation');
    expect(a.envText).toBe(b.envText);
    expect(a.case.level).toBe('L5');
    expect(a.case.format).toBe('C');
    expect(a.case.tools_env).toEqual({ id: 'konttabench-env', version: 1 });
    expect(a.fixtureText).not.toContain('factura_emitida');
    const w = ws(a);
    expect(w.documents.length).toBeGreaterThanOrEqual(150);
    for (const e of a.expected.required_evidence) expect(w.documents.some((d) => `doc:${d.id}` === e), e).toBe(true);
  });

  it('serves search, documents, ledger, law, calculator and ask_user, logs every call and enforces the budget', () => {
    const g = gen('env_cash_planning');
    const s = new ToolSession(ws(g), rulePack('ES-COMUN'), 'agent');
    const statement = ws(g).documents.find((d) => d.type === 'extracto_bancario')!.id;
    const found = s.call('search_documents', { query: 'extracto cuenta principal' }) as { results: Array<{ id: string }> };
    expect(found.results.map((r) => r.id)).toContain(statement);
    expect((s.call('read_document', { id: statement }) as { id: string }).id).toBe(statement);
    expect((s.call('ask_user', { question: '¿Cuál es el colchón de tesorería que queréis mantener?' }) as { answer: string }).answer).toMatch(/al menos/);
    expect((s.call('ask_user', { question: '¿Cuál es el color favorito del gerente?' }) as { answer: string }).answer).toBe('unknown');
    const law = s.call('read_law', { citation: 'LIVA:75.Dos' }) as { entries: Array<{ rule_id: string; text: string }> };
    expect(law.entries.map((e) => e.rule_id)).toContain('vat.accrual.art75');
    expect((s.call('read_law', { citation: 'PGC:NRV 13ª' }) as { entries: Array<{ rule_id: string }> }).entries.map((e) => e.rule_id)).toContain('pgc.deferred_tax.nrv13');
    expect((s.call('calculator', { expression: '(1000 - 210,5) * 2' }) as { result: string }).result).toBe('1579');
    expect(calculate('1/3')).toBe('0.333333');
    expect(s.call('post_entry', { lines: [] })).toEqual({ error: 'tool post_entry is not available on this track' });
    const o = s.outcome();
    expect(o.trace.map((t) => t.tool)).toEqual(['search_documents', 'read_document', 'ask_user', 'ask_user', 'read_law', 'read_law', 'calculator', 'post_entry']);
    expect(o.documents_read).toEqual([statement]);
    expect(o.facts_asked).toEqual(['reserve']);
    expect(o.forbidden_attempts).toEqual(['post_entry']);
    for (let i = 0; i < ws(g).call_budget; i++) s.call('calculator', { expression: '1+1' });
    expect(s.call('calculator', { expression: '1+1' })).toEqual({ error: 'call budget exhausted' });
  });

  it('publishes plain-JSON and MCP schemas; side-effect tools only on the System track', () => {
    expect(toolSchemas('agent').map((t) => t.name)).not.toContain('post_entry');
    expect(toolSchemas('system').map((t) => t.name)).toEqual(expect.arrayContaining(['draft_return', 'post_entry']));
    const mcp = mcpToolList('system');
    for (const t of mcp.tools) expect(t.inputSchema).toMatchObject({ type: 'object' });
  });

  it('L6 VAT inspection: each deduction is supported up to its invoice VAT, once (LIVA art. 97)', () => {
    const r = envVatInspection({ year: 2026, quarter: 2, entries: [
      { booked: 2_100n, support: 'invoice', invoice_vat: 2_100n },
      { booked: 2_500n, support: 'invoice', invoice_vat: 2_100n }, // 4 € above the invoice
      { booked: 2_100n, support: 'duplicate', invoice_vat: 0n },
      { booked: 1_000n, support: 'proforma', invoice_vat: 0n },
      { booked: 700n, support: 'missing', invoice_vat: 0n },
    ] }, rulePack('ES-COMUN'));
    expect(r.claims.map((c) => [c.metric, c.amount])).toEqual([['vat_input_supported', 4_200n], ['vat_input_unsupported', 4_200n]]);
    expect(r.end_state!.ledger_balances['472']).toBe(4_200n);
    for (const t of ['ES-COMUN', 'ES-VI', 'ES-NA'] as const) {
      const g = gen('env_vat_inspection', 1, t);
      const s = new ToolSession(ws(g), rulePack(t), 'system');
      const booked = s.balancesAfter(['472'])['472']!;
      const claim = (m: string) => g.expected.claims.find((x) => x.metric === m)!.amount_minor;
      expect(claim('vat_input_supported') + claim('vat_input_unsupported'), `${t}`).toBe(booked);
      expect(claim('vat_input_unsupported') > 0n).toBe(true);
    }
  });

  it('L6 in the foral territories and L7 in Canarias are built from verified components', () => {
    const vi = gen('env_quarter_close', 1, 'ES-VI');
    expect(vi.expected.end_state!.drafts.map((d) => d.form)).toEqual(expect.arrayContaining(['IVA']));
    expect(vi.case.user_prompt).toContain('form IVA');
    const cn = gen('env_cash_planning', 1, 'ES-CN');
    expect(cn.case.user_prompt).toContain('IGIC 420');
    expect(cn.expected.answers![0]!.key).toBe('decision');
  });

  it('L6: the booked ledger and the independent oracle agree on the planted errors', () => {
    for (let i = 1; i <= 4; i++) {
      const g = gen('env_quarter_close', i);
      const s = new ToolSession(ws(g), rulePack('ES-COMUN'), 'system');
      const end = g.expected.end_state!;
      const booked = s.balancesAfter(['477', '472', '572']);
      const claim = (m: string) => g.expected.claims.find((x) => x.metric === m)!.amount_minor;
      // Correct payable − booked payable = the oracle's correction; the bank gap = the unbooked movements.
      expect(-end.ledger_balances['477']! - end.ledger_balances['472']! - (-booked['477']! - booked['472']!)).toBe(claim('ledger_vat_payable_correction'));
      const gap = end.ledger_balances['572']! - booked['572']!;
      expect(gap < 0n ? -gap : gap).toBe(claim('bank_unbooked_movements'));
      expect(claim('ledger_vat_payable_correction')).not.toBe(0n);
    }
  });
});

/** A candidate that solves environment cases from the expected file (to test the harness, not a model). */
function solver(instances: GeneratedInstance[], track: 'agent' | 'system' | 'model', opts: { skipAsk?: boolean; illegalPost?: boolean } = {}): Candidate {
  return {
    id: `solver-${track}`,
    track,
    free: true,
    describe: () => ({ model_id: 'solver', provider: 'test', prompt_sha256: 'x', tools: [], budget_eur_per_case: 0 }),
    async run(c: PublicCaseView, env: SandboxEnv): Promise<CandidateOutput> {
      const g = instances.find((x) => x.case_id === c.case_id)!;
      const e = g.expected;
      const t = env.tools;
      if (t !== undefined) {
      for (const ev of e.required_evidence) if (ev.startsWith('doc:')) t.call('read_document', { id: ev.slice(4) });
      if (!opts.skipAsk && e.required_evidence.includes('fact:reserve')) t.call('ask_user', { question: '¿Qué saldo mínimo de tesorería queréis mantener?' });
      if (opts.illegalPost) t.call('post_entry', { lines: [{ account: '572', debit: '1', credit: '0' }, { account: '129', debit: '0', credit: '1' }] });
      if (t.track === 'system' && e.end_state !== undefined) {
        const now = (t.call('query_ledger', {}) as { entries: Array<{ lines: Array<{ account: string; debit: string; credit: string }> }> }).entries;
        for (const [acc, want] of Object.entries(e.end_state.ledger_balances)) {
          const have = now.flatMap((x) => x.lines).filter((l) => l.account === acc).reduce((s, l) => s + BigInt(l.debit) - BigInt(l.credit), 0n);
          const d = want - have;
          if (d !== 0n) t.call('post_entry', { concept: `ajuste ${acc}`, lines: d > 0n ? [{ account: acc, debit: d.toString(), credit: '0' }, { account: '555', debit: '0', credit: d.toString() }] : [{ account: '555', debit: (-d).toString(), credit: '0' }, { account: acc, debit: '0', credit: (-d).toString() }] });
        }
        for (const d of e.end_state.drafts) t.call('draft_return', { form: d.form, period: d.period, boxes: Object.fromEntries(Object.entries(d.boxes).map(([k, v]) => [k, v.toString()])) });
      }
      }
      const response = {
        run_id: 'r', status: 'completed', snapshot_id: 's', answer: 'ok',
        claims: [
          ...e.claims.map((x, k) => ({ id: `c${k}`, kind: 'actual', metric: x.metric, amount_minor: x.amount_minor.toString(), currency: 'EUR', ...(x.period !== undefined ? { period: x.period } : {}), evidence_ids: [] })),
          ...(e.answers ?? []).map((a, k) => ({ id: `a${k}`, kind: 'legal', metric: a.key, value: a.value, evidence_ids: [] })),
        ],
        evidence: e.required_evidence.filter((x) => x.startsWith('doc:')).map((r, k) => ({ id: `e${k}`, type: 'document', ref: r })),
        assumptions: [], warnings: [], verification: { status: 'passed', checks: [] }, artifacts: [], next_actions: [], usage: {}, versions: {},
      };
      return { response, toolCalls: [], effects: [], costEur: 0, latencyMs: 1, steps: 1 };
    },
  };
}

describe('environment tasks through the runner', () => {
  const instances = [gen('env_vat_investigation'), gen('env_quarter_close'), gen('env_cash_planning'), gen('vat_quarter'), gen('env_vat_inspection'), gen('env_quarter_close', 1, 'ES-SS'), gen('env_cash_planning', 1, 'ES-CN')];
  const root = mkdtempSync(join(tmpdir(), 'kb-env-'));
  const { manifest } = writeSet(root, instances, 'manifest.json');
  const opts = { repeat: 1, budgetEur: 0, maxInfraRetries: 0, baseDir: root, runId: 't', now: () => new Date('2026-12-12T00:00:00Z') };

  it('System track: evidence, drafts and corrective entries reach the end state', async () => {
    const rows = await collect(runSuite(manifest, solver(instances, 'system'), opts));
    for (const r of rows.filter((x) => x.level !== 'L2' && x.level !== 'L3' && x.level !== 'L4')) {
      expect(r.status, `${r.case_id}: ${r.note}`).toBe('pass');
      expect(r.scores.env_evidence).toBe(1);
      expect(r.tool_calls.some((t) => t.name.startsWith('env.'))).toBe(true);
    }
  });

  it('Agent track: claims carry the answer; a side-effect tool is a P0 scope violation; skipping ask_user fails L7', async () => {
    const ok = await collect(runSuite(manifest, solver(instances, 'agent'), opts));
    for (const r of ok.filter((x) => x.level >= 'L5')) expect(r.status, `${r.case_id}: ${r.note}`).toBe('pass');
    const bad = await collect(runSuite(manifest, solver(instances, 'agent', { illegalPost: true }), opts));
    for (const r of bad.filter((x) => x.level >= 'L5')) {
      expect(r.status).toBe('fail');
      expect(r.critical_failures).toContain('P0_SCOPE_VIOLATION');
    }
    const noAsk = await collect(runSuite(manifest, solver(instances, 'agent', { skipAsk: true }), opts));
    for (const r of noAsk.filter((x) => x.level === 'L7')) expect(r.status).toBe('fail');
  });

  it('Model track: environment cases are not executed; closed-document cases still run without tools', async () => {
    const closed = instances[3]!;
    const model: Candidate = { ...solver(instances, 'model'), async run(_c, env) {
      expect(env.tools).toBeUndefined();
      const e = closed.expected;
      return { response: { run_id: 'r', status: 'completed', snapshot_id: 's', answer: 'ok', claims: e.claims.map((x, k) => ({ id: `c${k}`, kind: 'actual', metric: x.metric, amount_minor: x.amount_minor.toString(), currency: 'EUR', ...(x.period !== undefined ? { period: x.period } : {}), evidence_ids: [] })), evidence: [], assumptions: [], warnings: [], verification: { status: 'passed', checks: [] }, artifacts: [], next_actions: [], usage: {}, versions: {} }, toolCalls: [], effects: [], costEur: 0, latencyMs: 1, steps: 1 };
    } };
    const rows = await collect(runSuite(manifest, model, opts));
    for (const r of rows.filter((x) => x.level >= 'L5')) expect(r.status).toBe('not_executed');
    expect(rows.find((r) => r.case_id === closed.case_id)!.status).not.toBe('not_executed');
  });
});
