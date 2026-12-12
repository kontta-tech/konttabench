import type { Rng } from '../rng';
import { docIdStyle, imperfectionNote, unreadableMark } from '../wording';
import type { CompanyProfile, Invoice, Party } from '../types';
import { typoCif } from '../nif';

const NOTE: Record<string, string> = {
  exempt_insurance: 'Operación exenta de IVA (art. 20.Uno.16º Ley 37/1992)',
  intra_eu_delivery: 'Entrega intracomunitaria exenta (art. 25 Ley 37/1992)',
  intra_eu_service_rendered: 'Operación no sujeta en el territorio de aplicación del impuesto (art. 69 Ley 37/1992); inversión del sujeto pasivo en destino',
  export: 'Exportación exenta (art. 21 Ley 37/1992)',
  eu_goods_acquired: 'Intra-Community supply of goods, exempt (Art. 138 Directive 2006/112/EC)',
  eu_service_acquired: 'Reverse charge: VAT to be accounted for by the recipient (Art. 196 Directive 2006/112/EC)',
  isp_construction_rendered: 'Inversión del sujeto pasivo (art. 84.Uno.2º.f) Ley 37/1992)',
  isp_construction_acquired: 'Inversión del sujeto pasivo (art. 84.Uno.2º.f) Ley 37/1992)',
};

export function pct(bp: number): string {
  return (bp / 100).toFixed(bp % 100 === 0 ? 0 : 2);
}

export function companyBlock(p: CompanyProfile): Record<string, unknown> {
  return { name: p.name, tax_id: p.tax_id, legal_form: p.legal_form, territory: p.territory, activity: p.activity, employees: p.employees };
}

export interface RenderOpts {
  illegible?: boolean;
  typo?: Rng;
  taxName?: 'IVA' | 'IGIC';
  /** Varies the unreadable mark and note wording (sim/wording.ts). */
  noteRng?: Rng;
}

/** Observed copy of an invoice. Amounts in cents; the stated tax is shown as on the document. */
export function invoiceDoc(docId: string, inv: Invoice, parties: readonly Party[], o: RenderOpts = {}): Record<string, unknown> {
  const p = parties.find((x) => x.id === inv.party_id)!;
  const tax_id = o.typo !== undefined && p.residence === 'ES' ? typoCif(o.typo, p.tax_id) : p.tax_id;
  const ill = o.illegible === true;
  const mark = ill && o.noteRng !== undefined ? unreadableMark(o.noteRng) : 'ILEGIBLE';
  const total = inv.lines.reduce((s, l) => s + l.base + l.tax, 0n) - (inv.withholding?.amount ?? 0n);
  const lines = inv.lines.map((l) => ({
    concept: l.concept,
    base_minor: ill ? mark : l.base,
    ...(l.tax_key === 'domestic' ? { tax: `${o.taxName ?? 'IVA'} ${ill ? mark : `${pct(l.rate_bp)} %`}`, tax_minor: ill ? mark : l.tax } : { tax_note: NOTE[l.tax_key] }),
  }));
  return {
    doc_id: docId,
    type: inv.direction === 'issued' ? 'factura_emitida' : 'factura_recibida',
    number: inv.number,
    date: inv.date,
    counterparty: { name: p.name, tax_id, country: p.country },
    lines,
    ...(inv.withholding !== undefined ? { irpf_withholding: { rate: `${pct(inv.withholding.rate_bp)} %`, amount_minor: ill ? mark : inv.withholding.amount } } : {}),
    total_minor: ill ? mark : total,
    due_date: inv.due_date,
    ...(ill ? { note: o.noteRng !== undefined ? imperfectionNote(o.noteRng, 'unreadable', { ref: inv.number }) : 'Copia escaneada con manchas: importes no legibles' } : {}),
  };
}

/** Assigns DOC-001.. ids in a shuffled order so position carries no signal. */
export function numberDocs(rng: Rng, docs: Array<Record<string, unknown>>): Array<Record<string, unknown>> {
  const id = docIdStyle(rng);
  return rng.shuffle(docs).map((d, i) => ({ ...d, doc_id: id(i + 1) }));
}
