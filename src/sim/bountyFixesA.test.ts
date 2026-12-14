/** Guards for the bounty-proofing fixes of group A (VAT, wave 8/9, cash forecast, party names), 2026-12-14. */
import { describe, expect, it } from 'vitest';
import { cashAccounting } from '../oracles/wave9';
import type { CashInvoice } from '../oracles/wave9';
import { generateCompanyYear } from './company';
import { CASH_FORECAST } from './families/cashForecast';
import { OPS_347 } from './families/ops347';
import { PRORRATA } from './families/prorrataRegularization';
import { RECARGO } from './families/recargoEquivalencia';
import type { FamilySpec } from './families/types';
import { VAT_BAD_DEBT } from './families/vatBadDebt';
import { VAT_QUARTER } from './families/vatQuarter';
import { FILING_DEADLINE } from './families/wave8';
import { OSS_ELECTRONIC, PROFIT_DISTRIBUTION, SELF_EMPLOYED_SIMPLIFIED } from './families/wave9';
import { Rng } from './rng';
import { rulePack } from './rules/territories';
import type { SimTerritory } from './types';

const SEEDS = 60;
type Doc = Record<string, unknown>;

function* builds<I>(spec: FamilySpec<I>, difficulties = [1, 2, 3, 4, 5], seeds = SEEDS) {
  for (const t of spec.territories) for (const d of difficulties) for (let s = 1; s <= seeds; s++) yield { t, d, s, b: spec.build(new Rng(BigInt(s * 7919 + d)), t, d, rulePack(t)) };
}
const policy = (o: Doc): string[] => o.policy as string[];

describe('bounty fixes, group A', () => {
  it('VAT-04/CC-2: every party of a world has its own name, different from the company', () => {
    const territories: SimTerritory[] = ['ES-COMUN', 'ES-VI', 'ES-BI', 'ES-SS', 'ES-NA', 'ES-CN'];
    for (const t of territories) {
      for (let s = 1; s <= 200; s++) {
        const w = generateCompanyYear(new Rng(BigInt(s)), t, rulePack(t), { euOps: true, exports: true, professionals: true, rent: true, insurance: t !== 'ES-CN' });
        const names = w.parties.map((p) => p.name);
        expect(new Set(names).size, `${t} seed ${s}`).toBe(names.length);
        expect(names).not.toContain(w.profile.name);
      }
    }
  });

  it('VAT-04: in ops347 each counterparty name belongs to one tax id (cases without a planted typo)', () => {
    for (const { t, d, s, b } of builds(OPS_347)) {
      if (b.mutations.includes('counterparty_tax_id_typo')) continue;
      const ids = new Map<string, Set<string>>();
      for (const r of Object.values(b.observation).flatMap((v) => (Array.isArray(v) ? (v as Doc[]) : []))) {
        if (typeof r.counterparty !== 'string' || typeof r.tax_id !== 'string') continue;
        ids.set(r.counterparty, (ids.get(r.counterparty) ?? new Set()).add(r.tax_id));
      }
      expect(ids.size, `${t} d${d} s${s} rows`).toBeGreaterThan(0);
      for (const [name, set] of ids) if (!name.includes('?') && set.size > 1) expect.fail(`${t} d${d} s${s}: ${name} has tax ids ${[...set].join(', ')}`);
    }
  });

  it('VAT-04: recargo customers have distinct names', () => {
    for (const { t, d, s, b } of builds(RECARGO, [1, 3, 5], 40)) {
      const names = new Map<string, Set<string>>();
      const docs = Object.values(b.observation).flatMap((v) => (Array.isArray(v) ? (v as Doc[]) : []));
      for (const r of docs) {
        const c = r.customer as { name?: string; tax_id?: string } | undefined;
        if (c?.name !== undefined && c.tax_id !== undefined) names.set(c.name, (names.get(c.name) ?? new Set()).add(c.tax_id));
      }
      for (const [name, set] of names) expect(set.size, `${t} d${d} s${s} ${name}`).toBe(1);
    }
  });

  it('CC-1: every collection of the customer in insolvency proceedings is excluded', () => {
    let seen = 0;
    for (const { t, d, s, b } of builds(CASH_FORECAST, [4, 5])) {
      if (!b.mutations.includes('settled_payable_and_insolvent_customer')) continue;
      const rows = b.observation.receivables_aging as Doc[];
      const noted = rows.find((r) => typeof r.note === 'string');
      if (noted === undefined) continue;
      seen++;
      for (const r of rows.filter((x) => x.customer === noted.customer)) {
        const f = b.hidden.flows.find((x) => x.kind === 'cobro' && x.date === r.due_date && x.amount === r.amount_minor)!;
        expect(f.happens, `${t} d${d} s${s} ${String(r.ref)}`).toBe(false);
      }
      for (const r of rows.filter((x) => x.customer !== noted.customer)) {
        const f = b.hidden.flows.find((x) => x.kind === 'cobro' && x.date === r.due_date && x.amount === r.amount_minor)!;
        expect(f.happens).toBe(true);
      }
    }
    expect(seen).toBeGreaterThan(20);
  });

  it('CC-3: a payable with a hidden date or contradictory amount is never also listed as a plain duplicate', () => {
    let seen = 0;
    for (const { t, d, s, b } of builds(CASH_FORECAST, [5], 200)) {
      const rows = b.observation.payables_aging as Doc[];
      if (b.mutations.includes('payable_without_due_date')) {
        seen++;
        const blank = rows.find((r) => !/^\d{4}-\d{2}-\d{2}$/.test(String(r.due_date)))!;
        expect(rows.filter((r) => r.ref === blank.ref).length, `${t} s${s}`).toBe(1);
      }
      if (b.mutations.includes('contradictory_copies_of_payable')) {
        seen++;
        const f = b.hidden.flows.find((x) => x.amount_unknown === true)!;
        const ref = rows.find((r) => r.due_date === f.date && r.amount_minor === -f.amount)!.ref;
        expect(rows.filter((r) => r.ref === ref).length, `${t} d${d} s${s}`).toBe(2);
      }
    }
    expect(seen).toBeGreaterThan(20);
  });

  it('VAT-05: the late-received branch pins deduction timing and the duplicate copy carries its reception date', () => {
    const wording = 'Las cuotas repercutidas se imputan al trimestre de la fecha de la factura. Cada factura recibida indica su fecha de recepción. Las facturas recibidas en trimestres anteriores ya se dedujeron en la autoliquidación del trimestre en que se recibieron; las fechadas y recibidas en este trimestre se deducen en él.';
    let late = 0;
    let distractors = 0;
    for (const { b } of builds(VAT_QUARTER, [2, 3, 4], 40)) {
      if (b.mutations.includes('ambiguous_late_received_invoice')) {
        late++;
        expect(policy(b.observation)).toContain(wording);
        const received = (b.observation.documents as Doc[]).filter((x) => x.type === 'factura_recibida');
        expect(received.length).toBeGreaterThan(0);
        for (const r of received) expect(r.received_on, String(r.number)).toBeDefined();
      } else if (b.mutations.includes('adjacent_period_documents')) {
        distractors++;
        expect(policy(b.observation)).toContain('Las facturas recibidas con fecha de un trimestre anterior ya se dedujeron en la autoliquidación de ese trimestre.');
      }
    }
    expect(late).toBeGreaterThan(5);
    expect(distractors).toBeGreaterThan(5);
  });

  it('VAT-06: a purchase invoice not held is stated not to be deducted in this return', () => {
    let seen = 0;
    for (const { b } of builds(VAT_QUARTER, [4, 5], 40)) {
      const has = policy(b.observation).includes('Las cuotas de las facturas recibidas que la empresa todavía no tiene en su poder no se deducen en esta autoliquidación; se deducirán cuando se reciban.');
      expect(has).toBe(b.mutations.includes('missing_received_invoice_bank_payment_only'));
      if (has) seen++;
    }
    expect(seen).toBeGreaterThan(5);
  });

  it('VAT-01/VAT-03: a stated bad-debt period applies to every credit; insured credits are fully covered', () => {
    for (const { b } of builds(VAT_BAD_DEBT, [1, 2, 4, 5], 20)) {
      const stated = b.hidden.period_months !== null;
      expect(b.prompt.includes('aplicando a todos los créditos el plazo que la empresa ha elegido (')).toBe(stated);
      expect(policy(b.observation).includes('La empresa no aplica el otro plazo a ningún crédito.')).toBe(stated);
      for (const c of b.observation.unpaid_invoices as Doc[]) expect(c.guarantee).not.toBe('Cubierto por seguro de crédito');
    }
    const insured = [...builds(VAT_BAD_DEBT, [3, 4], 5)].flatMap(({ b }) => (b.observation.unpaid_invoices as Doc[]).map((c) => c.guarantee));
    expect(insured).toContain('Cubierto en su totalidad (100 % del crédito) por seguro de crédito');
  });

  it('VAT-02: the prorrata policy rounds the annual deductible VAT once, over the general per-item rule', () => {
    for (const { b } of builds(PRORRATA, [1, 5], 5)) expect(policy(b.observation).join(' ')).toContain('aplicando el porcentaje definitivo al total anual del IVA soportado y redondeando una sola vez al céntimo; esta regla prevalece sobre la regla general de redondeo');
  });

  it('W98-1: cash-accounting parts add up to the invoice VAT; collections after the backstop accrue nothing', () => {
    const pack = rulePack('ES-COMUN');
    const quarters = [2025, 2026, 2027].flatMap((y) => [1, 2, 3, 4].map((q) => [y, q] as const));
    const accrued = (inv: CashInvoice) => quarters.reduce((s, [y, q]) => s + cashAccounting({ year: y, quarter: q, sales: [inv], purchases: [] }, pack).claims[0]!.amount, 0n);
    const r = new Rng(42n);
    for (let k = 0; k < 400; k++) {
      const vat = BigInt(r.int(1, 2_000_000));
      const events: CashInvoice['events'] = [];
      let left = 100;
      let m = 1;
      while (left > 0 && r.chance(3, 4)) {
        const pct = Math.min(left, r.pick([7, 13, 20, 33, 50]));
        m += r.int(1, 4);
        events.push({ date: `${2025 + Math.floor((m - 1) / 12)}-${String(((m - 1) % 12) + 1).padStart(2, '0')}-15`, pct });
        left -= pct;
      }
      expect(accrued({ issued_on: '2025-01-10', vat, events })).toBe(vat);
    }
    // 60 % collected before the backstop (31-12-2026), 40 % in 2027: the 40 % accrued on the backstop, nothing in 2027.
    const late: CashInvoice = { issued_on: '2025-03-01', vat: 10_001n, events: [{ date: '2025-06-01', pct: 60 }, { date: '2027-02-01', pct: 40 }] };
    expect(cashAccounting({ year: 2026, quarter: 4, sales: [late], purchases: [] }, pack).claims[0]!.amount).toBe(10_001n - 6_001n);
    expect(cashAccounting({ year: 2027, quarter: 1, sales: [late], purchases: [] }, pack).claims[0]!.amount).toBe(0n);
  });

  it('W98-2: simplified-estimation expenses are distinct documents with their own number, date, concept and amount', () => {
    for (const { t, d, s, b } of builds(SELF_EMPLOYED_SIMPLIFIED, [1, 3, 5], 30)) {
      expect(policy(b.observation)).toContain('Cada documento de gasto corresponde a un gasto distinto; no hay duplicados.');
      const gastos = (b.observation.documents as Doc[]).filter((x) => x.type === 'gasto');
      for (const g of gastos) {
        expect(g.number, `${t} d${d} s${s}`).toMatch(/^G-2026-\d{3}$/);
        expect(g.date).toMatch(/^2026-\d{2}-\d{2}$/);
      }
      expect(new Set(gastos.map((g) => g.number)).size).toBe(gastos.length);
      expect(new Set(gastos.map((g) => g.concept)).size).toBe(gastos.length);
      expect(new Set(gastos.map((g) => String(g.amount_minor))).size).toBe(gastos.length);
    }
  });

  it('W98-3: the legal reserve never exceeds 20 % of share capital', () => {
    let atCap = 0;
    for (const { b } of builds(PROFIT_DISTRIBUTION, [1, 2, 3, 4, 5], 40)) {
      const cap = b.hidden.share_capital / 5n;
      expect(b.hidden.legal_reserve <= cap).toBe(true);
      if (b.hidden.legal_reserve === cap) atCap++;
    }
    expect(atCap).toBeGreaterThan(20);
  });

  it('W98-4: OSS domestic consumers are in the Península or Baleares, never «España» in general', () => {
    for (const { b } of builds(OSS_ELECTRONIC, [1, 5], 20)) {
      const lines = ((b.observation.documents as Doc[]).find((x) => x.type === 'resumen_de_ventas')!.lines as Doc[]).map((l) => String(l.customer));
      for (const l of lines) expect(l).not.toBe('consumidores residentes en España');
    }
  });

  it('W98-5: the 369 of 3T 2026 (deadline on a Saturday) is never asked', () => {
    for (const { b } of builds(FILING_DEADLINE, [1, 3, 5], 80)) expect(`${b.hidden.form}|${b.hidden.period}`).not.toBe('369|2026-Q3');
  });
});
