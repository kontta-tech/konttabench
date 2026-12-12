/**
 * Wave 6 rules (2026-12-12), read verbatim: Ley 7/2024 (BOE-A-2024-26694, DT 44ª added to Ley 27/2014), Ley 27/2014
 * art. 101.1, PGC NRV 9ª and Marco conceptual, Ley 37/1992 arts. 97–99, and LF 26/2016 (Navarra) arts. 18 and 23.2.
 */
import { r } from './common';
import type { Rule } from './types';

const BOE_LEY_7_2024 = 'https://www.boe.es/buscar/doc.php?id=BOE-A-2024-26694';
const BOE_LIS = 'https://www.boe.es/buscar/act.php?id=BOE-A-2014-12328';
const BOE_PGC = 'https://www.boe.es/buscar/act.php?id=BOE-A-2007-19884';
const BOE_LIVA = 'https://www.boe.es/buscar/act.php?id=BOE-A-1992-28740';
const LEXNAVARRA_LFIS = 'https://www.lexnavarra.navarra.es/detalle.asp?r=38307';
const PGC = 'BOE consolidated text of RD 1514/2007, «Última actualización publicada el 21/12/2024», read verbatim on 2026-12-12.';

export const CIT_WAVE6: Rule[] = [
  r({
    id: 'cit.rates.2026',
    statement: 'Corporate income tax rates for tax periods starting in 2026: entities whose net turnover of the previous period was below 1 M € pay 19 % on the first 50,000 € of taxable base and 21 % on the rest; other entities meeting art. 101 (net turnover of the previous period below 10 M €) pay 23 %; the general rate is 25 %. Not applied to entities that must pay a rate other than the general one (e.g. newly created or patrimonial entities, not simulated).',
    value: 2500,
    citations: [
      { source: 'Ley 7/2024, disposición final octava (Ley 27/2014, art. 29.1 and disposición transitoria cuadragésima cuarta.2)', url: BOE_LEY_7_2024 },
      { source: 'Ley 27/2014, del IS, art. 101.1', url: BOE_LIS },
    ],
    verified: 'Ley 7/2024 (BOE núm. 307, 21/12/2024) read verbatim on 2026-12-12. DT 44ª.2: «Con efectos para los períodos impositivos que se inicien dentro del año 2026»: a) entities whose net turnover «del período impositivo inmediato anterior sea inferior a 1 millón de euros»: «Por la parte de base imponible comprendida entre 0 y 50.000 euros, al tipo del 19 por ciento.» «Por la parte de base imponible restante, al tipo del 21 por ciento.» b) «Las entidades que cumplan las previsiones previstas en el artículo 101 de esta ley tributarán al 23 %, salvo que deban tributar a un tipo diferente del general.» Art. 29.1: «El tipo general de gravamen para los contribuyentes de este Impuesto será el 25 por ciento». Ley 27/2014 consolidated (21/11/2026) art. 101.1: «siempre que el importe neto de la cifra de negocios habida en el período impositivo inmediato anterior sea inferior a 10 millones de euros».',
    basis: 'official_text',
    reasoning: 'DT 44ª.2 sets the 2026 scale for small turnover and the 23 % rate for art. 101 entities; art. 29.1 keeps 25 % for the rest.',
  }),
];

export const PGC_WAVE6: Rule[] = [
  r({
    id: 'pgc.amortised_cost.nrv9',
    statement: 'A loan received is recorded at fair value (the transaction price) less the directly attributable transaction costs (commissions), and then at amortised cost: interest accrues in profit or loss with the effective interest rate, the rate that equals the initial carrying amount with the estimated cash flows of the loan.',
    citations: [{ source: 'Real Decreto 1514/2007, PGC, NRV 9ª.3.1 and primera parte, Marco conceptual, 6º.7', url: BOE_PGC }],
    verified: `${PGC} NRV 9ª.3.1.1: fair value «salvo evidencia en contrario, será el precio de la transacción», «ajustado por los costes de transacción que les sean directamente atribuibles». 3.1.2: «Los pasivos financieros incluidos en esta categoría se valorarán por su coste amortizado.» «Los intereses devengados se contabilizarán en la cuenta de pérdidas y ganancias, aplicando el método del tipo de interés efectivo.» Marco conceptual 6º.7: «El tipo de interés efectivo es el tipo de actualización que iguala el valor en libros de un instrumento financiero con los flujos de efectivo estimados a lo largo de la vida esperada del instrumento».`,
    basis: 'official_text',
    reasoning: 'NRV 9ª.3.1 deducts transaction costs from the initial amount and accrues interest at the effective rate defined in the Marco conceptual.',
    note: 'The case policy fixes the method (effective monthly rate by bisection rounded to 8 decimals, monthly interest rounded to the cent), so the expected values are determinate to the cent; the 0.10 € tolerance only absorbs a last-decimal difference in the rate.',
  }),
  r({
    id: 'pgc.receivable_impairment.nrv9',
    statement: 'At least at year end, a receivable is impaired when there is objective evidence (e.g. debtor insolvency) of a reduction or delay in its estimated future cash flows; the loss is the difference between its carrying amount and the present value of those flows at the original effective rate. Short-term trade receivables without contractual interest are carried at nominal value, so the loss is the nominal amount minus the cash expected to be recovered.',
    citations: [{ source: 'Real Decreto 1514/2007, PGC, NRV 9ª.2.2.1, 2.2.2 and 2.2.3', url: BOE_PGC }],
    verified: `${PGC} NRV 9ª.2.2.3: «Al menos al cierre del ejercicio, deberán efectuarse las correcciones valorativas necesarias siempre que exista evidencia objetiva de que el valor de un activo financiero» is not recoverable, after events causing «una reducción o retraso en los flujos de efectivo estimados futuros, que pueden venir motivados por la insolvencia del deudor»; «La pérdida por deterioro del valor de estos activos financieros será la diferencia entre su valor en libros y el valor actual de los flujos de efectivo futuros» discounted «al tipo de interés efectivo calculado en el momento de su reconocimiento inicial». 2.2.1/2.2.2: trade receivables «con vencimiento no superior a un año» without contractual interest at nominal value, kept «salvo que se hubieran deteriorado».`,
    basis: 'official_text',
    reasoning: 'NRV 9ª.2.2.3 measures the loss against the present value of expected flows at the original effective rate, which for nominal short-term trade receivables is the expected cash itself.',
  }),
];

export const VAT_WAVE6: Rule[] = [
  r({
    id: 'vat.import.deduction',
    statement: 'Import VAT is deductible with the document recording the liquidation made by the Administration; the right arises when the tax accrues and the tax is borne when the taxpayer receives that document. Benchmark convention stated in the prompt: the company deducts it in the return of the period in which it receives the document.',
    citations: [{ source: 'Ley 37/1992, del IVA, arts. 97.Uno.3º, 98.Uno and 99.Cuatro', url: BOE_LIVA }],
    verified: 'BOE consolidated text of Ley 37/1992 (text view, p=20261125) read verbatim on 2026-12-12. Art. 97.Uno.3º: «En el caso de las importaciones, el documento en el que conste la liquidación practicada por la Administración». Art. 98.Uno: «El derecho a la deducción nace en el momento en que se devengan las cuotas deducibles». Art. 99.Cuatro: «Se entenderán soportadas las cuotas deducibles en el momento en que el empresario o profesional que las soportó reciba la correspondiente factura o demás documentos justificativos del derecho a la deducción.»',
    basis: 'official_text',
    reasoning: 'Art. 97.Uno.3º names the Administration\'s liquidation as the import document and art. 99.Cuatro ties the borne tax to its receipt; the prompt fixes the period of deduction.',
  }),
];

const LFIS = 'LexNavarra current text of Ley Foral 26/2016 (BON nº 251 of 31/12/2016), arts. 18.1 and 23.2 read verbatim (third read) on 2026-12-12; no «Nota de Vigencia» attached to 18.1, 23.2.a or 23.2.b.';

export const NA_CIT_WAVE6: Rule[] = [
  r({
    id: 'cit.na.free_depreciation',
    statement: 'Navarra: tangible fixed assets with a unit value not above 1,800 € may be depreciated freely (no annual limit, no requirement of being new); it is an option, incompatible with other tax incentives except the R&D&i deduction. Without a stated choice, both applying and not applying it are supported (ambiguity case).',
    value: 180_000,
    citations: [{ source: 'Ley Foral 26/2016, del Impuesto sobre Sociedades de Navarra, art. 18.1.e) and 18.4', url: LEXNAVARRA_LFIS }],
    verified: `${LFIS} Art. 18.1: «Podrán amortizarse libremente:» e) «Los elementos del inmovilizado material cuyo valor unitario no exceda de 1.800 euros.»`,
    basis: 'official_text',
    reasoning: 'Art. 18.1.e) allows, but does not require, free depreciation of assets up to 1,800 € each.',
  }),
  r({
    id: 'cit.na.gifts',
    statement: 'Navarra: gifts are deductible when the unit amount per recipient and tax period does not exceed 300 € and the recipient is documented; above 300 € they are deductible up to 300 €.',
    value: 30_000,
    citations: [{ source: 'Ley Foral 26/2016, del Impuesto sobre Sociedades de Navarra, art. 23.2.b)', url: LEXNAVARRA_LFIS }],
    verified: `${LFIS} Art. 23.2.b): «Los regalos y demás obsequios siempre que el importe unitario por destinatario y período impositivo no exceda de 300 euros y quede constancia documental de la identidad del receptor. En el supuesto de que los citados gastos excedan del importe señalado serán deducibles hasta esa cuantía.»`,
    basis: 'official_text',
    reasoning: 'Art. 23.2.b) caps the deductible gift at 300 € per documented recipient and period.',
  }),
  r({
    id: 'cit.na.hospitality',
    statement: 'Navarra: 50 % of restaurant, hospitality, travel and transport expenses is deductible, with a maximum of 1 % of net turnover for all of them together. The simulator keeps 50 % of the expense below that maximum, so the cap never binds.',
    value: 5_000,
    citations: [{ source: 'Ley Foral 26/2016, del Impuesto sobre Sociedades de Navarra, art. 23.2.a)', url: LEXNAVARRA_LFIS }],
    verified: `${LFIS} Art. 23.2.a): «El 50 por 100 de los gastos relativos a servicios de restauración, hostelería, viajes y desplazamientos, con el límite máximo para el conjunto de esos conceptos del 1 por 100 del importe neto de la cifra de negocios.»`,
    basis: 'official_text',
    reasoning: 'Art. 23.2.a) makes half of these expenses deductible; keeping that half below 1 % of turnover avoids the open question of what the cap applies to.',
  }),
];
