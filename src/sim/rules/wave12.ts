/** Wave 12 rule (2026-12-12): what justifies an input VAT deduction (LIVA art. 97), read in full in the BOE consolidated PDF. */
import { r } from './common';
import type { Rule } from './types';

export const VAT_WAVE12: Rule[] = [
  r({
    id: 'vat.deduction.supporting_document.art97',
    statement: 'Input VAT can only be deducted with the document that justifies it, for domestic purchases the original invoice of the supplier; a pro-forma or a quote is not such a document, the same invoice justifies its VAT once, and the deduction can never exceed the VAT expressly and separately shown in the invoice.',
    citations: [{ source: 'Ley 37/1992, del IVA, art. 97.Uno.1º, 97.Dos and 97.Tres', url: 'https://www.boe.es/buscar/pdf/1992/BOE-A-1992-28740-consolidado.pdf' }],
    verified: 'BOE consolidated PDF of Ley 37/1992 («Última modificación: 25 de noviembre de 2026») read in full for art. 97 on 2026-12-12. 97.Uno: «Sólo podrán ejercitar el derecho a la deducción los empresarios o profesionales que estén en posesión del documento justificativo de su derecho.» «únicamente se considerarán documentos justificativos del derecho a la deducción: 1.º La factura original expedida por quien realice la entrega o preste el servicio»; 97.Dos: documents that do not meet the requirements «no justificarán el derecho a la deducción, salvo que se produzca la correspondiente rectificación»; 97.Tres: «En ningún caso será admisible el derecho a deducir en cuantía superior a la cuota tributaria expresa y separadamente consignada que haya sido repercutida o, en su caso, satisfecha según el documento justificativo de la deducción.»',
    basis: 'official_text',
    reasoning: 'Art. 97.Uno limits the justifying documents to the original invoice (for domestic purchases) and 97.Tres caps the deduction at the VAT shown in it, so a booked deduction without an invoice, with a pro-forma, booked twice or above the invoice VAT is not supported for its unsupported part.',
    note: 'The inspection task books every purchase of the quarter as the company did and plants four kinds of unsupported entries; rectified invoices (97.Dos) and the other documents of 97.Uno 2º–5º are not generated.',
  }),
];
