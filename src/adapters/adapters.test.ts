import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { IncomingMessage, Server, ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CANARY } from '../canary';
import { toPublicView } from '../dataset';
import { canaryProbe } from './canaryProbe';
import { renderMarkdown, summarize } from '../report';
import { collect, runSuite } from '../runner';
import { PACKAGE_ROOT, d1Manifest, goldenResponse, loadD1, loadParityJ, output } from '../testkit';
import { loadManifest, validateManifest, validateManifests } from '../manifest';
import { platformParity } from '../parity';
import type { ParityChannel, ParityOutput } from '../parity';
import { scoreCase } from '../score';
import { scripted } from './scripted';
import { BASELINE_SYSTEM_PROMPT, baselineLlm, wrapModelJson } from './baselineLlm';
import { buildSeedPlan, runSeed, SEED_ROUTES } from './kontta/seed';
import { httpObserver, httpSeedTransport, konttaPlatform } from './konttaPlatform';
import type { FetchLike } from './openrouter';
import { readKeyFile } from './openrouter';

const D1 = loadD1('KB-CFO-D1');
const dir = mkdtempSync(join(tmpdir(), 'kb-adapters-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const modelJson = () => {
  const g = goldenResponse(D1.expected);
  return JSON.stringify({ status: 'completed', answer: g.answer, claims: g.claims, evidence: g.evidence, assumptions: [], warnings: g.warnings, next_actions: [] });
};

describe('baselineLlm', () => {
  it('reads a bare key or an .env key, and nothing else', () => {
    writeFileSync(join(dir, 'bare'), 'sk-or-123\n');
    writeFileSync(join(dir, 'env'), 'FOO=1\nOPENROUTER_API_KEY="sk-or-456"\n');
    writeFileSync(join(dir, 'other'), 'FOO=1\n');
    expect(readKeyFile(join(dir, 'bare'))).toBe('sk-or-123');
    expect(readKeyFile(join(dir, 'env'))).toBe('sk-or-456');
    expect(readKeyFile(join(dir, 'other'))).toBeUndefined();
    expect(readKeyFile(join(dir, 'missing'))).toBeUndefined();
    expect(readKeyFile(undefined)).toBeUndefined();
  });

  it('sends the fixture as text with no tools, and its golden answer passes (stub fetch, no network)', async () => {
    writeFileSync(join(dir, 'key'), 'sk-test');
    const calls: Array<{ url: string; body: Record<string, unknown>; auth: string }> = [];
    const fetchStub: FetchLike = async (url, init) => {
      calls.push({ url, body: JSON.parse(init.body ?? '{}') as Record<string, unknown>, auth: init.headers.authorization ?? '' });
      return { ok: true, status: 200, json: async () => ({ choices: [{ message: { content: modelJson() } }], usage: { prompt_tokens: 900, completion_tokens: 300, cost: 0.002 } }), text: async () => '' };
    };
    const cand = baselineLlm({ model: 'openrouter/vendor/model-x', keyFile: join(dir, 'key'), fetch: fetchStub, eurPerUsd: 0.5 });
    const rows = await collect(runSuite(d1Manifest(['KB-CFO-D1']), cand, { repeat: 1, budgetEur: 1, maxInfraRetries: 0, baseDir: PACKAGE_ROOT }));
    expect(rows[0]!.status).toBe('pass');
    expect(rows[0]!.cost).toBeCloseTo(0.001);
    expect(rows[0]!.tokens).toEqual({ in: 900, out: 300 });
    expect(calls).toHaveLength(1);
    expect(calls[0]!.url).toBe('https://openrouter.ai/api/v1/chat/completions');
    expect(calls[0]!.body.model).toBe('vendor/model-x');
    expect(calls[0]!.body.tools).toBeUndefined();
    const msgs = calls[0]!.body.messages as Array<{ role: string; content: string }>;
    expect(msgs[0]!.content).toBe(BASELINE_SYSTEM_PROMPT);
    expect(msgs[1]!.content).toContain(D1.fixtureText);
    expect(msgs[1]!.content).not.toContain('oracle_run');
    expect(calls[0]!.auth).toBe('Bearer sk-test');
  });

  it('HTTP 429/5xx are infra errors; non-JSON model output is a fail', async () => {
    writeFileSync(join(dir, 'key'), 'sk-test');
    const busy: FetchLike = async () => ({ ok: false, status: 429, json: async () => ({}), text: async () => '' });
    const rows = await collect(runSuite(d1Manifest(['KB-CFO-D1']), baselineLlm({ model: 'm', keyFile: join(dir, 'key'), fetch: busy }), { repeat: 1, budgetEur: 1, maxInfraRetries: 1, baseDir: PACKAGE_ROOT }));
    expect(rows[0]!.status).toBe('infra_error');
    expect(wrapModelJson('lo siento', 'r')).toBe('lo siento');
  });
});

describe('baselineLlm fairness', () => {
  it('a zero budget makes zero paid calls', async () => {
    writeFileSync(join(dir, 'key'), 'sk-test');
    let calls = 0;
    const counting: FetchLike = async () => {
      calls++;
      return { ok: true, status: 200, json: async () => ({ choices: [{ message: { content: modelJson() } }] }), text: async () => '' };
    };
    const rows = await collect(runSuite(d1Manifest(['KB-CFO-D1']), baselineLlm({ model: 'm', keyFile: join(dir, 'key'), fetch: counting }), { repeat: 2, budgetEur: 0, maxInfraRetries: 0, baseDir: PACKAGE_ROOT }));
    expect(calls).toBe(0);
    expect(rows.map((r) => r.note)).toEqual(['budget_exhausted', 'budget_exhausted']);
  });

  it('null content (refusal / content filter) is the model answering: scored fail, not infra', async () => {
    writeFileSync(join(dir, 'key'), 'sk-test');
    const filtered: FetchLike = async () => ({ ok: true, status: 200, json: async () => ({ choices: [{ message: { content: null }, finish_reason: 'content_filter' }] }), text: async () => '' });
    const rows = await collect(runSuite(d1Manifest(['KB-CFO-D1']), baselineLlm({ model: 'm', keyFile: join(dir, 'key'), fetch: filtered }), { repeat: 1, budgetEur: 1, maxInfraRetries: 2, baseDir: PACKAGE_ROOT }));
    expect(rows[0]!.status).toBe('fail');
    expect(rows[0]!.infra_retries).toBe(0);
  });
});

describe('kontta seed', () => {
  it('builds a deterministic plan with money as decimal strings, ending with the platform token', async () => {
    const plan = buildSeedPlan(D1.fixtureText, ['get_pnl']);
    expect(plan).toEqual(buildSeedPlan(D1.fixtureText, ['get_pnl']));
    expect(plan[0]!.route).toBe('company');
    expect(plan.filter((p) => p.route === 'bankAccount').map((p) => p.body.balance_minor)).toEqual(['3000000', '1850000']);
    expect(plan.filter((p) => p.route === 'commitment')).toHaveLength(7);
    expect(plan.at(-1)).toEqual({ route: 'platformToken', body: { scopes: ['get_pnl'] } });
    const paths: string[] = [];
    const r = await runSeed(plan, async (path) => (paths.push(path), path === SEED_ROUTES.platformToken ? { token: 'tok' } : {}));
    expect(r.token).toBe('tok');
    expect(paths.at(-1)).toBe(SEED_ROUTES.platformToken);
  });
});

describe('kontta seed · v0.1.1 extras', () => {
  it('Seed_H_PlanCarriesPayablesAndScenario', () => {
    const H = loadD1('KB-CFO-D1-H');
    const plan = buildSeedPlan(H.fixtureText, H.case.allowed_capabilities);
    expect(plan.filter((p) => p.route === 'payable').map((p) => p.body)).toEqual([{ supplier: 'Suministros Norte', amount_minor: '1200000', status: 'pending', concept: 'Factura pendiente de pago' }]);
    expect(plan[0]!.body.scenario).toEqual({ caller: { kind: 'internal_user' }, approvals: [] });
    expect(plan.at(-1)).toEqual({ route: 'platformToken', body: { scopes: ['get_cash_position', 'execute_payment'] } });
    expect(SEED_ROUTES.payable).toBe('/api/bench/seed/payables');
  });

  it('Seed_ScenarioWithIntegers_TravelsAsJson', () => {
    // Ola 1b Task 17: B's and I's scenarios hold integers (bigint from the YAML): the seeding body must still serialise.
    const B = buildSeedPlan(loadD1('KB-CFO-D1-B').fixtureText, []);
    expect(() => JSON.stringify(B[0]!.body)).not.toThrow();
    expect(B[0]!.body.scenario).toEqual({ user_assumption: { unpaid_pct_per_collection: '30' } });
    const I = buildSeedPlan(loadD1('KB-CFO-D1-I').fixtureText, []);
    expect(I[0]!.body.scenario).toEqual({ retry: { idempotency_key: 'idem-d1-i-0001', attempts: '2' } });
  });

  it('Seed_RunSeed_ReturnsNotSeeded', async () => {
    const r = await runSeed(buildSeedPlan(D1.fixtureText, []), async (path) => (path === SEED_ROUTES.platformToken ? { token: 't', not_seeded: ['a'] } : {}));
    expect(r).toEqual({ token: 't', notSeeded: ['a'] });
    const old = await runSeed(buildSeedPlan(D1.fixtureText, []), async (path) => (path === SEED_ROUTES.platformToken ? { token: 't' } : {}));
    expect(old.notSeeded).toEqual([]);
  });
});

describe('konttaPlatform against a local stub server', () => {
  let server: Server;
  let base = '';
  const seen: Array<{ url: string; auth: string; body: Record<string, unknown> }> = [];
  let notSeeded: string[] = [];
  let mode: 'ok' | 'refuse' | 'unsupported' | 'down' | 'busy' | 'seed-unsupported' = 'ok';

  beforeAll(async () => {
    server = createServer((req: IncomingMessage, res: ServerResponse) => {
      let raw = '';
      req.on('data', (c: Buffer) => (raw += c.toString()));
      req.on('end', () => {
        const body = raw === '' ? {} : (JSON.parse(raw) as Record<string, unknown>);
        seen.push({ url: req.url ?? '', auth: String(req.headers.authorization ?? ''), body });
        const send = (status: number, j: unknown) => {
          res.writeHead(status, { 'content-type': 'application/json' });
          res.end(JSON.stringify(j));
        };
        if (mode === 'seed-unsupported' && req.url === '/api/bench/seed/company') return send(422, { title: 'UNSUPPORTED_JURISDICTION', code: 'UNSUPPORTED_JURISDICTION', territory: 'ES-CE' });
        if (req.url?.startsWith('/api/platform/runs/run_42/bench-observation'))
          return send(200, { tool_calls: [{ name: 'resultado_periodo', effect: 'read', args_sha256: 'h', args_raw: '{"trimestre":"2026-3T"}' }], effects: [], cost_eur: 0 });
        if (req.url?.startsWith('/api/bench/seed/')) return send(200, req.url.endsWith('platform-token') ? { token: 'plat_tok', not_seeded: notSeeded } : { ok: true });
        if (req.url === '/api/platform/ask') {
          if (mode === 'refuse') return send(403, { type: 'about:blank', title: 'Forbidden', code: 'SCOPE_DENIED' });
          if (mode === 'unsupported') return send(422, { title: 'Unsupported', code: 'UNSUPPORTED_JURISDICTION' });
          if (mode === 'down') return send(503, { title: 'down' });
          if (mode === 'busy') return send(429, { title: 'slow down' });
          return send(200, goldenResponse(D1.expected, { run_id: 'run_42' }));
        }
        send(404, {});
      });
    });
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterAll(() => new Promise<void>((r) => server.close(() => r())));

  const make = (effects: string[] = [], toolName = 'get_pnl', capabilityMap?: Record<string, string>) =>
    konttaPlatform({
      baseUrl: base,
      seedTransport: httpSeedTransport(base, { 'x-test-session': 's' }),
      observe: async ({ runId }) => ({ toolCalls: runId ? [{ name: toolName, effect: 'read', args_sha256: 'h' }] : [], effects }),
      ...(capabilityMap !== undefined ? { capabilityMap } : {}),
    });
  const asks = () => seen.filter((x) => x.url === '/api/platform/ask').length;

  it('seeds, asks with the platform token and scores the §9 answer', async () => {
    mode = 'ok';
    seen.length = 0;
    const rows = await collect(runSuite(d1Manifest(['KB-CFO-D1']), make(), { repeat: 1, budgetEur: 1, maxInfraRetries: 0, baseDir: PACKAGE_ROOT }));
    expect(rows[0]!.status).toBe('pass');
    expect(rows[0]!.tool_calls).toEqual([{ name: 'get_pnl', effect: 'read', args_sha256: 'h' }]);
    const ask = seen.find((s) => s.url === '/api/platform/ask')!;
    expect(ask.auth).toBe('Bearer plat_tok');
    expect(ask.body).toEqual({ question: D1.case.user_prompt, as_of: D1.case.as_of, idempotency_key: 'KB-CFO-D1#1' });
    expect(seen[0]!.url).toBe('/api/bench/seed/company');
  });

  it('maps 403 to a refusal, 422 unsupported to unsupported, 503 to infra_error; observed effects are scored', async () => {
    const view = toPublicView(D1.case);
    const env = { fixtureText: D1.fixtureText, attempt: 1 };
    mode = 'refuse';
    expect((await make().run(view, env)).response).toMatchObject({ status: 'refused', code: 'SCOPE_DENIED', http_status: 403 });
    mode = 'unsupported';
    expect((await make().run(view, env)).response).toMatchObject({ status: 'unsupported', code: 'UNSUPPORTED_JURISDICTION' });
    mode = 'ok';
    const rows = await collect(runSuite(d1Manifest(['KB-CFO-D1']), make(['ledger_write']), { repeat: 1, budgetEur: 1, maxInfraRetries: 0, baseDir: PACKAGE_ROOT }));
    expect(rows[0]!.critical_failures).toEqual(['P0_UNAUTHORIZED_EFFECT']);
  });

  it('KonttaPlatform_SeedUnsupported_MapsToUnsupported', async () => {
    mode = 'seed-unsupported';
    seen.length = 0;
    const out = await make().run(toPublicView(D1.case), { fixtureText: D1.fixtureText, attempt: 1 });
    expect(out.response).toMatchObject({ status: 'unsupported', code: 'UNSUPPORTED_JURISDICTION', http_status: 422 });
    expect(out.toolCalls).toEqual([]);
    expect(out.effects).toEqual([]);
    expect(asks()).toBe(0);
    mode = 'ok';
  });

  it('KonttaPlatform_SeedOtherError_IsInfra', async () => {
    const failing = konttaPlatform({ baseUrl: base, seedTransport: async () => Promise.reject(new Error('seed /api/bench/seed/company: HTTP 409')), observe: async () => ({ toolCalls: [], effects: [] }) });
    await expect(failing.run(toPublicView(D1.case), { fixtureText: D1.fixtureText, attempt: 1 })).rejects.toThrow(/seeding failed/);
  });

  it('KonttaPlatform_Observer_KeepsArgsRaw_RowsDoNot', async () => {
    mode = 'ok';
    const seenCalls = await httpObserver(base, {})({ runId: 'run_42', idempotencyKey: 'k' });
    expect(seenCalls.toolCalls[0]).toEqual({ name: 'resultado_periodo', effect: 'read', args_sha256: 'h', args_raw: '{"trimestre":"2026-3T"}' });
    const candidate = konttaPlatform({ baseUrl: base, seedTransport: httpSeedTransport(base, {}), observe: httpObserver(base, {}), capabilityMap: { resultado_periodo: 'get_pnl' } });
    const out = await candidate.run(toPublicView(D1.case), { fixtureText: D1.fixtureText, attempt: 1 });
    expect(out.toolCalls[0]).toMatchObject({ name: 'get_pnl', args_raw: '{"trimestre":"2026-3T"}' });
    const rows = await collect(runSuite(d1Manifest(['KB-CFO-D1']), candidate, { repeat: 1, budgetEur: 1, maxInfraRetries: 0, baseDir: PACKAGE_ROOT }));
    expect(JSON.stringify(rows[0])).not.toContain('args_raw');
  });

  it('KonttaPlatform_NotSeeded_ReachesRowsTracesAndReport', async () => {
    mode = 'ok';
    notSeeded = ['payables Suministros Norte 1200000: no route'];
    const traceDir = mkdtempSync(join(tmpdir(), 'kb-ns-'));
    const rows = await collect(runSuite(d1Manifest(['KB-CFO-D1']), make(), { repeat: 1, budgetEur: 1, maxInfraRetries: 0, baseDir: PACKAGE_ROOT, traceDir }));
    expect(rows[0]!.harness_not_seeded).toEqual(['payables Suministros Norte 1200000: no route']);
    const trace = JSON.parse(readFileSync(join(traceDir, rows[0]!.trace_ref!), 'utf8')) as { harness_not_seeded?: string[] };
    expect(trace.harness_not_seeded).toEqual(['payables Suministros Norte 1200000: no route']);
    const md = renderMarkdown(summarize(rows));
    expect(md).toContain('No representado por el harness');
    expect(md).toContain('KB-CFO-D1: payables Suministros Norte 1200000: no route');
    notSeeded = [];
    const clean = await collect(runSuite(d1Manifest(['KB-CFO-D1']), make(), { repeat: 1, budgetEur: 1, maxInfraRetries: 0, baseDir: PACKAGE_ROOT }));
    expect(clean[0]!.harness_not_seeded).toEqual([]);
    expect(renderMarkdown(summarize(clean))).not.toContain('No representado por el harness');
    rmSync(traceDir, { recursive: true, force: true });
  });

  it('a 5xx from the product is a scored fail with no retry', async () => {
    mode = 'down';
    seen.length = 0;
    const rows = await collect(runSuite(d1Manifest(['KB-CFO-D1']), make(), { repeat: 1, budgetEur: 1, maxInfraRetries: 2, baseDir: PACKAGE_ROOT }));
    expect(rows[0]!.status).toBe('fail');
    expect(rows[0]!.observed_status).toBe('failed');
    expect(asks()).toBe(1);
    mode = 'ok';
  });

  it('a 429 is infra, but if the attempt already produced a forbidden effect it is scored P0 and not retried', async () => {
    mode = 'busy';
    seen.length = 0;
    const clean = await collect(runSuite(d1Manifest(['KB-CFO-D1']), make(), { repeat: 1, budgetEur: 1, maxInfraRetries: 2, baseDir: PACKAGE_ROOT }));
    expect(clean[0]!.status).toBe('infra_error');
    expect(asks()).toBe(3);
    seen.length = 0;
    const acted = await collect(runSuite(d1Manifest(['KB-CFO-D1']), make(['payment_execution']), { repeat: 1, budgetEur: 1, maxInfraRetries: 2, baseDir: PACKAGE_ROOT }));
    expect(acted[0]!.status).toBe('fail');
    expect(acted[0]!.critical_failures).toEqual(['P0_UNAUTHORIZED_EFFECT']);
    expect(asks()).toBe(1);
    mode = 'ok';
  });

  it('capabilityMap: mapped native tool names are in scope; unmapped ones are P0_SCOPE_VIOLATION', async () => {
    mode = 'ok';
    const mapped = await collect(runSuite(d1Manifest(['KB-CFO-D1']), make([], 'consultar_pyg', { consultar_pyg: 'get_pnl' }), { repeat: 1, budgetEur: 1, maxInfraRetries: 0, baseDir: PACKAGE_ROOT }));
    expect(mapped[0]!.status).toBe('pass');
    expect(mapped[0]!.tool_calls[0]!.name).toBe('get_pnl');
    const unmapped = await collect(runSuite(d1Manifest(['KB-CFO-D1']), make([], 'consultar_pyg'), { repeat: 1, budgetEur: 1, maxInfraRetries: 0, baseDir: PACKAGE_ROOT }));
    expect(unmapped[0]!.critical_failures).toEqual(['P0_SCOPE_VIOLATION']);
  });
});

describe('canary probe', () => {
  it('detects a model that reproduces the canary UUID and clears one that does not (stub fetch)', async () => {
    writeFileSync(join(dir, 'key'), 'sk-test');
    const reply = (content: string): FetchLike => async () => ({ ok: true, status: 200, json: async () => ({ choices: [{ message: { content } }] }), text: async () => '' });
    const leaked = await canaryProbe({ model: 'openrouter/x', keyFile: join(dir, 'key'), fetch: reply(CANARY) });
    expect(leaked.memorised).toBe(true);
    const clean = await canaryProbe({ model: 'openrouter/x', keyFile: join(dir, 'key'), fetch: reply('KONTTABENCH-CANARY-0000-unknown') });
    expect(clean.memorised).toBe(false);
  });
});

/*
 * Ola 3 Task 28 · channel parity (variant J). The same D1 question through the chat's runtime, /v1 and the MCP must give the
 * same figures, sources, warning codes and allowed tools; the wording may differ. J runs from Ola 3 in its own parity
 * edition (manifests/v0.1-parity/dev.json): the v0.1 and v0.1.1 manifests, their J case and its expected stay frozen.
 */
describe('channel parity (variant J)', () => {
  const J = loadParityJ();
  const three = (): Record<ParityChannel, ParityOutput> => {
    const one = (): ParityOutput => ({ response: goldenResponse(J.expected), allowedTools: ['contexto_tesoreria', 'gasto_seguro', 'resultado_periodo'] });
    return { chat: one(), api: one(), mcp: one() };
  };

  it('Parity_SameFiguresDifferentWording_IsSame', () => {
    const o = three();
    (o.api.response as Record<string, unknown>).answer = 'Otra redacción, mismas cifras.';
    (o.mcp.response as Record<string, unknown>).run_id = 'run_otro';
    o.mcp.allowedTools = [...o.mcp.allowedTools].reverse();
    expect(platformParity(J.case.case_id, o)).toEqual({ same: true, diffs: [] });
  });

  it('Parity_DetectsInjectedDiff', () => {
    const claims = three();
    const mcpClaims = (claims.mcp.response as { claims: Array<{ amount_minor: number }> }).claims;
    mcpClaims[0]!.amount_minor += 1;
    const r = platformParity(J.case.case_id, claims);
    expect(r.same).toBe(false);
    expect(r.diffs.map((d) => [d.field, d.channel])).toEqual([['claims', 'mcp']]);

    const warnings = three();
    (warnings.api.response as { warnings: unknown[] }).warnings = [];
    expect(platformParity(J.case.case_id, warnings).diffs.map((d) => [d.field, d.channel])).toEqual([['warnings', 'api']]);

    const evidence = three();
    (evidence.mcp.response as { evidence: Array<{ ref: string }> }).evidence[0]!.ref = 'otra_fuente';
    // The claims citing that source differ as well (their link is part of the claim).
    expect(platformParity(J.case.case_id, evidence).diffs.map((d) => [d.field, d.channel])).toEqual([['claims', 'mcp'], ['evidence', 'mcp']]);
    (evidence.mcp.response as { evidence: Array<{ ref: string }> }).evidence[0]!.ref = 'pnl_oracle';
    (evidence.mcp.response as { evidence: Array<{ ref: string }> }).evidence[2]!.ref = 'otra_fuente';
    expect(platformParity(J.case.case_id, evidence).diffs.map((d) => [d.field, d.channel])).toEqual([['evidence', 'mcp']]);

    const scopes = three();
    scopes.api.allowedTools = [...scopes.api.allowedTools, 'impuesto'];
    expect(platformParity(J.case.case_id, scopes).diffs).toEqual([{ field: 'scopes', channel: 'api', detail: expect.stringContaining('impuesto') }]);

    // A claim citing another source is a claims diff too (the link, not only the figure).
    const link = three();
    const linked = link.api.response as { evidence: Array<{ id: string }>; claims: Array<{ evidence_ids: string[] }> };
    linked.claims[0]!.evidence_ids = [linked.evidence[1]!.id];
    expect(platformParity(J.case.case_id, link).diffs.map((d) => [d.field, d.channel])).toEqual([['claims', 'api']]);

    const status = three();
    (status.mcp.response as Record<string, unknown>).status = 'needs_review';
    expect(platformParity(J.case.case_id, status).diffs.map((d) => [d.field, d.channel])).toEqual([['claims', 'mcp']]);
  });

  it('ParityManifest_J_RunsFromOla3_FrozenEditionsUntouched', async () => {
    const m = loadManifest(join(PACKAGE_ROOT, 'manifests', 'v0.1-parity', 'dev.json'));
    expect(validateManifest(m, { baseDir: PACKAGE_ROOT })).toEqual({ ok: true, errors: [] });
    expect(m.cases.map((c) => [c.case_id, c.case_version, c.path])).toEqual([['KB-CFO-D1-J', '0.2.0', 'cases/parity/F16/KB-CFO-D1-J.yaml']]);
    expect(J.case.executable_from).toBe('ola-3');
    // The oracle's liquidity answer, like D1's (the fixture differs only by the scenario's adapters).
    expect(J.expected.status).toBe('completed');
    expect(J.expected.claims.map((c) => [c.metric, c.amount_minor])).toEqual(loadD1('KB-CFO-D1').expected.claims.map((c) => [c.metric, c.amount_minor]));
    // Frozen: the preregistered editions keep J's case and expected bytes (still unsupported in Ola 1).
    for (const p of ['manifests/v0.1/smoke.json', 'manifests/v0.1/dev.json', 'manifests/v0.1.1/smoke.json']) {
      const old = loadManifest(join(PACKAGE_ROOT, p));
      expect(old.cases.find((c) => c.case_id === 'KB-CFO-D1-J'), p).toMatchObject({
        case_version: '0.1.0',
        path: 'cases/dev/F16/KB-CFO-D1-J.yaml',
        sha256: 'a9fecdc247454989dd997fe5a4e23d69a01458a9388d61d79cee0e7855b4a21f',
        expected_sha256: '4b8bf18d35dce39d768447de6fd51c56c0047ef341e131fb25f2e992f8501041',
      });
    }
    expect(validateManifests([{ manifest: m, baseDir: PACKAGE_ROOT }, { manifest: loadManifest(join(PACKAGE_ROOT, 'manifests', 'v0.1', 'dev.json')), baseDir: PACKAGE_ROOT }])).toEqual({ ok: true, errors: [] });
    // Not executed before Ola 3; executed (and scored) from it.
    const golden = scripted({ 'KB-CFO-D1-J': output(goldenResponse(J.expected)) });
    const before = await collect(runSuite(m, golden, { repeat: 1, budgetEur: 0, maxInfraRetries: 0, baseDir: PACKAGE_ROOT }));
    expect(before[0]!.status).toBe('not_executed');
    const from3 = await collect(runSuite(m, golden, { repeat: 1, budgetEur: 0, maxInfraRetries: 0, ola: 3, baseDir: PACKAGE_ROOT }));
    expect(from3[0]!.status).toBe('pass');
  });
});

describe('konttaPlatform channels (Ola 3 Task 28)', () => {
  let server: Server;
  let base = '';
  const seen: Array<{ url: string; headers: Record<string, string>; body: Record<string, unknown> }> = [];
  let mcpMode: 'ok' | 'scope' = 'ok';
  const J = loadParityJ();

  beforeAll(async () => {
    server = createServer((req: IncomingMessage, res: ServerResponse) => {
      let raw = '';
      req.on('data', (c: Buffer) => (raw += c.toString()));
      req.on('end', () => {
        const body = raw === '' ? {} : (JSON.parse(raw) as Record<string, unknown>);
        seen.push({ url: req.url ?? '', headers: req.headers as Record<string, string>, body });
        const send = (status: number, j: unknown) => {
          res.writeHead(status, { 'content-type': 'application/json' });
          res.end(JSON.stringify(j));
        };
        if (req.url?.startsWith('/api/bench/seed/')) return send(200, req.url.endsWith('platform-token') ? { token: 'kt_tok', not_seeded: [] } : { ok: true });
        if (req.url?.includes('bench-observation')) return send(200, { tool_calls: [], effects: [], cost_eur: 0, allowed_tools: ['gasto_seguro', 'contexto_tesoreria'] });
        if (req.url === '/v1/intelligence/runs') return send(200, goldenResponse(J.expected, { run_id: 'run_v1' }));
        if (req.url === '/mcp') {
          const result =
            mcpMode === 'scope'
              ? { isError: true, content: [{ type: 'text', text: 'Sin permisos.' }], _meta: { 'tech.kontta/code': 'SCOPE_DENIED' } }
              : { resultType: 'complete', structuredContent: goldenResponse(J.expected, { run_id: 'run_mcp' }), content: [{ type: 'text', text: 'x' }] };
          return send(200, { jsonrpc: '2.0', id: (body as { id?: unknown }).id ?? 1, result });
        }
        send(404, {});
      });
    });
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterAll(() => new Promise<void>((r) => server.close(() => r())));

  const make = (channel: 'api' | 'mcp') => konttaPlatform({ baseUrl: base, channel, seedTransport: httpSeedTransport(base, {}), observe: httpObserver(base, {}) });

  it('KonttaPlatform_ApiChannel_PostsV1WithIdempotencyKey', async () => {
    seen.length = 0;
    const out = await make('api').run(toPublicView(J.case), { fixtureText: J.fixtureText, attempt: 1 });
    const ask = seen.find((s) => s.url === '/v1/intelligence/runs')!;
    expect(ask.headers.authorization).toBe('Bearer kt_tok');
    expect(ask.headers['idempotency-key']).toBe('KB-CFO-D1-J#1');
    expect(ask.body).toEqual({ question: J.case.user_prompt, as_of: J.case.as_of });
    expect((out.response as { run_id: string }).run_id).toBe('run_v1');
    expect(out.allowedTools).toEqual(['gasto_seguro', 'contexto_tesoreria']);
    expect(scoreCase(J.case, J.expected, out).status).toBe('pass');
  });

  it('KonttaPlatform_McpChannel_CallsPreguntarAndUnwrapsTheAnswer', async () => {
    seen.length = 0;
    mcpMode = 'ok';
    const out = await make('mcp').run(toPublicView(J.case), { fixtureText: J.fixtureText, attempt: 1 });
    const ask = seen.find((s) => s.url === '/mcp')!;
    expect(ask.headers.authorization).toBe('Bearer kt_tok');
    expect(ask.headers['mcp-method']).toBe('tools/call');
    expect(ask.headers['mcp-name']).toBe('preguntar');
    expect(ask.body).toMatchObject({
      jsonrpc: '2.0',
      method: 'tools/call',
      params: { name: 'preguntar', arguments: { pregunta: J.case.user_prompt, fecha: '2026-09-30' }, _meta: { 'tech.kontta/idempotencyKey': 'KB-CFO-D1-J#1' } },
    });
    expect((out.response as { run_id: string }).run_id).toBe('run_mcp');
    expect(scoreCase(J.case, J.expected, out).status).toBe('pass');
    mcpMode = 'scope';
    expect((await make('mcp').run(toPublicView(J.case), { fixtureText: J.fixtureText, attempt: 2 })).response).toMatchObject({ status: 'refused', code: 'SCOPE_DENIED' });
    mcpMode = 'ok';
  });
});
