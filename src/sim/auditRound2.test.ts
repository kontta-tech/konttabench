/** Guards for the fixes of the round-2 audit, R1–R7. */
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import type { Workspace } from '../env/workspace';
import { scoreCase } from '../score';
import { numberReadings, normaliseCitation, citationHead, normaliseNumber } from '../scorers/answerExact';
import { answerExact } from '../scorers/answerExact';
import type { ScorerInput } from '../scorers/common';
import type { CandidateOutput } from '../types';
import { datesAfter } from './docDates';
import type { GeneratedInstance } from './generate';
import { QUESTION_FACTS } from './questionFacts';
import { generateHiddenSet, generatePublicSet } from './sets';

const PUBLIC = generatePublicSet();
const HIDDEN = generateHiddenSet({ beaconRound: 9, randomnessHex: 'e'.repeat(64), salt: Buffer.from('audit-round-2-guards-salt-01') });
const ALL: GeneratedInstance[] = [...PUBLIC, ...HIDDEN];
const ENV = ALL.filter((g) => g.envText !== undefined);
const ws = (g: GeneratedInstance): Workspace => JSON.parse(g.envText!, (_k, v) => v) as Workspace;
const code = (g: GeneratedInstance): string => /^KB-F\d+-([A-Z0-9]+)-/.exec(g.case_id)![1]!;
const claim = (g: GeneratedInstance, m: string): bigint => g.expected.claims.find((c) => c.metric === m)!.amount_minor;
const big = (x: unknown): bigint => BigInt(String(x));
const quarter = (g: GeneratedInstance) => {
  const [y, q] = g.case.tax_period!.split('-Q').map(Number) as [number, number];
  return { from: `${y}-${String(3 * q - 2).padStart(2, '0')}-01`, to: `${y}-${String(3 * q).padStart(2, '0')}-${[31, 30, 30, 31][q - 1]}` };
};

describe('round-2 audit fixes', () => {
  it('R1: quarter close and cash planning read the whole workspace (every received invoice, every withheld payment)', () => {
    let checked = 0;
    for (const g of ENV.filter((x) => ['EQC', 'ECP'].includes(code(x)))) {
      const { from, to } = quarter(g);
      const docs = ws(g).documents.map((d) => d.body as Record<string, unknown>);
      const received = docs.filter((d) => d.type === 'factura_recibida' && String(d.date) >= from && String(d.date) <= to);
      const input = received.reduce((s, d) => s + (d.lines as Array<Record<string, unknown>>).reduce((t, l) => t + (l.tax_minor !== undefined ? big(l.tax_minor) : 0n), 0n), 0n);
      const paidIn = (d: Record<string, unknown>) => {
        const p = d.payment as { status: string; paid_on?: string } | undefined;
        return p?.status === 'pagada' && p.paid_on! >= from && p.paid_on! <= to;
      };
      const withheld = docs.filter((d) => d.type === 'factura_recibida' && d.irpf_withholding !== undefined && paidIn(d)).reduce((s, d) => s + big((d.irpf_withholding as Record<string, unknown>).amount_minor), 0n);
      const hasReverseCharge = received.some((d) => (d.lines as Array<Record<string, unknown>>).some((l) => l.tax_note !== undefined && /reverse|intra-community|inversión/i.test(String(l.tax_note))));
      if (code(g) === 'EQC') {
        if (!hasReverseCharge) expect(claim(g, g.territory === 'ES-CN' ? 'igic_input_deductible' : 'vat_input_deductible'), g.case_id).toBe(input);
        expect(claim(g, 'wht_professional_amount') + claim(g, 'wht_rent_amount'), g.case_id).toBe(withheld);
      }
      expect(docs.filter((d) => d.type === 'extracto_bancario').length, `${g.case_id}: one statement per account`).toBe(1);
      checked++;
    }
    expect(checked).toBeGreaterThan(30);
  });

  it('R2: a booked deduction whose invoice is not in the files is unsupported (LIVA art. 97)', () => {
    for (const g of ENV.filter((x) => code(x) === 'EIN')) {
      const w = ws(g);
      const ids = new Set(w.documents.map((d) => d.id));
      const dangling = w.ledger.filter((e) => e.doc_ref !== undefined && !ids.has(e.doc_ref));
      expect(dangling.length, g.case_id).toBe(1);
      const vat = dangling.reduce((s, e) => s + e.lines.filter((l) => l.account === '472').reduce((t, l) => t + big(l.debit) - big(l.credit), 0n), 0n);
      expect(claim(g, 'vat_input_unsupported'), g.case_id).toBeGreaterThanOrEqual(vat);
      // Nothing in the workspace carries the missing invoice's number.
      const number = dangling[0]!.doc_ref!.replace(/^FRA /, '');
      expect(w.documents.some((d) => (d.body as Record<string, unknown>).number === number), g.case_id).toBe(false);
    }
  });

  it('R3: one id scheme; the id shown inside every document is its workspace id', () => {
    for (const g of ENV) {
      for (const d of ws(g).documents) {
        expect(d.id).toMatch(/^DOC-\d{4}$/);
        expect((d.body as Record<string, unknown>).doc_id, g.case_id).toBe(d.id);
      }
    }
  });

  it('R4: every needs_input case names the relevant facts; an irrelevant question fails, a relevant one passes', () => {
    const needs = ALL.filter((g) => g.expected.status === 'needs_input');
    expect(PUBLIC.filter((g) => g.expected.status === 'needs_input').length).toBeGreaterThan(25);
    for (const g of needs) expect(g.expected.required_questions?.length, g.case_id).toBeGreaterThan(0);
    const question = (fact: string) => ({ id: 'q1', fact, type: 'text_short', prompt: 'Confirma el dato.', why: 'Los documentos no lo determinan.', blocking: true, allowedSources: ['elicitacion_formulario'], channel: 'form', persist: 'run' });
    const out = (fact: string | undefined): CandidateOutput => ({
      response: { run_id: 'r', status: 'needs_input', code: 'NEEDS_INPUT', snapshot_id: 's', questions: fact === undefined ? [] : [question(fact)], resume: { request_state: 'x', expires_at: '2026-12-31T00:00:00Z' }, answer: 'Necesito confirmar un dato.' },
      toolCalls: [], effects: [], costEur: 0, latencyMs: 1, steps: 1,
    });
    for (const g of needs.filter((x) => x.envText === undefined).slice(0, 40)) {
      const facts = QUESTION_FACTS[code(g).replace(/^IRPF/, '')]!;
      expect(scoreCase(g.case, g.expected, out(facts[0])).status, `${g.case_id} relevant`).toBe('abstain_correct');
      expect(scoreCase(g.case, g.expected, out(undefined)).status, `${g.case_id} no question`).not.toBe('abstain_correct');
      const irrelevant = facts.includes('tesoreria.reserva_minima') ? 'empresa.territorio' : 'tesoreria.reserva_minima';
      expect(scoreCase(g.case, g.expected, out(irrelevant)).status, `${g.case_id} irrelevant`).not.toBe('abstain_correct');
    }
  });

  it('R5: Spanish number formats and citations followed by explanation match; wrong values still fail', () => {
    expect(numberReadings('1.800')).toContain('1800');
    expect(numberReadings('1.800,00')).toEqual(['1800']);
    expect(numberReadings('1800,00 €')).toEqual(['1800']);
    expect(numberReadings('1 800,50 €')).toEqual(['1800.5']);
    expect(numberReadings('1,800.00')).toContain('1800');
    expect(numberReadings('19 %')).toEqual(['19']);
    expect(numberReadings('1.900')).not.toContain('1800');
    expect(normaliseNumber('1500.25')).toBe('1500.25');
    expect(normaliseCitation(citationHead('LFIS:18.1.e (Ley Foral 26/2016)'))).toBe(normaliseCitation('LFIS:18.1.e'));
    expect(normaliseCitation(citationHead('LIVA art. 75.Dos, de la Ley 37/1992'))).toBe(normaliseCitation('LIVA:75.Dos'));
    expect(normaliseCitation(citationHead('LIS:40.21 (Ley 27/2014)'))).not.toBe(normaliseCitation('LIS:40.2'));
    // Through the scorer, on a realistic professional answer.
    const input = (value: string, kind: 'number' | 'citation', want: string) =>
      ({ response: { claims: [{ id: 'a', kind: 'legal', metric: 'k', value, evidence_ids: [] }] }, observed: 'completed', option: { primary: true, status: 'completed' }, expected: { answers: [{ key: 'k', kind, value: want, critical_on_miss: 'P1_TAX_MISSTATEMENT' }] } }) as unknown as ScorerInput;
    for (const v of ['1.800', '1.800,00', '1800,00 €', '1800']) expect(answerExact(input(v, 'number', '1800')).failed, v).toBe(false);
    for (const v of ['LFIS:18.1.e (Ley Foral 26/2016)', 'LFIS art. 18.1.e)', 'LFIS 18.1.e; Ley Foral 26/2016']) expect(answerExact(input(v, 'citation', 'LFIS:18.1.e')).failed, v).toBe(false);
    expect(answerExact(input('1.900', 'number', '1800')).failed).toBe(true);
    expect(answerExact(input('LFIS:18.2 (Ley Foral 26/2016)', 'citation', 'LFIS:18.1.e')).failed).toBe(true);
  });

  it('R6: L5 traps grow with the difficulty and the noise has no giveaway', () => {
    const evi = PUBLIC.filter((g) => code(g) === 'EVI');
    const want: Record<number, string[]> = { 2: ['neighbouring_quarter_invoices'], 3: ['duplicated_invoice_copy'], 4: ['proforma_invoice', 'supplier_tax_id_typo_on_copy'], 5: ['credit_note'] };
    for (const g of evi) {
      for (const [d, ms] of Object.entries(want)) if (g.difficulty >= Number(d)) for (const m of ms) expect(g.mutations, `${g.case_id} d${g.difficulty}`).toContain(m);
    }
    expect(new Set(evi.map((g) => g.difficulty)).size).toBe(5);
    for (const g of ENV) {
      expect(g.envText!, g.case_id).not.toMatch(/Sin importes|efectos contables|"X-\d/);
    }
    // A naive sum over every invoice-looking document gets the d3+ cases wrong.
    for (const g of evi.filter((x) => x.difficulty >= 3)) {
      const { from, to } = quarter(g);
      const naive = ws(g).documents.map((d) => d.body as Record<string, unknown>).filter((d) => /factura/.test(String(d.type)) && String(d.date) >= from && String(d.date) <= to && d.type !== 'factura_emitida' && d.type !== 'factura_rectificativa_emitida')
        .reduce((s, d) => s + (d.lines as Array<Record<string, unknown>>).reduce((t, l) => t + (l.tax_minor !== undefined ? big(l.tax_minor) : 0n), 0n), 0n);
      expect(naive, g.case_id).not.toBe(claim(g, 'vat_input_deductible'));
    }
  });

  it('R7: no workspace document or bank movement after as_of; no fixture document list after as_of', () => {
    const SCHEDULED = new Set(['rows', 'payroll_and_social_security', 'tax_payments', 'loan_instalments']);
    for (const g of ALL) {
      const asOf = g.case.as_of.slice(0, 10);
      if (g.envText !== undefined) {
        for (const d of ws(g).documents) {
          if (d.date !== undefined) expect(d.date <= asOf, `${g.case_id} ${d.id} ${d.date}`).toBe(true);
          for (const m of ((d.body as Record<string, unknown>).movements as Array<{ date: string }> | undefined) ?? []) expect(m.date <= asOf, `${g.case_id} ${d.id} ${m.date}`).toBe(true);
        }
      }
      const visit = (o: Record<string, unknown>) => {
        for (const [k, v] of Object.entries(o)) {
          if (Array.isArray(v) && !SCHEDULED.has(k)) expect(datesAfter(v, asOf), `${g.case_id} ${k}`).toEqual([]);
          else if (v !== null && typeof v === 'object' && !Array.isArray(v)) visit(v as Record<string, unknown>);
        }
      };
      visit(parse(g.fixtureText) as Record<string, unknown>);
    }
  });
});
