/**
 * Wave 3 rules (2026-12-12), each read in the official text (BOE consolidated text view; LexNavarra; the
 * Diputación Foral de Gipuzkoa modelo 190 page). Quoted fragments are copied from those texts.
 */
import { r } from './common';
import type { Rule } from './types';

const BOE_LIVA = 'https://www.boe.es/buscar/act.php?id=BOE-A-1992-28740';
const BOE_RIRPF_2026 = 'https://www.boe.es/buscar/act.php?id=BOE-A-2007-6820&tn=0&p=20260228';
const LEXNAVARRA_RIRPF = 'https://www.lexnavarra.navarra.es/detalle.asp?r=10615';
const GIPUZKOA_190 = 'https://www.gipuzkoa.eus/es/web/ogasuna/impuestos/modelo/190';

const LIVA = 'BOE consolidated text of Ley 37/1992, text view «Última actualización publicada el 25/11/2026», read on 2026-12-12.';
const RIRPF = 'BOE consolidated text of RD 439/2007 in the version «Modificación publicada el 28/02/2026» (the version list shows no modification between 28/02/2026 and 30/09/2026; the 2027 changes to arts. 109–110 apply from 1 January 2027), read on 2026-12-12.';

/** State IRPF instalment of individuals with economic activities (modelo 130). */
export const IRPF_WAVE3: Rule[] = [
  r({
    id: 'irpf.instalment.art110',
    statement: 'Quarterly instalment of an individual in estimación directa: 20 % of the net yield from 1 January to the end of the quarter, minus the instalments that should have been paid in the previous quarters of the year; never negative (a negative result is filed as a zero declaration). Filed in the first 20 days of April, July and October, and in January for Q4. The minoración of art. 110.3.c only applies when the previous year net yield was 12,000 € or less (the simulated individuals are above it) and the withholding deduction of art. 110.3.a only applies to professional activities (the simulated activity is retail trade, without withholdings).',
    value: 2000,
    citations: [{ source: 'Real Decreto 439/2007, Reglamento del IRPF, arts. 109.1, 110.1.a), 110.3 and 111.1 (version of 28/02/2026)', url: BOE_RIRPF_2026 }],
    verified: `${RIRPF} Art. 110.1.a): «el 20 por ciento del rendimiento neto correspondiente al período de tiempo transcurrido desde el primer día del año hasta el último día del trimestre a que se refiere el pago fraccionado», from which «se deducirán los pagos fraccionados que, en relación con estas actividades, habría correspondido ingresar en los trimestres anteriores del mismo año». Art. 110.3.c): minoración «Cuando la cuantía de los rendimientos netos de actividades económicas del ejercicio anterior sea igual o inferior a 12.000 euros». Art. 111.1: «Los tres primeros trimestres, entre el día 1 y el 20 de los meses de abril, julio y octubre»; «Cuarto trimestre, entre el día 1 y el 30 del mes de enero»; with no amount to pay, «los contribuyentes presentarán una declaración negativa».`,
    basis: 'official_text',
    reasoning: 'Art. 110.1.a) fixes 20 % of the cumulative net yield minus the instalments due in earlier quarters, and art. 111.1 makes a result without amount a zero declaration.',
  }),
];

/** VAT base reduction for uncollectible credits (art. 80 LIVA). */
export const VAT_WAVE3: Rule[] = [
  r({
    id: 'vat.bad_debt.art80',
    statement: 'The output VAT of an unpaid credit may be reduced when: a year has passed since accrual without collection (six months OR one year, at the creditor\'s choice, when its previous-year turnover was ≤ 6,010,121.04 €); the credit is recorded in the books; the buyer acts as a business, or the base is above 50 €; payment was claimed by court claim, notarial requirement or another reliable means (for public-entity debtors, a certificate of the entity replaces the claim). The reduction must be made within the six months after that period. Not reducible: secured credits, credits guaranteed by banks or covered by credit insurance (in the guaranteed or insured part; the simulator generates only credits fully covered, 100 % of the credit), credits between related parties. Partial payments are taken to include VAT in proportion. Without a stated choice between six months and one year, both readings are supported (ambiguity case).',
    citations: [{ source: 'Ley 37/1992, del IVA, art. 80.Cuatro and 80.Cinco', url: BOE_LIVA }],
    verified: `${LIVA} Art. 80.Cuatro: the base «podrá reducirse proporcionalmente cuando los créditos correspondientes a las cuotas repercutidas» are totally or partly uncollectible; 1.ª «Que haya transcurrido un año desde el devengo del Impuesto repercutido sin que se haya obtenido el cobro», for small creditors the period «podrá ser, de seis meses o un año»; 2.ª recorded in the Libros Registros; 3.ª buyer acting as business or base «sea superior a 50 euros»; 4.ª claim by court, notarial requirement or «cualquier otro medio que acredite fehacientemente la reclamación del cobro», for public debtors «una certificación expedida por el órgano competente del Ente público deudor». B): modification «en el plazo de los seis meses siguientes» to the end of that period. Art. 80.Cinco 1.ª: not for secured credits, credits guaranteed by credit institutions or covered by credit or surety insurance, credits between related parties (art. 79.Cinco); 4.ª partial payments include VAT in proportion.`,
    basis: 'official_text',
    reasoning: 'Art. 80.Cuatro sets the time, books, buyer and claim conditions and the six-month window; art. 80.Cinco excludes guaranteed and related-party credits and prorates partial payments.',
  }),
];

/** Navarra annual withholding summary (DF 174/1999 art. 90.2). */
export const NA_WHT_ANNUAL: Rule = r({
  id: 'wht.annual_summary',
  statement: 'The withholding agent files, in the following year, an annual summary of the withholdings and payments on account made during the previous year; with the payment-date rule, it covers income paid in the calendar year.',
  citations: [{ source: 'Decreto Foral 174/1999, Reglamento del IRPF de Navarra, art. 90.2', url: LEXNAVARRA_RIRPF }],
  verified: 'LexNavarra current text of DF 174/1999 (BON nº 98 of 06/08/1999 with «Nota de Vigencia» markers), read on 2026-12-12. Art. 90.2: the agent files «durante el año inmediato siguiente, un resumen anual de las retenciones e ingresos a cuenta efectuados durante el año anterior»; art. 68.1 ties the obligation to payment.',
  basis: 'official_text',
  reasoning: 'Art. 90.2 makes the annual summary cover the withholdings made in the previous year, and art. 68.1 makes them arise on payment.',
});

/** Gipuzkoa annual withholding summary (Diputación Foral modelo 190 page). */
export const SS_WHT_ANNUAL: Rule = r({
  id: 'wht.annual_summary',
  statement: 'The annual summary (modelo 190) is filed between 1 and 31 January of the following year and declares the amounts paid and withheld in the year of the declaration.',
  citations: [{ source: 'Diputación Foral de Gipuzkoa, modelo 190 (latest amendment Orden Foral 420/2026, BOG 30/11/2026)', url: GIPUZKOA_190 }],
  verified: 'Diputación Foral de Gipuzkoa modelo 190 page, read on 2026-12-12: «Entre el 1 y el 31 de enero del año posterior al de la declaración.» «Se declaran las cantidades pagadas y retenidas en el año de la declaración.»',
  basis: 'official_guidance',
  reasoning: 'The Diputación states that the 190 declares the amounts paid and withheld in the year, which is income paid in the calendar year.',
});

const LEXNAVARRA_LFIS = 'https://www.lexnavarra.navarra.es/detalle.asp?r=38307';
const LFIS = 'LexNavarra current text of Ley Foral 26/2016 del Impuesto sobre Sociedades (BON nº 251 of 31/12/2016, with «Nota de Vigencia» markers), arts. 18, 20 and 23 read verbatim on 2026-12-12.';

/** Navarra corporate income tax adjustments (Ley Foral 26/2016), wave 4. Hospitality, gifts and free depreciation are not generated. */
export const NA_CIT_WAVE4: Rule[] = [
  r({
    id: 'cit.nondeductible.lf26_23',
    statement: 'Navarra: not deductible are the corporate income tax expense, fines, criminal and administrative sanctions, enforcement-period and late-filing surcharges, and donations and gifts (liberalidades). Hospitality, travel and gifts to customers follow their own limits (art. 23.2) and are not generated.',
    citations: [{ source: 'Ley Foral 26/2016, del Impuesto sobre Sociedades de Navarra, art. 23.1.b), c) and e)', url: LEXNAVARRA_LFIS }],
    verified: `${LFIS} Art. 23.1.b): «Los derivados de la contabilización del Impuesto sobre Sociedades y del Impuesto Complementario.» 23.1.c): «Las multas y sanciones penales y administrativas, los recargos del período ejecutivo y el recargo por declaración extemporánea sin requerimiento previo.» 23.1.e): «Los donativos y liberalidades».`,
    basis: 'official_text',
    reasoning: 'Art. 23.1.b), c) and e) of the Navarra law list these expenses as non-deductible, as the State law does.',
  }),
  r({
    id: 'cit.impairment.lf26_20',
    statement: 'Navarra: an impairment of a receivable is deductible when, at the accrual of the tax, six months have passed since the due date, the debtor is in concurso or the debt is claimed in court; not deductible (unless in a judicial or arbitral procedure on their existence or amount): debts of public-law entities, losses for insolvency of related persons (unless in concurso with the liquidation phase opened) and global estimates of insolvency risk.',
    value: 6,
    citations: [{ source: 'Ley Foral 26/2016, del Impuesto sobre Sociedades de Navarra, art. 20', url: LEXNAVARRA_LFIS }],
    verified: `${LFIS} Art. 20: a) «Que haya transcurrido el plazo de seis meses desde el vencimiento de la obligación.» b) «Que el deudor esté declarado en situación de concurso.» d) obligations «reclamadas judicialmente». Not deductible «excepto cuando sean objeto de un procedimiento judicial o arbitral que verse sobre su existencia o cuantía»: «Los adeudados por entidades de Derecho público», losses for «personas o entidades vinculadas con el acreedor», «Las pérdidas basadas en estimaciones globales del riesgo de insolvencias de clientes y deudores».`,
    basis: 'official_text',
    reasoning: 'Art. 20 of the Navarra law sets the same three circumstances and excludes public-law debtors, related parties and global estimates.',
  }),
];

const BOE_PGC = 'https://www.boe.es/buscar/act.php?id=BOE-A-2007-19884';

/** PGC lease accounting, wave 4 (lessee side). The tax rule of LIS art. 106 is not used (not read). */
export const PGC_WAVE4: Rule[] = [
  r({
    id: 'pgc.lease.nrv8',
    statement: 'Lessee: a lease that transfers substantially all risks and rewards (presumed when there is a purchase option and no reasonable doubt it will be exercised) is a finance lease: asset and financial liability at the lower of the fair value of the asset and the present value of the minimum payments, discounted at the implicit interest rate; the finance charge is spread over the term with the effective interest method. An operating lease is an expense of the period in which it accrues.',
    citations: [{ source: 'Real Decreto 1514/2007, PGC, segunda parte, NRV 8ª.1.1, 8ª.1.2 and 8ª.2', url: BOE_PGC }],
    verified: 'BOE consolidated text of RD 1514/2007, «Última actualización publicada el 21/12/2024», NRV 8ª read verbatim on 2026-12-12. 1.1: «se transfieren sustancialmente todos los riesgos y beneficios inherentes a la propiedad del activo objeto del contrato»; presumption «cuando no existan dudas razonables de que se va a ejercitar dicha opción». 1.2: «un pasivo financiero por el mismo importe, que será el menor entre el valor razonable del activo arrendado y el valor actual al inicio del arrendamiento de los pagos mínimos acordados»; «se utilizará el tipo de interés implícito del contrato»; «La carga financiera total se distribuirá a lo largo del plazo del arrendamiento» «aplicando el método del tipo de interés efectivo». 2: operating lease payments are «gasto del ejercicio en el que los mismos se devenguen».',
    basis: 'official_text',
    reasoning: 'NRV 8ª.1.2 fixes the liability as the lower of fair value and present value at the implicit rate and the effective interest method; NRV 8ª.2 expenses operating leases as they accrue.',
  }),
];
