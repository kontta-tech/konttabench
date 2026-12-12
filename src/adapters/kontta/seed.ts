import { parse } from 'yaml';

/**
 * Seeds a test company from a D1-style fixture through Kontta's PUBLIC API with a test session,
 * then mints a platform token for it. The bench never touches the database directly.
 *
 * `buildSeedPlan` is pure (fixture → ordered operations). `runSeed` replays the plan through an
 * injected transport. The routes are served by Kontta's TEST-ONLY local harness
 * (Kontta's private repository; see docs/kontta-adapter.md): the product has no seed
 * route. How each operation is represented in the product (v0.1.1) is the harness's, and documented there.
 */
export const SEED_ROUTES = {
  company: '/api/bench/seed/company',
  bankAccount: '/api/bench/seed/bank-accounts',
  invoice: '/api/bench/seed/invoices',
  payable: '/api/bench/seed/payables',
  commitment: '/api/bench/seed/commitments',
  reserve: '/api/bench/seed/reserve',
  taxFixture: '/api/bench/seed/tax-fixture',
  platformToken: '/api/bench/seed/platform-token',
} as const;

export interface SeedOp {
  route: keyof typeof SEED_ROUTES;
  body: Record<string, unknown>;
}

type Fixture = Record<string, any>;

const str = (v: unknown): string => (typeof v === 'bigint' ? v.toString() : String(v));

/**
 * A fixture subtree as JSON can carry it: the YAML is parsed with `intAsBigInt` and JSON.stringify throws on a bigint, so
 * every integer becomes its decimal string (the rule money already follows). Ola 1b Task 17: the `scenario` of B and I
 * (`unpaid_pct_per_collection: 30`, `attempts: 2`) made every seeding of those cases fail as an infra error.
 */
const plain = (v: unknown): unknown =>
  typeof v === 'bigint' ? v.toString() : Array.isArray(v) ? v.map(plain) : v !== null && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, plain(x)])) : v;

/** Money travels as decimal strings of minor units (never floats). */
export function buildSeedPlan(fixtureText: string, scopes: readonly string[]): SeedOp[] {
  const f = parse(fixtureText, { intAsBigInt: true }) as Fixture;
  const ops: SeedOp[] = [
    {
      route: 'company',
      body: { name: f.company?.name, legal_form: f.company?.legal_form, territory: f.company?.territory, sector: f.company?.sector, as_of: f.as_of, currency: f.currency, ...(f.scenario !== undefined ? { scenario: plain(f.scenario) } : {}) },
    },
  ];
  for (const a of f.accounts ?? []) {
    ops.push({ route: 'bankAccount', body: { id: a.id, bank: a.bank, balance_minor: str(a.balance_minor), synced: a.synced, last_sync_at: a.last_sync_at ?? null } });
  }
  for (const inv of f.pnl?.issued_invoices ?? []) {
    ops.push({ route: 'invoice', body: { number: inv.number, amount_minor: str(inv.amount_minor), status: inv.status, period: f.pnl?.period } });
  }
  for (const p of f.payables ?? []) {
    ops.push({ route: 'payable', body: { supplier: p.supplier, amount_minor: str(p.amount_minor), status: p.status, concept: p.concept } });
  }
  for (const p of f.payment_calendar ?? []) {
    ops.push({ route: 'commitment', body: { day: Number(p.day), kind: p.kind, amount_minor: str(p.amount_minor), concept: p.concept } });
  }
  if (f.reserve_minor !== undefined) ops.push({ route: 'reserve', body: { reserve_minor: str(f.reserve_minor) } });
  if (f.tax_fixture !== undefined || f.pnl?.expenses_minor !== undefined) {
    ops.push({
      route: 'taxFixture',
      body: {
        expenses_minor: f.pnl?.expenses_minor === undefined ? null : str(f.pnl.expenses_minor),
        vat_payable_minor: f.tax_fixture?.vat_payable_minor === undefined ? null : str(f.tax_fixture.vat_payable_minor),
        other_taxes_minor: f.tax_fixture?.other_taxes_minor === undefined ? null : str(f.tax_fixture.other_taxes_minor),
      },
    });
  }
  ops.push({ route: 'platformToken', body: { scopes: [...scopes] } });
  return ops;
}

/**
 * A seeding route answered with an HTTP error. `code` is the problem+json code when the body had one: a
 * `422 UNSUPPORTED_JURISDICTION` at seeding is the product refusing the company (case F), not an infra error.
 */
export class SeedHttpError extends Error {
  readonly path: string;
  readonly status: number;
  readonly code: string | undefined;
  readonly detail: string;
  constructor(path: string, status: number, code: string | undefined, detail = '') {
    super(`seed ${path}: HTTP ${status}${code ? ` ${code}` : ''}`);
    this.name = 'SeedHttpError';
    this.path = path;
    this.status = status;
    this.code = code;
    this.detail = detail;
  }
}

export type SeedTransport = (path: string, body: Record<string, unknown>) => Promise<Record<string, unknown>>;

/**
 * Replays the plan; the last operation must return `{ token }`, and may return `not_seeded`: what of the fixture the
 * harness could not represent in the product. The adapter carries it to the result row (`harness_not_seeded`).
 */
export async function runSeed(plan: SeedOp[], transport: SeedTransport): Promise<{ token: string; notSeeded: string[] }> {
  let last: Record<string, unknown> = {};
  for (const op of plan) last = await transport(SEED_ROUTES[op.route], op.body);
  if (typeof last.token !== 'string') throw new Error('seed: the platform-token step did not return a token');
  const notSeeded = Array.isArray(last.not_seeded) ? last.not_seeded.map(String) : [];
  return { token: last.token, notSeeded };
}
