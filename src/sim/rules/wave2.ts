/**
 * Wave 2 rules (2026-12-12). Every rule below was read in the BOE consolidated text (HTML text view,
 * «Última actualización publicada el 25/11/2026» for Ley 37/1992 and RD 439/2007, «21/11/2026» for Ley 27/2014,
 * «21/12/2024» for RD 1514/2007). Quoted fragments are copied from that text.
 */
import { r } from './common';
import type { Rule } from './types';

const BOE_LIVA = 'https://www.boe.es/buscar/act.php?id=BOE-A-1992-28740';
const BOE_LIS = 'https://www.boe.es/buscar/act.php?id=BOE-A-2014-12328';
const BOE_PGC = 'https://www.boe.es/buscar/act.php?id=BOE-A-2007-19884';
const BOE_RIRPF = 'https://www.boe.es/buscar/act.php?id=BOE-A-2007-6820';

const LIVA = 'BOE consolidated text of Ley 37/1992, text view «Última actualización publicada el 25/11/2026», read on 2026-12-12.';
const LIS = 'BOE consolidated text of Ley 27/2014, «Última actualización publicada el 21/11/2026» (art. 12 version of 21/07/2015, art. 13 of 03/12/2016, art. 15 of 21/12/2024), read on 2026-12-12.';
const PGC = 'BOE consolidated text of RD 1514/2007, «Última actualización publicada el 21/12/2024» (NRV 10ª version published 30/01/2021, in force 31/01/2021), read on 2026-12-12.';
const RIRPF = 'BOE consolidated text of RD 439/2007, «Última actualización publicada el 25/11/2026» (art. 108 version published 11/07/2015, in force 12/07/2015), read on 2026-12-12.';

/** State VAT special rules (prorrata, recargo de equivalencia, domestic reverse charge, rectifications). */
export const STATE_VAT_WAVE2: Rule[] = [
  r({
    id: 'vat.prorrata.general',
    statement: 'General prorrata: only the share of input VAT given by the percentage is deductible; percentage = 100 × (operations with right to deduct) / (all operations, including those without that right), for the calendar year, rounded UP to the next whole unit. Excluded from both terms: deliveries of capital goods used in the business, non-habitual real-estate or financial operations, and operations not subject to VAT.',
    citations: [{ source: 'Ley 37/1992, del IVA, art. 104.Uno, Dos and Tres', url: BOE_LIVA }],
    verified: `${LIVA} Art. 104.Dos: «se determinará multiplicando por 100 el resultante de una fracción»; numerator «el importe total, determinado para cada año natural» of operations with right to deduct, denominator the same «incluidas aquellas que no originen el derecho a deducir»; «La prorrata de deducción resultante de la aplicación de los criterios anteriores se redondeará en la unidad superior.» Art. 104.Tres lists the excluded operations.`,
    basis: 'official_text',
    reasoning: 'Art. 104.Dos fixes the fraction and the rounding up; art. 104.Tres removes capital-goods deliveries, non-habitual financial operations and non-subject operations from both terms.',
  }),
  r({
    id: 'vat.prorrata.regularization',
    statement: 'During the year the provisional percentage is the definitive one of the previous year; in the last return of the year the definitive percentage is computed and the provisional deductions of the year are regularized (difference between input VAT of the year × definitive % and the amounts deducted provisionally).',
    citations: [{ source: 'Ley 37/1992, del IVA, art. 105.Uno and 105.Cuatro', url: BOE_LIVA }],
    verified: `${LIVA} Art. 105.Uno: the provisional percentage «será el fijado como definitivo para el año precedente». Art. 105.Cuatro: «En la última declaración-liquidación del impuesto correspondiente a cada año natural» the definitive prorrata is computed and the taxpayer «practicará la consiguiente regularización de las deducciones provisionales».`,
    basis: 'official_text',
    reasoning: 'Art. 105.Uno sets the provisional percentage and art. 105.Cuatro orders the regularization in the last return of the year.',
  }),
  r({
    id: 'vat.recargo.scope',
    statement: 'Recargo de equivalencia: the supplier charges it on deliveries of goods to retailers that are natural persons (or entities in attribution of income) under the special regime; it is not charged to retailers that are commercial companies; its base is the VAT base.',
    citations: [{ source: 'Ley 37/1992, del IVA, arts. 148.Uno, 154.Uno, 156.1º, 159 and 160', url: BOE_LIVA }],
    verified: `${LIVA} Art. 148.Uno: applies to «comerciantes minoristas que sean personas físicas o entidades en régimen de atribución de rentas»; art. 154.Uno: VAT is levied «mediante la repercusión del recargo de equivalencia efectuada por sus proveedores»; art. 156.1º: deliveries «que los empresarios efectúen a comerciantes minoristas que no sean sociedades mercantiles»; art. 160: «La base imponible del recargo de equivalencia será la misma que resulte para el Impuesto sobre el Valor Añadido.»`,
    basis: 'official_text',
    reasoning: 'Arts. 148, 154, 156.1º and 160 define who bears the recargo, that the supplier charges it, the exclusion of commercial companies and the base.',
  }),
  r({
    id: 'vat.recargo.rates',
    statement: 'Recargo de equivalencia rates: 5.2 % in general (goods at the 21 % VAT rate), 1.4 % for goods at the art. 91.Uno rate (10 %), 0.5 % for goods at the art. 91.Dos rate (4 %).',
    value: 520,
    citations: [{ source: 'Ley 37/1992, del IVA, art. 161 (and art. 91.Uno, 91.Dos)', url: BOE_LIVA }],
    verified: `${LIVA} Art. 161: 1.º «Con carácter general, el 5,2 por ciento.» 2.º for goods at the rate of «artículo 91, apartado uno», «el 1,4 por ciento»; 3.º for goods at the rate of «artículo 91, apartado dos», «el 0,50 por ciento». Art. 91.Uno: «Se aplicará el tipo del 10 por ciento a las operaciones siguientes»; art. 91.Dos: «Se aplicará el tipo del 4 por ciento a las operaciones siguientes».`,
    basis: 'official_text',
    reasoning: 'Art. 161 sets 5.2 %, 1.4 % and 0.5 %, the last two tied to the 10 % and 4 % rates of art. 91.Uno and 91.Dos.',
  }),
  r({
    id: 'vat.reverse_charge.construction',
    statement: 'Domestic reverse charge: for construction works (ejecuciones de obra) under contracts directly formalised between the developer and the contractor for urbanisation or the construction or rehabilitation of buildings, and for the subcontractors in that chain, the recipient business is the taxable person: the supplier charges no VAT and the recipient self-assesses it at the general rate and deducts it.',
    citations: [{ source: 'Ley 37/1992, del IVA, art. 84.Uno.2º.f)', url: BOE_LIVA }],
    verified: `${LIVA} Art. 84.Uno.2º.f): «Cuando se trate de ejecuciones de obra, con o sin aportación de materiales, así como las cesiones de personal para su realización, consecuencia de contratos directamente formalizados entre el promotor y el contratista que tengan por objeto la urbanización de terrenos o la construcción o rehabilitación de edificaciones.» The next paragraph extends it to recipients that are the main contractor or subcontractors.`,
    basis: 'official_text',
    reasoning: 'Art. 84.Uno.2º.f) makes the recipient business the taxable person for building and urbanisation works between developer, contractor and subcontractors.',
  }),
  r({
    id: 'vat.rectification.output_reduction_option',
    statement: 'When a rectification reduces the output VAT charged, the taxpayer may choose: start the procedure to rectify the original self-assessment, or regularize in the return of the period in which the rectification is made or in later ones within one year (refunding the excess to the customer). Without a stated choice, both treatments of this return are supported (ambiguity case).',
    citations: [{ source: 'Ley 37/1992, del IVA, art. 89.Cinco', url: BOE_LIVA }],
    verified: `${LIVA} Art. 89.Cinco, reduction case: «el sujeto pasivo podrá optar por cualquiera de las dos alternativas siguientes»: a) «Iniciar ante la Administración Tributaria el procedimiento de rectificación de autoliquidaciones»; b) regularize in the return of the period in which the rectification should be made or later ones within one year, being then «obligado a reintegrar al destinatario de la operación el importe de las cuotas repercutidas en exceso».`,
    basis: 'official_text',
    reasoning: 'Art. 89.Cinco gives the taxpayer two alternatives for a reducing rectification, so the law does not single out the current return.',
  }),
  r({
    id: 'vat.rectification.input_increase_option',
    statement: 'When a supplier\'s rectifying invoice increases the input VAT the company may deduct, the increase may be deducted in the return of the period in which the rectifying document is received or in later ones within the legal limit. Without a stated choice, both treatments of this return are supported (ambiguity case).',
    citations: [{ source: 'Ley 37/1992, del IVA, art. 114.Dos.1º', url: BOE_LIVA }],
    verified: `${LIVA} Art. 114.Dos.1º: «Cuando la rectificación determine un incremento del importe de las cuotas inicialmente deducidas,» it may be made in the return of the period in which the rectifying document is received or in the following ones, within four years of accrual (and one year from the rectifying document when the cause is not one of art. 80).`,
    basis: 'official_text',
    reasoning: 'Art. 114.Dos.1º allows the increase in the receipt period or later ones, so the current return may include it or not.',
  }),
];

/** Corporate income tax adjustments (Ley 27/2014). */
export const CIT_WAVE2: Rule[] = [
  r({
    id: 'cit.nondeductible.art15',
    statement: 'Not deductible: the corporate income tax expense itself; fines, criminal and administrative sanctions, enforcement-period surcharges and late-filing surcharges; donations and gifts (liberalidades). Gifts and attentions to customers or suppliers are deductible up to 1 % of the net turnover of the period; the excess is not.',
    value: 100,
    citations: [{ source: 'Ley 27/2014, del IS, art. 15.b), c) and e)', url: BOE_LIS }],
    verified: `${LIS} Art. 15.b): «Los derivados de la contabilización del Impuesto sobre Sociedades y del Impuesto Complementario.» 15.c): «Las multas y sanciones penales y administrativas, los recargos del período ejecutivo y el recargo por declaración extemporánea sin requerimiento previo.» 15.e): «Los donativos y liberalidades.» … «No obstante, los gastos por atenciones a clientes o proveedores serán deducibles con el límite del 1 por ciento del importe neto de la cifra de negocios del período impositivo.»`,
    basis: 'official_text',
    reasoning: 'Art. 15.b), c) and e) list these expenses as non-deductible and cap customer and supplier attentions at 1 % of net turnover.',
  }),
  r({
    id: 'cit.impairment.art13_1',
    statement: 'An impairment of a receivable for debtor insolvency is deductible when, at the accrual of the tax (year end), 6 months have passed since the due date, the debtor is in insolvency proceedings (concurso), is prosecuted for asset stripping, or the debt is claimed in court or arbitration. Never deductible: credits owed by public-law entities (unless in a dispute on their existence or amount), credits owed by related parties (unless in concurso with the liquidation phase opened), and global estimates of insolvency risk.',
    value: 6,
    citations: [{ source: 'Ley 27/2014, del IS, art. 13.1', url: BOE_LIS }],
    verified: `${LIS} Art. 13.1: «Serán deducibles las pérdidas por deterioro de los créditos derivadas de las posibles insolvencias de los deudores, cuando en el momento del devengo del Impuesto concurra alguna de las siguientes circunstancias: a) Que haya transcurrido el plazo de 6 meses desde el vencimiento de la obligación. b) Que el deudor esté declarado en situación de concurso. c) … alzamiento de bienes. d) … reclamadas judicialmente …». «No serán deducibles»: 1.º credits of «entidades de derecho público» (save dispute), 2.º «personas o entidades vinculadas, salvo que estén en situación de concurso y se haya producido la apertura de la fase de liquidación», 3.º «estimaciones globales del riesgo de insolvencias».`,
    basis: 'official_text',
    reasoning: 'Art. 13.1 lists the circumstances that make the impairment deductible at the accrual of the tax and the credits that are never deductible.',
    note: 'The special regime for small companies (art. 104) provides a global insolvency allowance as an option; its text was not read here. Every case of this family states that the company has not opted for it, so the global estimate stays non-deductible under art. 13.1 3.º.',
  }),
  r({
    id: 'cit.free_depreciation.small_value',
    statement: 'New tangible fixed assets with a unit value not above 300 € may be depreciated freely (the full cost deducted in the year) up to 25,000 € per tax period. It is an option of the taxpayer: without a stated choice, both applying it and not applying it are supported (ambiguity case).',
    value: 30_000,
    citations: [{ source: 'Ley 27/2014, del IS, art. 12.3.e)', url: BOE_LIS }],
    verified: `${LIS} Art. 12.3.e): «Los elementos del inmovilizado material nuevos, cuyo valor unitario no exceda de 300 euros, hasta el límite de 25.000 euros referido al período impositivo.» (art. 12.3 opens the list of assets that may be depreciated freely).`,
    basis: 'official_text',
    reasoning: 'Art. 12.3.e) allows, but does not require, free depreciation of new assets up to 300 € each and 25,000 € a year.',
  }),
];

/** PGC inventory valuation. */
export const PGC_WAVE2: Rule[] = [
  r({
    id: 'pgc.inventory.cost_formula',
    statement: 'Interchangeable inventory items are valued by the weighted average cost method as a general rule; FIFO is acceptable and may be adopted if the company finds it more convenient; one method for all inventories of similar nature and use. Without a stated method, weighted average and FIFO are both supported (ambiguity case).',
    citations: [{ source: 'Real Decreto 1514/2007, PGC, segunda parte, NRV 10ª.1.3', url: BOE_PGC }],
    verified: `${PGC} NRV 10ª.1.3: «se adoptará con carácter general el método del precio medio o coste medio ponderado.» «El método FIFO es aceptable y puede adoptarse si la empresa lo considerase más conveniente para su gestión.» «Se utilizará un único método de asignación de valor para todas las existencias que tengan una naturaleza y uso similares.»`,
    basis: 'official_text',
    reasoning: 'NRV 10ª.1.3 sets weighted average as the general method and expressly allows FIFO, so an unstated policy leaves two supported values.',
  }),
];

/** Annual withholding summary (State). */
export const WHT_WAVE2: Rule[] = [
  r({
    id: 'wht.annual_summary',
    statement: 'The withholding agent files, in January, an annual declaration of the withholdings and payments on account made (efectuados) in the previous year; with the payment-date rule, it covers income paid in the calendar year.',
    citations: [{ source: 'Real Decreto 439/2007, Reglamento del IRPF, art. 108.2 (and art. 78.1)', url: BOE_RIRPF }],
    verified: `${RIRPF} Art. 108.2: «El retenedor u obligado a ingresar a cuenta» «deberá presentar en los primeros veinte días naturales del mes de enero una declaración anual» of «las retenciones e ingresos a cuenta efectuados», between «el 1 de enero y el 31 de enero del año siguiente» when filed electronically. Art. 78.1 ties the obligation to withhold to payment.`,
    basis: 'official_text',
    reasoning: 'Art. 108.2 makes the annual declaration cover the withholdings made, and art. 78.1 makes them arise on payment, so the summary covers income paid in the year.',
  }),
];
