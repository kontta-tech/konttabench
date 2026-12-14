/**
 * Wave 7 rules (2026-12-12), read verbatim: Ley 37/1992 arts. 75–76, Ley 27/2014 art. 21 (1, 10, 11) and the PGC
 * tercera parte, norma 9ª (estado de flujos de efectivo) with its model.
 */
import { r } from './common';
import type { Rule } from './types';

const BOE_LIVA = 'https://www.boe.es/buscar/act.php?id=BOE-A-1992-28740';
const BOE_LIS = 'https://www.boe.es/buscar/act.php?id=BOE-A-2014-12328';
const BOE_PGC = 'https://www.boe.es/buscar/act.php?id=BOE-A-2007-19884';
const BOE_RIRPF = 'https://www.boe.es/buscar/act.php?id=BOE-A-2007-6820';
const BOE_LIRPF = 'https://www.boe.es/buscar/act.php?id=BOE-A-2006-20764';
const BOE_IGIC = 'https://www.boe.es/buscar/act.php?id=BOC-j-2025-90249';
const LIVA_V = 'BOE consolidated text of Ley 37/1992 (text view, p=20261125) read verbatim on 2026-12-12.';
const RIRPF_V = 'BOE consolidated text of RD 439/2007 («Última actualización, publicada el 25/11/2026») read verbatim on 2026-12-12; the RDL 38/2026 change to art. 85 enters into force on 1 January 2027 and does not affect 2026.';
const LIRPF_V = 'BOE consolidated text of Ley 35/2006 («Última actualización, publicada el 25/11/2026») read verbatim on 2026-12-12.';
const IGIC_V = 'BOE consolidated text of Decreto Legislativo 1/2025 de Canarias (texto refundido IGIC y AIEM; «Última actualización publicada el 07/04/2026», flagged «última actualización en proceso») read verbatim on 2026-12-12.';

export const VAT_WAVE7: Rule[] = [
  r({
    id: 'vat.accrual.art75',
    statement: 'VAT accrues on deliveries of goods when they are put at the disposal of the acquirer, on services when they are rendered, on continuous supplies when each part of the price becomes payable, and on advance payments when they are collected, for the amounts actually received (not for advances on exempt intra-EU deliveries). The invoice date does not move the accrual.',
    citations: [{ source: 'Ley 37/1992, del IVA, art. 75.Uno.1º, 2º, 7º and 75.Dos', url: BOE_LIVA }],
    verified: 'BOE consolidated text of Ley 37/1992 (text view, p=20261125) read verbatim on 2026-12-12. Art. 75.Uno: «Se devengará el Impuesto: 1.º En las entregas de bienes, cuando tenga lugar su puesta a disposición del adquirente»; «2.º En las prestaciones de servicios, cuando se presten, ejecuten o efectúen las operaciones gravadas.»; 7.º «en el momento en que resulte exigible la parte del precio que comprenda cada percepción». 75.Dos: «en las operaciones sujetas a gravamen que originen pagos anticipados anteriores a la realización del hecho imponible» it accrues «en el momento del cobro total o parcial del precio por los importes efectivamente percibidos»; «Lo dispuesto en el párrafo anterior no será aplicable a las entregas de bienes comprendidas en el artículo 25 de esta Ley.»',
    basis: 'official_text',
    reasoning: 'Art. 75 ties accrual to delivery, performance, exigibility of each part of the price or collection of an advance, never to the invoice date.',
  }),
  r({
    id: 'vat.exempt.residential_lease',
    statement: 'Leases of buildings used exclusively as dwellings are exempt, together with garages and annexes leased jointly with the dwelling; the exemption does not cover leases of land for parking, leases of buildings to be sublet (outside the public-housing and special-regime cases) or leases of premises for a business, which are taxed at the general rate.',
    citations: [{ source: 'Ley 37/1992, del IVA, art. 20.Uno.23º b) and its exceptions a´) and f´)', url: BOE_LIVA }],
    verified: `${LIVA_V} Art. 20.Uno: «Estarán exentas de este impuesto las siguientes operaciones:»; 23º b): «Los edificios o partes de los mismos destinados exclusivamente a viviendas o a su posterior arrendamiento» by public housing entities or companies in the special regime; «La exención se extenderá a los garajes y anexos accesorios a las viviendas y los muebles, arrendados conjuntamente con aquéllos.» «La exención no comprenderá:» a´) «Los arrendamientos de terrenos para estacionamientos de vehículos.»; f´) «Los arrendamientos de edificios o parte de los mismos para ser subarrendados, con excepción de los realizados de acuerdo con lo dispuesto en la letra b) anterior.»`,
    basis: 'official_text',
    reasoning: 'Art. 20.Uno.23º b) exempts dwelling leases and garages leased with them; exceptions a´) and f´) exclude parking land and leases for subletting, and premises leases are not dwellings, so they bear 21 %.',
    note: 'The generator uses unfurnished dwellings leased to individuals for their own home, so exception e´) (furnished, hotel services or 30 nights) never arises; the lessee for subletting is a private company, not a public-housing entity or a special-regime company.',
  }),
  r({
    id: 'vat.deduction.art94',
    statement: 'Input VAT is deductible only insofar as the goods and services are used in taxed (sujetas y no exentas) operations or the exempt operations listed in art. 94.Uno.1º c); a business whose only operations are exempt dwelling leases deducts nothing.',
    citations: [{ source: 'Ley 37/1992, del IVA, art. 94.Uno', url: BOE_LIVA }],
    verified: `${LIVA_V} Art. 94.Uno: taxpayers «podrán deducir las cuotas … en la medida en que los bienes o servicios, cuya adquisición o importación determinen el derecho a la deducción, se utilicen por el sujeto pasivo en la realización de las siguientes operaciones:» 1º a) «Las entregas de bienes y prestaciones de servicios sujetas y no exentas del Impuesto sobre el Valor Añadido.»; c) «Las operaciones exentas en virtud de lo dispuesto en los artículos 20 bis, 21, 22, 23, 24 y 25 de esta Ley».`,
    basis: 'official_text',
    reasoning: 'Art. 94.Uno grants the deduction only for inputs used in taxed operations or in the exempt operations of arts. 20 bis–25; art. 20 exemptions are not in that list, so a lessor of dwellings only deducts nothing.',
    note: 'Deduction is asked only when every operation of the quarter is an exempt dwelling lease; mixed quarters need the prorrata (arts. 102–106), which this family does not ask for.',
  }),
];

export const CIT_WAVE7: Rule[] = [
  r({
    id: 'cit.participation_exemption.art21',
    statement: 'Dividends are exempt when the holding is at least 5 % and is held without interruption for one year before the dividend is payable (or kept afterwards to complete it); for non-resident subsidiaries the profits must have borne a foreign tax similar to corporate tax at a nominal rate of at least 10 %. The exempt amount is reduced by 5 % as management expenses (95 % exempt), unless the recipient (net turnover of the previous period below 40 M €, not patrimonial, not previously in a group or holding 5 %) receives it from a subsidiary created after 1 January 2021 that it has wholly owned since incorporation, in the periods ending in the 3 years following the year of incorporation.',
    value: 9500,
    citations: [{ source: 'Ley 27/2014, del IS, art. 21.1, 21.10 and 21.11', url: BOE_LIS }],
    verified: 'BOE consolidated text of Ley 27/2014 (text view) read verbatim on 2026-12-12. 21.1: «Estarán exentos los dividendos o participaciones en beneficios de entidades, cuando se cumplan los siguientes requisitos:» a) participation «al menos, del 5 por ciento», possessed «de manera ininterrumpida durante el año anterior al día en que sea exigible el beneficio que se distribuya o, en su defecto, se deberá mantener posteriormente durante el tiempo necesario para completar dicho plazo»; b) foreign tax «a un tipo nominal de, al menos, el 10 por ciento». 21.10: the amount «se reducirá, a efectos de la aplicación de dicha exención, en un 5 por ciento en concepto de gastos de gestión». 21.11: not applicable when a) the recipient\'s turnover «sea inferior a 40 millones de euros», b) the subsidiary was «constituida con posterioridad al 1 de enero de 2021» wholly owned since incorporation, c) received in periods that «concluyan en los 3 años inmediatos y sucesivos al año de constitución».',
    basis: 'official_text',
    reasoning: 'Art. 21.1 sets the 5 %, one-year and 10 % foreign-tax conditions, 21.10 cuts the exemption to 95 % and 21.11 restores 100 % for the listed new wholly owned subsidiaries.',
    note: 'The generator states that the recipient is not an entidad patrimonial, did not belong to a group and held no 5 % stake before incorporating a new subsidiary (21.11 a) i–iii), and only uses foreign subsidiaries taxed at a nominal rate of at least 10 %.',
  }),
  r({
    id: 'cit.related_party.art18',
    statement: 'Operations between related parties are valued at market value. An entity and a partner holding at least 25 % are related. When the entity sells to such a partner below market value, its taxable base is increased by the difference, and the part of the difference matching the partner\'s percentage is a return on own funds for the entity (participation in profits for the partner).',
    citations: [{ source: 'Ley 27/2014, del IS, art. 18.1, 18.2 a) and last paragraph, 18.11 a)', url: BOE_LIS }],
    verified: 'BOE consolidated text of Ley 27/2014 (text view) read verbatim on 2026-12-12. 18.1: «Las operaciones efectuadas entre personas o entidades vinculadas se valorarán por su valor de mercado.» 18.2: «Se considerarán personas o entidades vinculadas las siguientes:» a) «Una entidad y sus socios o partícipes.»; «la participación deberá ser igual o superior al 25 por ciento.» 18.11: «En aquellas operaciones en las que se determine que el valor convenido es distinto del valor de mercado» … a) «Cuando la diferencia fuese a favor del socio o partícipe, la parte de la misma que se corresponda con el porcentaje de participación en la entidad se considerará como retribución de fondos propios para la entidad y como participación en beneficios para el socio.»',
    basis: 'official_text',
    reasoning: 'Art. 18.1 imposes market value between an entity and a 25 % partner (18.2 a), so the entity\'s income rises by the shortfall; 18.11 a) treats the partner\'s percentage of the difference as a distribution of profits.',
    note: 'The generator states the market value, that the partner is not a director and has no other relation listed in 18.2, and only builds sales to the partner below market value (a difference in favour of the partner, letter a); purchases from the partner above market value, which would correct the asset\'s value and its later amortisation rather than the year\'s income, are not generated. The treatment of the part above the partner\'s percentage is not asked.',
  }),
];

export const IRPF_WAVE7: Rule[] = [
  r({
    id: 'irpf.payroll_withholding.procedure',
    statement: 'General withholding on employment income (2026): base = expected annual pay (excluding employer pension-plan contributions and arrears of earlier years) − employee social security contributions − 2,000 € other expenses − the art. 20 reduction (nil above 19,747.50 € of net income); personal minimum 5,550 € (under 65); cuota = scale of art. 85.1 on the base − the same scale on the minimum (never negative); rate = cuota / pay × 100 with two decimals; each payment\'s withholding = rate × that payment.',
    citations: [
      { source: 'Real Decreto 439/2007, RIRPF, arts. 80.1, 82, 83, 84, 85.1 and 86.1', url: BOE_RIRPF },
      { source: 'Ley 35/2006, LIRPF, arts. 19.2 a) and f), 20 and 57.1', url: BOE_LIRPF },
    ],
    verified: `${RIRPF_V} ${LIRPF_V} RIRPF 80.1.1º: «Con carácter general, el tipo de retención que resulte según el artículo 86»; 82: steps 1ª–4ª (base art. 83, minimum art. 84, cuota art. 85, rate art. 86) and 5ª «El importe de la retención será el resultado de aplicar el tipo de retención a la cuantía total»; 83.2 excludes «contribuciones empresariales a los planes de pensiones» and «los atrasos que corresponda imputar a ejercicios anteriores»; 83.3 b) «En las cotizaciones a la Seguridad Social», c) the expenses of LIRPF 19.2 f) («En concepto de otros gastos distintos de los anteriores, 2.000 euros anuales»), d) the reduction («iguales o inferiores a 14.852 euros: 7.302 euros» … «comprendidos entre 17.673,52 y 19.747,5 euros»); LIRPF 57.1 «El mínimo del contribuyente será, con carácter general, de 5.550 euros anuales»; 85.1 scale: 0–12.450 at 19 %, 12.450 (cuota 2.365,50) at 24 %, 20.200 (4.225,50) at 30 %, 35.200 (8.725,50) at 37 %, 60.000 (17.901,50) at 45 %, 300.000 (125.901,50) at 47 %; 85.1.2º the same scale on the minimum, result not negative; 86.1 the rate «se expresará con dos decimales».`,
    basis: 'official_text',
    reasoning: 'Arts. 82–86 RIRPF define base, minimum, cuota and rate step by step; with pay above 35,200 € none of the low-pay rules (art. 20 reduction, 85.3 reduction, 85.4 cap of 43 %, 86.1 housing reduction) applies.',
    note: 'The generator uses single employees under 65 without descendants, ascendants or disability, indefinite contracts and pay of 36,000–150,000 €, so arts. 81 (limits), 85.3, 85.4 and the 86.1 housing and 86.2 minimum rates never apply. Social security contributions are stated in the payroll file (their 2026 rates were not read).',
  }),
  r({
    id: 'irpf.payroll_withholding.rate_rounding',
    statement: 'Benchmark convention stated in every prompt: the withholding rate is rounded to two decimals, half away from zero, before it is applied to the pay.',
    citations: [{ source: 'Real Decreto 439/2007, RIRPF, art. 86.1', url: BOE_RIRPF }],
    verified: `${RIRPF_V} Art. 86.1: the rate «se expresará con dos decimales»; the text does not say how the third decimal is treated.`,
    basis: 'convention',
    reasoning: 'Art. 86.1 requires two decimals without fixing the rounding mode, so the prompt states it and the answer does not depend on an unstated choice.',
  }),
];

export const IGIC_WAVE7: Rule[] = [
  r({
    id: 'igic.rate.zero',
    statement: 'Zero IGIC rate for deliveries of drinking water, bread, flours for human consumption, gofio and milk.',
    value: 0,
    effective_to: '2026-09-30',
    citations: [{ source: 'Decreto Legislativo 1/2025, texto refundido IGIC y AIEM, art. 33.Uno.1º–6º', url: BOE_IGIC }],
    verified: `${IGIC_V} Art. 33.Uno: «El tipo de gravamen cero será aplicable a las entregas e importaciones de los siguientes bienes:» 1º «Las aguas aptas para la alimentación humana o animal o para el riego»; 2º «El pan común o especial.»; 4º «Las harinas aptas para la alimentación humana.»; 5º «El gofio de trigo, maíz o de mezcla de cereales.»; 6º the listed types of milk.`,
    basis: 'official_text',
    reasoning: 'Art. 33.Uno lists water, bread, flours, gofio and milk at the zero rate.',
    note: 'Q4 2026 is not covered, as for the general rate: the consolidation is flagged as being updated.',
  }),
  r({
    id: 'igic.rate.increased_15',
    statement: 'Increased IGIC rate of 15 % for deliveries of cigars priced above 2.5 € per unit and of jewellery and precious stones.',
    value: 1500,
    effective_to: '2026-09-30',
    citations: [{ source: 'Decreto Legislativo 1/2025, texto refundido IGIC y AIEM, art. 36.Uno a) and c)', url: BOE_IGIC }],
    verified: `${IGIC_V} Art. 36.Uno: «El tipo de gravamen incrementado del 15 por ciento será aplicable a las entregas e importaciones de los siguientes bienes:» a) «Cigarros puros con precio superior a 2,5 euros por unidad.»; c) «Joyas, alhajas, piedras preciosas y semipreciosas, perlas naturales y cultivadas».`,
    basis: 'official_text',
    reasoning: 'Art. 36.Uno a) and c) put premium cigars and jewellery at 15 %.',
  }),
  r({
    id: 'igic.small_business',
    statement: 'Individuals established in Canarias whose total volume of operations (without IGIC) in the previous calendar year did not exceed 30,000 € are in the special regime of the small entrepreneur unless they waived it; their deliveries and services are exempt (no IGIC charged). The regime does not cover retailers\' deliveries of goods in their commercial activity.',
    value: 3_000_000,
    effective_to: '2026-09-30',
    citations: [{ source: 'Decreto Legislativo 1/2025, texto refundido IGIC y AIEM, arts. 89 and 90', url: BOE_IGIC }],
    verified: `${IGIC_V} Arts. 89 and 90 read in full. 89.1: «Estarán incluidos en el régimen especial del pequeño empresario o profesional, salvo renuncia, los sujetos pasivos personas físicas establecidos en el territorio de aplicación del impuesto, cuyo volumen total de operaciones realizadas durante el año natural anterior, en el conjunto de sus actividades empresariales o profesionales, no hubiera excedido de» 30.000 euros (the 50.000 € wording of Decreto-ley 3/2026 applies from 1 January 2027; the «Redacción anterior» reads 30.000 euros); a start of activity in the previous year is annualised and the volume excludes IGIC; 89.2 waiver (express or by filing the first-quarter return), 3 years minimum; 89.3 excludes those above the limit and those whose operations are exclusively exempt; 90.1 their deliveries and services «estarán exentas del Impuesto General Indirecto Canario.»; 90.2 a) the regime does not apply to retailers\' deliveries of goods in their commercial activity.`,
    basis: 'official_text',
    reasoning: 'Art. 89.1 includes individuals with previous-year volume up to 30,000 € in 2026 (50,000 € only from 2027) unless they waived it, and art. 90.1 exempts their operations.',
    note: 'The generator applies it only to individual engineers and consultants with general-rate services, active for several years and with no waiver, so the retail exclusion (90.2 a), the annualisation and the waiver never arise; the goods cases are wholesale sales by companies.',
  }),
];

export const PGC_WAVE7: Rule[] = [
  r({
    id: 'pgc.cash_flow.operating',
    statement: 'Cash flows from operating activities (EFE, indirect presentation of the PGC model): 1. result before tax; 2. adjustments for items without cash flow (depreciation, impairment, changes in provisions) and removal of financial income (−) and financial expenses (+); 3. changes in working capital (increase in inventories or receivables −, increase in payables +); 4. other operating cash flows (interest paid −, interest and dividends received +, corporate income tax paid −); 5. total = 1 + 2 + 3 + 4.',
    citations: [{ source: 'Real Decreto 1514/2007, PGC, tercera parte, norma 9ª and the model of the estado de flujos de efectivo (A) 1–5)', url: BOE_PGC }],
    verified: 'BOE consolidated text of RD 1514/2007 («Última actualización publicada el 21/12/2024») read verbatim on 2026-12-12. Norma 9ª: «el resultado del ejercicio antes de impuestos será objeto de corrección para eliminar los gastos e ingresos» that do not generate cash flows, such as «Correcciones valorativas, tales como amortizaciones, pérdidas por deterioro de valor»; «Los cambios en el capital corriente que tengan su origen en una diferencia en el tiempo»; «Los flujos de efectivo por intereses» and «Los flujos de efectivo por impuesto sobre beneficios». Model A): «1. Resultado del ejercicio antes de impuestos.» «2. Ajustes del resultado.» «3. Cambios en el capital corriente.» «4. Otros flujos de efectivo de las actividades de explotación.» «5. Flujos de efectivo de las actividades de explotación».',
    basis: 'official_text',
    reasoning: 'Norma 9ª and the model build operating cash flow from the result before tax, non-cash and financial adjustments, working-capital changes and interest and tax actually paid or received.',
  }),
  r({
    id: 'pgc.equity_changes.norma8',
    statement: 'Statement of changes in equity: total recognised income and expense = result of the year + income and expense recognised directly in equity − transfers to profit and loss; closing equity = opening equity + total recognised income and expense + capital increases − capital reductions − dividends distributed + other changes.',
    citations: [{ source: 'Real Decreto 1514/2007, PGC, tercera parte, norma 8ª and the model of the estado de cambios en el patrimonio neto', url: BOE_PGC }],
    verified: 'BOE consolidated text of RD 1514/2007 («Última actualización publicada el 21/12/2024») read verbatim on 2026-12-12. Norma 8ª: «El estado de cambios en el patrimonio neto tiene dos partes.» The first records a) «El resultado del ejercicio de la cuenta de pérdidas y ganancias.» b) income and expense that «deban imputarse directamente al patrimonio neto de la empresa.» c) «Las transferencias realizadas a la cuenta de pérdidas y ganancias»; the second, «Estado total de cambios en el patrimonio neto», a) «El saldo total de los ingresos y gastos reconocidos.» b) «Las variaciones originadas en el patrimonio neto por operaciones con los socios o propietarios de la empresa» c) «Las restantes variaciones». Model: «TOTAL DE INGRESOS Y GASTOS RECONOCIDOS (A + B + C)»; «II. Operaciones con socios o propietarios.» «1. Aumentos de capital.» «2. ( - ) Reducciones de capital.» «4. ( - ) Distribución de dividendos.»',
    basis: 'official_text',
    reasoning: 'Norma 8ª and its model add the result, direct equity items and transfers into total recognised income, then add operations with owners (capital increases, minus reductions and dividends) to reach closing equity.',
  }),
];
