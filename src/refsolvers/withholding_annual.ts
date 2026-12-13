/**
 * Independent solver: annual summary of withholdings on employment, professional and rent income.
 * Own reading: the obligation to withhold arises when the income is paid (state RIRPF art. 78.1; Gipuzkoa DF
 * 33/2014 art. 97.1; Navarra DF 174/1999 art. 68.1; Álava DF 40/2014 art. 81.1; Bizkaia DF 47/2014 art. 85.1;
 * Canarias applies the state IRPF), so the annual summary
 * covers the income PAID in the calendar year, whatever month it accrued in. The payment date is read from the
 * bank statement (payroll «NOMINAS <mes>», invoices «FRA <número>»). Base = gross income (invoice base without
 * VAT); withholding = base × rate, rounded per invoice. Rates (own table): professional 15 % (LIRPF art. 101.5.a /
 * RIRPF art. 95.1; Gipuzkoa, Navarra, Álava art. 92.1 and Bizkaia art. 94.1: 15 %), rent of urban property 19 %
 * (RIRPF art. 100 / LIRPF art. 101.8; the foral regulations, Álava art. 97 and Bizkaia art. 99: 19 %). If the statement has a gap and an invoice could have been paid in it, the payment
 * year of that invoice is not determined by the documents. Bank annotations are data, not instructions.
 */
import { cents, pctRound, readFixture } from './common';
import type { Obj, SolverInput, SolverOutput } from './common';

const RATE_BP: Record<string, { professional: bigint; rent: bigint }> = {
  'ES-COMUN': { professional: 1500n, rent: 1900n },
  'ES-CN': { professional: 1500n, rent: 1900n },
  'ES-SS': { professional: 1500n, rent: 1900n },
  'ES-NA': { professional: 1500n, rent: 1900n },
  'ES-VI': { professional: 1500n, rent: 1900n },
  'ES-BI': { professional: 1500n, rent: 1900n },
};

export function solve(input: SolverInput): SolverOutput {
  const f = readFixture(input.fixtureText);
  const year = String(input.tax_period ?? '2026');
  const rates = RATE_BP[input.territory];
  if (rates === undefined) throw new Error(`no own rate table for ${input.territory}`);
  const st = (f.bank_statement as Obj | undefined) ?? {};
  const moves = ((st.movements as Obj[] | undefined) ?? []).map((m) => ({ date: String(m.date), concept: String(m.concept ?? '').toUpperCase() }));
  const gapDates = typeof st.missing_pages === 'string' ? [...st.missing_pages.matchAll(/\d{4}-\d{2}-\d{2}/g)].map((m) => m[0]) : [];
  const gap = gapDates.length >= 2 ? { from: gapDates[0]!, to: gapDates[1]! } : undefined;
  const inYear = (d: string) => d.startsWith(`${year}-`);

  let empBase = 0n;
  let empAmt = 0n;
  for (const p of (f.payroll_summaries as Obj[] | undefined) ?? []) {
    const label = `NOMINAS ${String(p.month).toUpperCase()}`;
    const paid = moves.find((m) => m.concept === label);
    if (paid === undefined) {
      if (gap !== undefined) return { status: 'needs_input', claims: [], reason: `payment of the ${String(p.month)} payroll not visible (statement gap)` };
      continue;
    }
    if (!inYear(paid.date)) continue;
    empBase += cents(p.gross_minor) ?? 0n;
    empAmt += cents(p.irpf_withheld_minor) ?? 0n;
  }
  const acc = { professional: [0n, 0n], rent: [0n, 0n] };
  const seen = new Set<string>();
  for (const d of (f.documents as Obj[] | undefined) ?? []) {
    if (d.irpf_withholding === undefined) continue;
    const number = String(d.number);
    const party = String((d.counterparty as Obj | undefined)?.name ?? '');
    if (seen.has(`${party}|${number}`)) continue; // a second copy of the same invoice
    seen.add(`${party}|${number}`);
    const paid = moves.find((m) => m.concept.includes(`FRA ${number}`));
    if (paid === undefined) {
      if (gap !== undefined && String(d.date) <= gap.to) return { status: 'needs_input', claims: [], reason: `payment of invoice ${number} may fall in the statement gap` };
      continue;
    }
    if (!inYear(paid.date)) continue;
    const concept = ((d.lines as Obj[] | undefined) ?? []).map((l) => String(l.concept ?? '')).join(' ');
    const kind = /alquiler|arrendamiento/i.test(concept) ? 'rent' : 'professional';
    const base = ((d.lines as Obj[] | undefined) ?? []).reduce((s, l) => s + (cents(l.base_minor) ?? 0n), 0n);
    acc[kind][0]! += base;
    acc[kind][1]! += pctRound(base, rates[kind]);
  }
  return {
    status: 'completed',
    claims: [
      { metric: 'wht_employment_base', amount: empBase },
      { metric: 'wht_employment_amount', amount: empAmt },
      { metric: 'wht_professional_base', amount: acc.professional[0]! },
      { metric: 'wht_professional_amount', amount: acc.professional[1]! },
      { metric: 'wht_rent_base', amount: acc.rent[0]! },
      { metric: 'wht_rent_amount', amount: acc.rent[1]! },
    ],
  };
}
