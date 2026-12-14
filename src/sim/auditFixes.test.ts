/** Guards for the fixes of the independent audit of 2026-12-12. */
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { vatBadDebt } from '../oracles/vatBadDebt';
import type { Workspace } from '../env/workspace';
import { datesAfter } from './docDates';
import type { GeneratedInstance } from './generate';
import { RESEARCH_BANK } from './rules/research';
import { rulePack } from './rules/territories';
import { generateHiddenSet, generatePublicSet } from './sets';

const PUBLIC = generatePublicSet();
const HIDDEN = generateHiddenSet({ beaconRound: 7, randomnessHex: 'f'.repeat(64), salt: Buffer.from('audit-fix-guards-salt-0001') });
const ALL: GeneratedInstance[] = [...PUBLIC, ...HIDDEN];
const fixture = (g: GeneratedInstance) => parse(g.fixtureText) as Record<string, unknown>;

/** Every document body in a case: fixture documents, other fixture arrays and environment workspace documents. */
function documentsOf(g: GeneratedInstance): Array<Record<string, unknown>> {
  const out: Array<Record<string, unknown>> = [];
  const walk = (v: unknown) => {
    if (Array.isArray(v)) v.forEach(walk);
    else if (v !== null && typeof v === 'object') {
      out.push(v as Record<string, unknown>);
      Object.values(v).forEach(walk);
    }
  };
  walk(fixture(g));
  if (g.envText !== undefined) walk((JSON.parse(g.envText) as Workspace).documents.map((d) => d.body));
  return out;
}

describe('audit fixes', () => {
  it('D5: professional and rent withholding only on invoices of natural persons (personal NIF), never of companies', () => {
    let withheld = 0;
    for (const g of ALL) {
      for (const d of documentsOf(g)) {
        if (d.irpf_withholding === undefined) continue;
        withheld++;
        const cp = d.counterparty as { name: string; tax_id: string };
        expect(cp.tax_id, `${g.case_id}`).toMatch(/^\d{8}[A-Z]$/);
        expect(cp.name, `${g.case_id}`).toContain('persona física');
      }
    }
    expect(withheld).toBeGreaterThan(100);
  });

  it('D1: every prompt with money claims states the rounding granularity', () => {
    for (const g of PUBLIC) if (g.expected.claims.length > 0 || g.expected.ambiguity !== undefined) expect(g.case.user_prompt, g.case_id).toContain('Redondeo:');
  });

  it('D2: choosing the bad-debt period credit by credit is an accepted reading', () => {
    const credit = (id: string, accrual: string) => ({ id, accrual, base: 100_000n, vat: 21_000n, paid: 0n, buyer: 'business' as const, claimed: true, public_certificate: false, secured: false, bank_guaranteed_or_insured: false, related: false });
    // As of 2026-11-15: A (accrued 2026-04-01) is only in its six-month window, B (2025-09-01) only in its one-year window.
    const r = vatBadDebt({ as_of: '2026-11-15', period_months: null, credits: [credit('A', '2026-04-01'), credit('B', '2025-09-01')] }, rulePack('ES-COMUN'));
    const amounts = Object.fromEntries(r.ambiguity!.interpretations.map((i) => [i.id, i.claims[0]!.amount]));
    // Six months for all = one year for all = 210 € (deduplicated); credit by credit = 420 €.
    expect(amounts).toEqual({ six_months: 21_000n, per_credit: 42_000n });
  });

  it('D3: VAT research questions only in the common territory; Navarra questions cite the Navarra law', () => {
    for (const item of RESEARCH_BANK) if (item.citation.startsWith('LIVA:')) expect(item.territories).toEqual(['ES-COMUN']);
    for (const g of PUBLIC.filter((x) => x.generator === 'normative_research')) {
      expect(['ES-COMUN', 'ES-VI', 'ES-BI', 'ES-SS', 'ES-NA', 'ES-CN']).toContain(g.territory);
      if (g.territory === 'ES-NA') expect(g.expected.answers![0]!.value).toMatch(/^LFIS:/);
      // Foral wave (2026-12-13): the Basque territories cite their own norms, never LIVA, LIS or the State RIRPF.
      if (g.territory === 'ES-VI' || g.territory === 'ES-BI' || g.territory === 'ES-SS') expect(g.expected.answers![0]!.value).toMatch(new RegExp(`^(IVA|NFIS|RIRPF)-${g.territory.slice(3)}:`));
    }
  });

  it('D4, D6, D7: the 130 book figures, the lease proration and the minimum-day tie-break are stated', () => {
    for (const g of PUBLIC) {
      if (g.generator === 'self_employed_130' && (g.territory === 'ES-COMUN' || g.territory === 'ES-CN')) expect(g.fixtureText, g.case_id).toContain('difícil justificación');
      if (g.generator === 'lease_accounting') expect(g.fixtureText, g.case_id).toContain('sin prorrateo por días');
      if (g.generator === 'cash_forecast') expect(g.case.user_prompt, g.case_id).toContain('el primer día en que se alcanza');
    }
  });

  it('D8: no document is dated after the case as_of (fixtures and workspaces, public and hidden)', () => {
    for (const g of ALL) {
      const asOf = g.case.as_of.slice(0, 10);
      expect(datesAfter(fixture(g).documents, asOf), g.case_id).toEqual([]);
      if (g.envText !== undefined) {
        const late = (JSON.parse(g.envText) as Workspace).documents.filter((d) => d.date !== undefined && d.date > asOf).map((d) => `${d.id}=${d.date}`);
        expect(late, g.case_id).toEqual([]);
      }
    }
  });

  it('D9: OSS year-to-date figures add up in the first quarter; the payroll policy does not deny pay in kind', () => {
    for (const g of PUBLIC) {
      const f = fixture(g);
      if (g.generator === 'oss_electronic_services' && g.case.tax_period?.endsWith('Q1')) {
        const docs = f.documents as Array<Record<string, unknown>>;
        const ytd = docs.find((d) => d.type === 'ventas_intracomunitarias_a_consumidores' && d.year === 2026)!;
        const lines = (docs.find((d) => d.type === 'resumen_de_ventas')!.lines as Array<{ customer: string; base_minor: number }>).filter((l) => !l.customer.includes('Península o Baleares'));
        expect(BigInt(String(ytd.total_without_vat_minor))).toBe(lines.reduce((s, l) => s + BigInt(l.base_minor), 0n));
      }
      if (g.generator === 'payroll_withholding') expect(g.fixtureText, g.case_id).not.toContain('ni en especie');
    }
  });
});
