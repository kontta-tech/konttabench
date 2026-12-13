/**
 * Foral and Canarias wave (2026-12-13): rules read in the consolidated texts of the Diputaciones Forales of Bizkaia,
 * Álava and Gipuzkoa, the Hacienda Foral de Navarra, the BOE (Concierto, Convenio, RGAT, Ley 20/1991) and the
 * Agencia Tributaria Canaria. Quoted fragments are copied from those texts.
 */
import { VERIFIED_ON_FORAL, r } from './common';
import type { Rule } from './types';

const R = (s: Parameters<typeof r>[0]): Rule => r({ ...s, verified_on: VERIFIED_ON_FORAL });

// --- Bizkaia -------------------------------------------------------------------------------------------------
export const BI_RIRPF = 'https://www.bizkaia.eus/documents/880307/15187815/ca_47_2014.pdf/c17e2f7e-e4dd-789c-235e-21add02afe5e';
const BI_RIRPF_READ = 'Diputación Foral de Bizkaia consolidated text of Decreto Foral 47/2014, Reglamento del IRPF («Última modificación normativa: 23/03/2026»), linked from «Normativa vigente – IRPF» on bizkaia.eus, read on 2026-12-13.';

export const BI_WITHHOLDING: Rule[] = [
  R({
    id: 'wht.timing.payment',
    statement: 'The obligation to withhold arises when the income is paid; withholdings are declared for the calendar quarter in which the income was paid, in the first 25 days of April, July, October and January.',
    citations: [{ source: 'Decreto Foral 47/2014, Reglamento del IRPF de Bizkaia, arts. 85.1 and 106.2', url: BI_RIRPF }],
    verified: `Art. 85.1: «Con carácter general, la obligación de retener o ingresar a cuenta nacerá en el momento en que se satisfagan o abonen las rentas correspondientes»; art. 106.2: declaration «en los primeros veinticinco días naturales de los meses de abril, julio, octubre y enero» of the amounts «que correspondan por el trimestre natural inmediato anterior e ingresar su importe en la Diputación Foral de Bizkaia». ${BI_RIRPF_READ}`,
    basis: 'official_text',
    reasoning: 'Art. 85.1 DF 47/2014 ties the obligation to payment and art. 106.2 sets the quarterly return: income is declared in the quarter in which it is paid, as in the State, Álava, Gipuzkoa and Navarra.',
  }),
  R({
    id: 'wht.rate.professional',
    statement: 'Withholding on professional activity income: 15 % (7 % at the start of activity, not used).',
    value: 1500,
    citations: [{ source: 'Decreto Foral 47/2014, Reglamento del IRPF de Bizkaia, art. 94.1', url: BI_RIRPF }],
    verified: `Art. 94.1: «Cuando los rendimientos sean contraprestación de una actividad profesional, se aplicará el tipo de retención del 15 por 100 sobre los ingresos íntegros satisfechos»; 7 % «en el período impositivo de inicio de actividades y en los dos siguientes» only after the professional communicates it to the payer. ${BI_RIRPF_READ}`,
    basis: 'official_text',
    reasoning: 'Simulated professionals are established ones and make no start-of-activity communication, so the general 15 % applies.',
  }),
  R({
    id: 'wht.rate.rent',
    statement: 'Withholding on rent of urban property: 19 % of the rent without VAT.',
    value: 1900,
    citations: [{ source: 'Decreto Foral 47/2014, Reglamento del IRPF de Bizkaia, art. 99', url: BI_RIRPF }],
    verified: `Art. 99: «La retención a practicar sobre los rendimientos procedentes del arrendamiento o subarrendamiento de inmuebles urbanos, cualquiera que sea su calificación, será el resultado de aplicar el porcentaje del 19 por 100 sobre todos los conceptos que se satisfagan al arrendador, excluido el Impuesto sobre el Valor Añadido». ${BI_RIRPF_READ}`,
    basis: 'official_text',
    reasoning: 'Business premises are urban property: 19 % on the rent without VAT.',
  }),
  R({
    id: 'wht.annual_summary',
    statement: 'The withholding agent files between 1 and 31 January an annual summary of the withholdings and payments on account made in the previous year; with the payment-date rule, it covers income paid in the calendar year.',
    citations: [{ source: 'Decreto Foral 47/2014, Reglamento del IRPF de Bizkaia, art. 106.3', url: BI_RIRPF }],
    verified: `Art. 106.3: the agent «deberá presentar, en el plazo comprendido entre el día 1 y el 31 del mes de enero, un resumen anual de las retenciones e ingresos a cuenta efectuados en el año inmediato anterior»; art. 85.1 ties the obligation to payment. ${BI_RIRPF_READ}`,
    basis: 'official_text',
    reasoning: 'Art. 106.3 makes the annual summary cover the withholdings made in the previous year, and art. 85.1 makes them arise on payment.',
  }),
];

// --- Álava ---------------------------------------------------------------------------------------------------
export const VI_RIRPF = 'https://web.araba.eus/documents/d/araba/indice-reglamento_irpf_cas-5-pdf';
const VI_RIRPF_READ = 'Diputación Foral de Álava consolidated text of Decreto Foral 40/2014 (last amending norm listed: Decreto Foral 19/2026, BOTHA nº 60 de 27-5-26), linked from «Normativa tributaria actual» on web.araba.eus, read on 2026-12-13.';

export const VI_WHT_ANNUAL: Rule = R({
  id: 'wht.annual_summary',
  statement: 'The withholding agent files during January an annual summary of the withholdings and payments on account made in the previous year; with the payment-date rule, it covers income paid in the calendar year.',
  citations: [{ source: 'Decreto Foral 40/2014, Reglamento del IRPF de Álava, arts. 81.1 and 104.2', url: VI_RIRPF }],
  verified: `Art. 104.2: the agent «deberá presentar, durante el mes de enero de cada año, un resumen anual de las retenciones e ingresos a cuenta efectuados en el año inmediato anterior»; art. 81.1: «la obligación de retener o ingresar a cuenta nacerá en el momento en que se satisfagan o abonen las rentas correspondientes». ${VI_RIRPF_READ}`,
  basis: 'official_text',
  reasoning: 'Art. 104.2 makes the annual summary cover the withholdings made in the previous year, and art. 81.1 makes them arise on payment.',
});

// --- Concierto and Convenio: import VAT and the OSS ------------------------------------------------------------
const CONCIERTO = 'https://www.boe.es/buscar/act.php?id=BOE-A-2002-9969';
const CONVENIO = 'https://www.boe.es/buscar/act.php?id=BOE-A-1990-31117';
const CONCIERTO_READ = 'BOE consolidated text of Ley 12/2002 (PDF, «Última modificación: 30 de abril de 2025») read on 2026-12-13.';
const CONVENIO_READ = 'BOE consolidated text of Ley 28/1990 (PDF, «Última modificación: 25 de julio de 2025») read on 2026-12-13.';

/** País Vasco (Álava, Bizkaia, Gipuzkoa). */
export const CONCIERTO_VAT_EXTRA: Rule[] = [
  R({
    id: 'vat.foral.import',
    statement: 'Import VAT is regulated, managed and collected by the State (customs); the importer deducts it under the State rules in the VAT return it files with its Diputación Foral (a company below 12 M € pays all its VAT there).',
    citations: [
      { source: 'Ley 12/2002, Concierto Económico con el País Vasco, art. 5.Primera', url: CONCIERTO },
      { source: 'Ley 12/2002, Concierto Económico, arts. 26 and 27.Uno, regla Tercera', url: CONCIERTO },
    ],
    verified: `Art. 5: «Constituirán competencias exclusivas del Estado las siguientes: Primera. La regulación, gestión, inspección, revisión y recaudación de los derechos de importación y de los gravámenes a la importación en los Impuestos Especiales y en el Impuesto sobre el Valor Añadido.» Art. 26: VAT «se regirá por las mismas normas sustantivas y formales establecidas en cada momento por el Estado». Art. 27.Uno.Tercera: companies whose volume «no hubiera excedido de 12 millones de euros tributarán en todo caso … a la Diputación Foral correspondiente cuando su domicilio fiscal esté situado en el País Vasco». ${CONCIERTO_READ}`,
    basis: 'official_text',
    reasoning: 'The State levies import VAT (art. 5.Primera); its base and the deduction period follow the State VAT rules (art. 26), applied in the return the small company files with its Diputación (art. 27.Uno.Tercera), so the figures are the State ones.',
  }),
  R({
    id: 'vat.foral.oss',
    statement: 'The Union OSS scheme (destination taxation of B2C electronic services) of a business identified in Spain is levied by the administration that holds the inspection competence over it: for a small company paying all its VAT to its Diputación Foral, that Diputación. Place of supply and the 10,000 € limit follow the State rules.',
    citations: [
      { source: 'Ley 12/2002, Concierto Económico, arts. 26, 27.Siete and 29.Seis.a)', url: CONCIERTO },
    ],
    verified: `Art. 27.Siete: the exacción of the special scheme for services to «destinatarios que no tengan la condición de empresarios o profesionales … instrumentalizados mediante el mecanismo de ventanilla única, cuando España sea el Estado miembro de identificación, corresponderá a la Administración del Estado o a la Diputación Foral que ostente la competencia inspectora sobre los empresarios o profesionales … que hayan optado por la aplicación de dichos regímenes, de acuerdo con las reglas establecidas en el apartado Seis del artículo 29». Art. 29.Seis.a): «La inspección de los sujetos pasivos que deban tributar exclusivamente a las Diputaciones Forales … se llevará a cabo por las inspecciones de los tributos de cada una de dichas Administraciones». Art. 26: same substantive rules as the State. ${CONCIERTO_READ}`,
    basis: 'official_text',
    reasoning: 'A small company domiciled in the territory pays all its VAT to its Diputación, which therefore inspects it (art. 29.Seis.a) and levies its OSS VAT (art. 27.Siete); where the services are located and the OSS base follow the State rules (art. 26).',
  }),
];

/** Navarra. */
export const CONVENIO_VAT_EXTRA: Rule[] = [
  R({
    id: 'vat.foral.import',
    statement: 'Import VAT is regulated, managed and collected by the State (customs); its deduction, whichever administration levied it, takes effect against both administrations, so the importer deducts it in its Navarra VAT return under the State rules.',
    citations: [
      { source: 'Ley 28/1990, Convenio Económico con Navarra, art. 3.1', url: CONVENIO },
      { source: 'Ley 28/1990, Convenio Económico, arts. 32 and 33.11', url: CONVENIO },
    ],
    verified: `Art. 3.1: «Corresponderá, en todo caso, al Estado la regulación, gestión, liquidación, recaudación, inspección y revisión de los derechos de importación y los gravámenes a la importación en los Impuestos Especiales y en el Impuesto sobre el Valor Añadido.» Art. 33.11: «Las deducciones que proceda practicar por el Impuesto sobre el Valor Añadido soportado o satisfecho por los sujetos pasivos, cualquiera que sea la Administración a la que hubiera correspondido su exacción, surtirán efectos frente a ambas Administraciones». Art. 32: Navarra applies «los mismos principios básicos, normas sustantivas y formales vigentes en cada momento en territorio del Estado». ${CONVENIO_READ}`,
    basis: 'official_text',
    reasoning: 'The State levies import VAT (art. 3.1) and the deduction of VAT paid to another administration takes effect in the Navarra return (art. 33.11), under the State base and deduction rules (art. 32).',
  }),
  R({
    id: 'vat.foral.oss',
    statement: 'The Union OSS scheme of a business identified in Spain is levied by the administration that holds the inspection competence over it: for a small company paying all its VAT to Navarra, the Comunidad Foral. Place of supply and the 10,000 € limit follow the State rules.',
    citations: [{ source: 'Ley 28/1990, Convenio Económico, arts. 32, 33.12 and 34, regla 7.ª a)', url: CONVENIO }],
    verified: `Art. 33.12: the exacción of the special scheme for services to «destinatarios que no tengan la condición de empresarios o profesionales … instrumentalizados mediante el mecanismo de ventanilla única, cuando España sea el Estado miembro de identificación, corresponderá a la Administración que, de acuerdo con lo establecido en la regla 7.ª del artículo 34, ostente la competencia inspectora»; art. 34, regla 7.ª a): «La inspección de los sujetos pasivos que deban tributar exclusivamente a la Administración de la Comunidad Foral de Navarra … se llevará a cabo por las Inspecciones de los Tributos de cada una de dichas Administraciones». ${CONVENIO_READ}`,
    basis: 'official_text',
    reasoning: 'A small company domiciled in Navarra pays all its VAT to Navarra, which inspects it (art. 34.7.ª a) and levies its OSS VAT (art. 33.12); the OSS rules themselves are the State ones (art. 32).',
  }),
];

// --- Informative returns: 347 (or F-50) and 349 ---------------------------------------------------------------
const GIP_DF47 = 'https://www.gipuzkoa.eus/documents/2456431/null/DF%2047-2013%20(2026).pdf/550c41c4-559d-808c-e123-b14fed696801';
const GIP_DF47_READ = 'Diputación Foral de Gipuzkoa «Texto vigente» of Decreto Foral 47/2013, Reglamento de obligaciones tributarias formales (file «DF 47-2013 (2026)», last amending norm listed: Decreto Foral-Norma 2/2026), read on 2026-12-13.';
const GIP_OF126 = 'https://www.gipuzkoa.eus/documents/2456431/2530153/126+2020+FA.pdf/812fa3a0-5a6c-6ca5-d041-d7dd1c3efb6d';
const GIP_OF126_READ = 'Orden Foral 126/2020 (modelo 349) as published in the BOG nº 55 of 23-03-2020, linked from the Diputación\'s modelo 349 page, read on 2026-12-13 (its later amendment, Orden Foral 22/2021, only changes fields of the form annex).';
const NAV_DF69 = 'https://www.navarra.es/es/web/normativa-hacienda/-/regulaci%C3%B3n-de-la-declaraci%C3%B3n-anual-de-operaciones-con-terceras-personas-df-69/2010-de-8-de-noviembre-';
const NAV_OF177 = 'https://www.navarra.es/es/web/normativa-hacienda/-/modelo-f50.-declaraci%C3%B3n-anual-de-operaciones-con-terceras-personas-of-177/2010-de-14-de-diciembre-';
const NAV_RIVA = 'https://www.navarra.es/es/web/normativa-hacienda/-/reglamento-del-impuesto-sobre-el-valor-a%C3%B1adido-iva-df-86/1993-de-8-de-marzo-';
const NAV_OF93 = 'https://www.navarra.es/es/web/normativa-hacienda/-/modelo-349.-declaraci%C3%B3n-recapitulativa-de-operaciones-intracomunitarias-of-93/2010-de-18-de-junio-';
const NAV_READ = 'Hacienda Foral de Navarra consolidated texts («Fecha de actualización: 11 de diciembre de 2026»), current wording under the latest «Redacción dada por» note, read on 2026-12-13.';
const BI_RIVA = 'https://www.bizkaia.eus/documents/880307/15187815/ca_1624_1992.pdf/6b806874-e25f-038d-9922-c1d8ef200520';
const BI_OF570 = 'https://www.bizkaia.eus/lehendakaritza/Bao_bob/2020/03/11/I-197_cas.pdf';
const BI_349_READ = 'Read on 2026-12-13: Real Decreto 1624/1992 as consolidated by the Diputación Foral de Bizkaia («Última modificación normativa: 28/01/2026», listed under «Normativa vigente – IVA») and Orden Foral 570/2020 (modelo 349) as published in the BOB nº 49 of 11-03-2020.';
const VI_RIVA = 'https://web.araba.eus/documents/d/araba/indices_reglamento_iva-cas-2-pdf';
const VI_RIVA_READ = 'Diputación Foral de Álava consolidated text of Decreto Foral 124/1993, Reglamento del IVA (last amending norm listed: Decreto Foral 7/2024), linked from «Normativa tributaria actual» on web.araba.eus, read on 2026-12-13.';

const keysReasoning = 'The foral provisions list the same four operations (exempt intra-EU deliveries, intra-EU acquisitions of goods, intra-EU services rendered and acquired) with their taxable base and the period of accrual; the prompt names keys E, A, S and I for them.';
const quarterlyReasoning = 'Below 50,000 € in the quarter and the four previous ones the statement is quarterly; the oracle refuses a quarter whose E+S exceeds it, so every generated statement is quarterly.';

export const SS_INFORMATIVE: Rule[] = [
  R({
    id: 'ops347.threshold',
    statement: 'Annual return of operations with third parties (modelo 347): every counterparty with which total operations in the calendar year exceed 3,005.06 € is declared (sales and purchases separately). Exactly 3,005.06 € is not declared.',
    value: 300_506,
    citations: [{ source: 'Decreto Foral 47/2013, Reglamento de obligaciones tributarias formales de Gipuzkoa, arts. 40 and 41.1', url: GIP_DF47 }],
    verified: `Art. 41.1: persons «con quienes hayan efectuado operaciones que en su conjunto para cada una de dichas personas o entidades hayan superado la cifra de 3.005,06 euros durante el año natural correspondiente» and «se computarán de forma separada las entregas y las adquisiciones de bienes y servicios»; art. 40 e) excludes those under art. 36.5 (the immediate-supply VAT books; the fixture states the company is not in the SII). ${GIP_DF47_READ}`,
    basis: 'official_text',
    reasoning: 'Art. 41.1 requires declaring counterparties whose operations exceed («superado») 3,005.06 € in the year; exactly 3,005.06 € is not declared.',
  }),
  R({
    id: 'ops347.amount',
    statement: 'The amount is the total consideration including VAT, net of returns, discounts and operations left without effect in the same year.',
    citations: [{ source: 'Decreto Foral 47/2013, Reglamento de obligaciones tributarias formales de Gipuzkoa, art. 42.2.a) and 42.4', url: GIP_DF47 }],
    verified: `Art. 42.2.a): «se declarará el importe total de las contraprestaciones, añadiendo las cuotas y recargos repercutidos o soportados por dicho Impuesto»; art. 42.4: «el importe total de las operaciones se declarará neto de las devoluciones o descuentos y bonificaciones concedidas y de las operaciones que queden sin efecto en el mismo año natural». ${GIP_DF47_READ}`,
    basis: 'official_text',
    reasoning: 'Art. 42.2.a adds the VAT charged to the consideration and art. 42.4 nets returns and discounts of the same year before the threshold test.',
  }),
  R({
    id: 'ops349.keys',
    statement: 'Recapitulative statement of intra-EU operations (modelo 349): exempt intra-EU deliveries (E), intra-EU acquisitions of goods (A), intra-EU services rendered (S) and acquired (I), declared by their taxable base in the period of accrual.',
    citations: [{ source: 'Orden Foral 126/2020 de Gipuzkoa (modelo 349), art. 4 and instrucciones «Clave de operación»', url: GIP_OF126 }],
    verified: `Art. 4: «En los términos previstos en los artículos 79 y 80 del Reglamento del Impuesto sobre el Valor Añadido, en la declaración recapitulativa se consignarán las siguientes operaciones: 1.º Las entregas de bienes destinados a otro Estado miembro, exentas del impuesto …», «2.º Las adquisiciones intracomunitarias de bienes sujetas al impuesto», «3.º Las prestaciones intracomunitarias de servicios», «4.º Las adquisiciones intracomunitarias de servicios». Instructions: «Clave A: las adquisiciones intracomunitarias de bienes», «Clave S: las prestaciones intracomunitarias de servicios realizadas por el declarante», «Clave I: las Adquisiciones intracomunitarias de servicios localizadas en el territorio de aplicación del impuesto». ${GIP_OF126_READ}`,
    basis: 'official_text',
    reasoning: keysReasoning,
  }),
  R({
    id: 'ops349.quarterly',
    statement: 'Quarterly filing applies when neither the quarter nor any of the four previous calendar quarters exceeds 50,000 € of intra-EU deliveries and services (without VAT); the simulated companies stay below it.',
    value: 5_000_000,
    citations: [{ source: 'Orden Foral 126/2020 de Gipuzkoa (modelo 349), art. 5.Dos', url: GIP_OF126 }],
    verified: `Art. 5.Dos: «Cuando ni durante el trimestre de referencia ni en cada uno de los cuatro trimestres naturales anteriores el importe total acumulado de las entregas de bienes que deban consignarse y de las prestaciones intracomunitarias de servicios que deban consignarse en la declaración recapitulativa sea superior a 50.000 euros, excluido el impuesto sobre el valor añadido», the statement is filed for the quarter. ${GIP_OF126_READ}`,
    basis: 'official_text',
    reasoning: quarterlyReasoning,
  }),
];

export const NA_INFORMATIVE: Rule[] = [
  R({
    id: 'ops347.threshold',
    statement: 'Annual return of operations with third parties (modelo F-50 in Navarra): every counterparty with which total operations in the calendar year exceed 3,005.06 € is declared (sales and purchases separately). Exactly 3,005.06 € is not declared.',
    value: 300_506,
    citations: [
      { source: 'Decreto Foral 69/2010 de Navarra, declaración anual de operaciones con terceras personas, arts. 2 and 3.1', url: NAV_DF69 },
      { source: 'Orden Foral 177/2010 de Navarra (modelo F-50), arts. 1 and 3', url: NAV_OF177 },
    ],
    verified: `DF 69/2010 art. 3.1: persons «con quienes hayan efectuado operaciones que en su conjunto para cada una de dichas personas o entidades hayan superado la cifra de 3.005,06 euros durante el año natural correspondiente» and «se computarán de forma separada las entregas y las adquisiciones de bienes y servicios»; art. 2 e) excludes those that report through the VAT books of art. 20.10 of the Navarra VAT regulation (the fixture states the company is not in the SII). OF 177/2010 art. 1: «Se aprueba el modelo F-50, "Declaración anual de operaciones con terceras personas"»; art. 3: filed «durante el mes de febrero de cada año». ${NAV_READ}`,
    basis: 'official_text',
    reasoning: 'Art. 3.1 DF 69/2010 requires declaring counterparties whose operations exceed («superado») 3,005.06 € in the year; exactly 3,005.06 € is not declared. Navarra names the form F-50.',
  }),
  R({
    id: 'ops347.amount',
    statement: 'The amount is the total consideration including VAT, net of returns, discounts and operations left without effect in the same year.',
    citations: [{ source: 'Decreto Foral 69/2010 de Navarra, art. 4.2.a) and 4.4', url: NAV_DF69 }],
    verified: `Art. 4.2.a): «se declarará el importe total de las contraprestaciones, incluidas las cuotas y recargos repercutidos o soportados por dicho impuesto»; art. 4.4: «el importe total de las operaciones se declarará neto de las devoluciones, descuentos y bonificaciones concedidos y de las operaciones que queden sin efecto en el mismo año natural». ${NAV_READ}`,
    basis: 'official_text',
    reasoning: 'Art. 4.2.a includes the VAT charged and art. 4.4 nets returns and discounts of the same year before the threshold test.',
  }),
  R({
    id: 'ops349.keys',
    statement: 'Recapitulative statement of intra-EU operations (modelo 349): exempt intra-EU deliveries (E), intra-EU acquisitions of goods (A), intra-EU services rendered (S) and acquired (I), declared by their taxable base in the period of accrual.',
    citations: [
      { source: 'Decreto Foral 86/1993, Reglamento del IVA de Navarra, arts. 69.1.1º and 69.3', url: NAV_RIVA },
      { source: 'Orden Foral 93/2010 de Navarra (modelo 349), registro de tipo 2, «Clave de operación»', url: NAV_OF93 },
    ],
    verified: `DF 86/1993 art. 69.1.1º: «la base imponible total relativa a las operaciones efectuadas con cada uno de ellos»; 69.3: «Las operaciones deberán consignarse en la declaración recapitulativa correspondiente al periodo de declaración en el que se hayan devengado». OF 93/2010, «CLAVE DE OPERACIÓN»: «E Entregas intracomunitarias exentas», «A Adquisiciones intracomunitarias sujetas», «S Prestaciones intracomunitarias de servicios realizadas por el declarante», «I Adquisiciones intracomunitarias de servicios localizadas en el territorio de aplicación del Impuesto, prestadas por empresarios o profesionales establecidos en otros Estados miembros cuyo destinatario es el declarante». ${NAV_READ}`,
    basis: 'official_text',
    reasoning: keysReasoning,
  }),
  R({
    id: 'ops349.quarterly',
    statement: 'Quarterly filing applies when neither the quarter nor any of the four previous calendar quarters exceeds 50,000 € of intra-EU deliveries and services (without VAT); the simulated companies stay below it.',
    value: 5_000_000,
    citations: [{ source: 'Decreto Foral 86/1993, Reglamento del IVA de Navarra, art. 70.3.2º', url: NAV_RIVA }],
    verified: `Art. 70.3.2º (wording of Decreto Foral Legislativo 1/2020): «Cuando ni durante el trimestre de referencia ni en cada uno de los cuatro trimestres naturales anteriores el importe total de las entregas de bienes y prestaciones de servicios que deban consignarse en la declaración recapitulativa sea superior a 50.000 euros, excluido el Impuesto sobre el Valor Añadido», the statement is filed for the quarter. ${NAV_READ}`,
    basis: 'official_text',
    reasoning: quarterlyReasoning,
  }),
];

export const BI_INFORMATIVE: Rule[] = [
  R({
    id: 'ops349.keys',
    statement: 'Recapitulative statement of intra-EU operations (modelo 349): exempt intra-EU deliveries (E), intra-EU acquisitions of goods (A), intra-EU services rendered (S) and acquired (I), declared by their taxable base in the period of accrual.',
    citations: [
      { source: 'Orden Foral 570/2020 de Bizkaia (modelo 349), art. 3', url: BI_OF570 },
      { source: 'Real Decreto 1624/1992, Reglamento del IVA (consolidated by the Diputación Foral de Bizkaia), arts. 80.1.1º and 80.3', url: BI_RIVA },
    ],
    verified: `OF 570/2020 art. 3: those obliged are the businesses that carry out «a) Las entregas de bienes destinados a otro Estado miembro que se encuentren exentas», «b) Las adquisiciones intracomunitarias de bienes sujetas al Impuesto», «c) Las prestaciones intracomunitarias de servicios» and «d) Las adquisiciones intracomunitarias de servicios». RIVA art. 80.1.1º: «la base imponible total relativa a las operaciones efectuadas con cada uno de ellos»; 80.3: «Las operaciones deberán consignarse en la declaración recapitulativa correspondiente al período de declaración en el que se hayan devengado». ${BI_349_READ}`,
    basis: 'official_text',
    reasoning: keysReasoning,
  }),
  R({
    id: 'ops349.quarterly',
    statement: 'Quarterly filing applies when neither the quarter nor any of the four previous calendar quarters exceeds 50,000 € of intra-EU deliveries and services (without VAT); the simulated companies stay below it.',
    value: 5_000_000,
    citations: [{ source: 'Orden Foral 570/2020 de Bizkaia (modelo 349), art. 5.2', url: BI_OF570 }],
    verified: `Art. 5.2: «Cuando ni durante el trimestre de referencia ni en cada uno de los cuatro trimestres naturales anteriores, el importe total de las entregas de bienes y prestaciones de servicios que deban consignarse en la declaración recapitulativa sea superior a 50.000 euros, excluido el Impuesto sobre el Valor Añadido», the statement is filed «durante los veinticinco primeros días naturales del mes inmediato siguiente al correspondiente período trimestral». ${BI_349_READ}`,
    basis: 'official_text',
    reasoning: quarterlyReasoning,
  }),
];

export const VI_349: Rule[] = [
  R({
    id: 'ops349.keys',
    statement: 'Recapitulative statement of intra-EU operations (modelo 349): exempt intra-EU deliveries (E), intra-EU acquisitions of goods (A), intra-EU services rendered (S) and acquired (I), declared by their taxable base in the period of accrual.',
    citations: [{ source: 'Decreto Foral 124/1993, Reglamento del IVA de Álava, arts. 79.1, 80.1.1º and 80.3', url: VI_RIVA }],
    verified: `Art. 79.1: «1.º Las entregas de bienes destinados a otro Estado miembro que se encuentren exentas», «2.º Las adquisiciones intracomunitarias de bienes sujetas al Impuesto», «3.º Las prestaciones intracomunitarias de servicios», «4.º Las adquisiciones intracomunitarias de servicios»; art. 80.1.1º: «la base imponible total relativa a las operaciones efectuadas con cada uno de ellos»; 80.3: «Las operaciones deberán consignarse en la declaración recapitulativa correspondiente al período de declaración en el que se hayan devengado». ${VI_RIVA_READ}`,
    basis: 'official_text',
    reasoning: keysReasoning,
  }),
  R({
    id: 'ops349.quarterly',
    statement: 'Quarterly filing applies when neither the quarter nor any of the four previous calendar quarters exceeds 50,000 € of intra-EU deliveries and services (without VAT); the simulated companies stay below it.',
    value: 5_000_000,
    citations: [{ source: 'Decreto Foral 124/1993, Reglamento del IVA de Álava, art. 81.2.2º', url: VI_RIVA }],
    verified: `Art. 81.2: «Cuando ni durante el trimestre de referencia ni en cada uno de los cuatro trimestres naturales anteriores el importe total acumulado de las entregas de bienes … y de las prestaciones intracomunitarias de servicios efectuadas sea superior a 50.000 euros, excluido el Impuesto», the statement is quarterly. ${VI_RIVA_READ}`,
    basis: 'official_text',
    reasoning: quarterlyReasoning,
  }),
];

// --- Employment withholding tables 2026 ---------------------------------------------------------------------------
const NAV_RIRPF_HAC = 'https://www.navarra.es/es/web/normativa-hacienda/-/reglamento-del-impuesto-sobre-la-renta-de-las-personas-f%C3%ADsicas-df-174/1999-de-24-de-mayo-';

const basqueTable = (where: string, decree: string, url: string, arts: { proc: string; table: string; rules: string }, read: string): Rule =>
  R({
    id: 'irpf.foral.withholding_table_2026',
    statement: `${where} 2026: the employment withholding percentage is read from the general table of the regulation by gross annual remuneration (cash and in kind, fixed and foreseeable variable) and number of descendants, and applied to each gross payment; for no descendants: 0 % up to 20,000 €, then 7 % … 40 % above 236,060 € (35 brackets, the same rows as the Gipuzkoa 2026 table).`,
    citations: [{ source: `${decree}, arts. ${arts.proc}, ${arts.table} and ${arts.rules}`, url }],
    verified: `Art. ${arts.proc}: the withholding is the result of applying to the gross income paid «el porcentaje que corresponda», with carácter general the one of «la tabla» of the following article. Art. ${arts.table}: «Tabla general de porcentajes de retención», columns «Número de descendientes» 0 … «Más»; first rows «0,00 20.000,00 0» and «20.000,01 20.510,00 7», last «236.060,01 en adelante 40»; all 35 rows of the column for 0 descendants were compared one by one with the Gipuzkoa 2026 table and are identical. Art. ${arts.rules}: the amount is set «en función de la percepción íntegra, teniendo en cuenta las retribuciones dinerarias y en especie que, de acuerdo con las normas o estipulaciones contractuales aplicables y demás circunstancias previsibles, vaya normalmente a percibir el contribuyente en el año natural»; minimum 2 % only «en el caso de contratos o relaciones de duración inferior al año». ${read}`,
    basis: 'official_text',
    reasoning: 'With no descendants, no disability and an indefinite ordinary contract, the percentage is the table row of the gross annual pay, applied to each ordinary payment.',
    note: 'Employees are generated with no descendants, ordinary indefinite contracts and pay of 36,000–130,000 €.',
  });

export const VI_PAYROLL = basqueTable('Álava', 'Decreto Foral 40/2014, Reglamento del IRPF de Álava', VI_RIRPF, { proc: '83.1.a)', table: '84.1', rules: '84.2, regla 2ª' }, `${VI_RIRPF_READ} The table carries the amendment notes up to (35) Decreto Foral 42/2025 (BOTHA nº 147 de 29-12-25).`);
export const BI_PAYROLL = basqueTable('Bizkaia', 'Decreto Foral 47/2014, Reglamento del IRPF de Bizkaia', BI_RIRPF, { proc: '87.1', table: '88.1', rules: '88.2.2.º' }, `${BI_RIRPF_READ} Its art. 88.1 is the wording of Decreto Foral 134/2025 (BOB nº 248 of 30-12-2025, «entrará en vigor el dia 1 de enero de 2026»).`);

/** Navarra 2026 table, no children: [annual pay strictly above, percentage in basis points]. */
export const NA_TABLE_2026_NO_CHILDREN: ReadonlyArray<readonly [bigint, number]> = [
  [1_700_000n, 200], [1_850_000n, 400], [1_975_000n, 600], [2_125_000n, 850], [2_325_000n, 1100], [2_525_000n, 1330], [2_750_000n, 1460], [3_025_000n, 1580],
  [3_225_000n, 1700], [3_575_000n, 1810], [4_125_000n, 2000], [4_800_000n, 2210], [5_500_000n, 2410], [6_200_000n, 2610], [6_925_000n, 2830], [7_525_000n, 2960],
  [8_225_000n, 3080], [9_475_000n, 3220], [10_725_000n, 3350], [12_000_000n, 3510], [13_275_000n, 3620], [14_600_000n, 3800], [20_000_000n, 4000], [28_000_000n, 4200],
  [35_000_000n, 4300],
];

export const NA_PAYROLL = R({
  id: 'irpf.na.withholding_table_2026',
  statement: 'Navarra 2026: the employment withholding percentage is read from the table of DF 174/1999 art. 71 by gross annual remuneration and number of children, and applied to each gross payment; with no children: 0 % up to 17,000 €, then 2 % «más de 17.000» … 43 % «más de 350.000» (25 brackets, percentages with one decimal such as 13,3).',
  citations: [{ source: 'Decreto Foral 174/1999, Reglamento del IRPF de Navarra, arts. 70.a) and 71.Uno and 71.Dos (wording of Decreto Foral 148/2025)', url: NAV_RIRPF_HAC }],
  verified: `Art. 70: «La retención a practicar sobre los rendimientos del trabajo será el resultado de aplicar al rendimiento íntegro satisfecho el porcentaje que corresponda», a) «de acuerdo con la tabla e instrucciones contenidas en el artículo siguiente». Art. 71 «(Redacción dada por el Decreto Foral 148/2025, de 23 de diciembre, BON nº260 extraordinario de 31.12.25, … con efectos desde el 1 de enero de 2026, con corrección de errores en BON nº 14, de 20.01.26)», «Uno.–Tabla de porcentajes de retención con carácter general», column «SIN HIJOS»: «Más de 17.000» 2, «Más de 18.500» 4, «Más de 19.750» 6, «Más de 21.250» 8,5, «Más de 23.250» 11, «Más de 25.250» 13,3, «Más de 27.500» 14,6, «Más de 30.250» 15,8, «Más de 32.250» 17, «Más de 35.750» 18,1, «Más de 41.250» 20, «Más de 48.000» 22,1, «Más de 55.000» 24,1, «Más de 62.000» 26,1, «Más de 69.250» 28,3, «Más de 75.250» 29,6, «Más de 82.250» 30,8, «Más de 94.750» 32,2, «Más de 107.250» 33,5, «Más de 120.000» 35,1, «Más de 132.750» 36,2, «Más de 146.000» 38, «Más de 200.000» 40, «Más de 280.000» 42, «Más de 350.000» 43. Art. 71.Dos.2: «se determinará en función de la percepción íntegra que, de acuerdo con las normas o estipulaciones contractuales aplicables y demás circunstancias previsibles, vaya normalmente a percibir el sujeto pasivo en el año natural»; 71.Dos.3: the percentage «se aplicará a la totalidad de las retribuciones que se abonen o satisfagan»; 71.Dos.4: minimum 2 % only for contracts shorter than a year or part-time. ${NAV_READ}`,
  basis: 'official_text',
  reasoning: 'With no children, no disability and an indefinite full-time contract, the percentage is the table row whose «más de» amount the gross annual pay exceeds, applied to each ordinary payment.',
  note: 'Employees are generated with no children, ordinary indefinite full-time contracts and pay of 36,000–130,000 €.',
});

// --- IRPF instalments of individuals with economic activities ------------------------------------------------------
const VI_DNUF2_2026 = 'https://www.araba.eus/BOTHA/Boletines/2026/045/2026_045_01089_C.pdf';
const BI_DFN1_2026 = 'https://www.bizkaia.eus/lehendakaritza/Bao_bob/2026/04/20/I-441_cas.pdf';
const SS_DFNORMA2_2026 = 'https://egoitza.gipuzkoa.eus/gao-bog/castell/bog/2026/04/20/c2602459.pdf';
const SS_RIRPF = 'https://www.gipuzkoa.eus/documents/2456431/8.0755457E7/DF%2033-2014%20(2026-2).pdf/7e4c25eb-a139-fa5f-d310-deaa4c4bcffd';
const SS_RIRPF_READ = 'Diputación Foral de Gipuzkoa «Texto vigente» of Decreto Foral 33/2014, Reglamento del IRPF (file «DF 33-2014 (2026-2)», last amending norm listed: Decreto Foral-Norma 1/2025), read on 2026-12-13.';
const Q1_NOTE = 'The urgent 2026 measures of the three Basque territories (read in the bulletins) exempt only the first quarter of 2026; quarters 2 to 4 follow the regulation.';

export const VI_IRPF_INSTALMENT: Rule = R({
  id: 'irpf.foral.instalment',
  statement: 'Álava 2026: each quarterly IRPF instalment of an established business is 5 % of the net yield of the economic activity in the penultimate year (2024), less a quarter of that year\'s withholdings; it is settled ex officio by the Diputación. The first quarter of 2026 is not settled (no obligation).',
  value: 500,
  citations: [
    { source: 'Decreto Foral 40/2014, Reglamento del IRPF de Álava, art. 106.1 a), 106.2 and 106.3', url: VI_RIRPF },
    { source: 'Decreto Normativo de Urgencia Fiscal 2/2026 de Álava, art. 3 (BOTHA nº 45 de 20-04-2026)', url: VI_DNUF2_2026 },
  ],
  verified: `Art. 106.1 a): «Con carácter general, el 5 por ciento de los rendimientos netos de la actividad económica obtenidos en el penúltimo año anterior al que correspondan los pagos fraccionados»; 106.2: «Los pagos fraccionados se liquidarán de oficio por la Diputación Foral»; 106.3: from that amount «se deducirán, en su caso, la cuarta parte» of the withholdings of the penultimate year. ${VI_RIRPF_READ} DNUF 2/2026 art. 3, read in the BOTHA PDF on 2026-12-13: «No se liquidará por la Hacienda Foral de Álava el pago fraccionado del Impuesto sobre la Renta de las Personas Físicas correspondiente al primer trimestre de 2026 respecto de las y los contribuyentes que ejerzan actividades económicas, sin que, en consecuencia, exista obligación de ingreso por dicho concepto».`,
  basis: 'official_text',
  reasoning: 'Art. 106.1 a) fixes each quarter at 5 % of the 2024 net yield (no withholdings in retail trade); DNUF 2/2026 removes the first quarter of 2026.',
  note: Q1_NOTE,
});

export const BI_IRPF_INSTALMENT: Rule = R({
  id: 'irpf.foral.instalment',
  statement: 'Bizkaia 2026: each quarterly IRPF instalment of an established business is 5 % of the net yield of the economic activity in the penultimate year (2024), less 25 % of that year\'s withholdings; when that yield was not positive, 0.5 % of that year\'s sales or income (0.25 % for wholesalers). The first quarter of 2026 is not due.',
  value: 500,
  citations: [
    { source: 'Decreto Foral 47/2014, Reglamento del IRPF de Bizkaia, arts. 109.1 and 110.1 a) and 110.2', url: BI_RIRPF },
    { source: 'Decreto Foral Normativo 1/2026 de Bizkaia, art. 3 (BOB nº 72 de 20-04-2026)', url: BI_DFN1_2026 },
  ],
  verified: `Art. 110.1 a): «Con carácter general, el 5 por 100 de los rendimientos netos de la actividad económica obtenidos en el penúltimo año anterior al que correspondan los pagos fraccionados»; when that yield «no hubiera sido positivo, el importe del pago fraccionado será el resultante de aplicar el 0,5 por 100 al volumen de ventas o ingresos de dicho año, salvo que se trate de comerciantes mayoristas»; the 20 % of the quarter applies only «en el ejercicio de inicio de la actividad y en el siguiente». 110.2: deduct «el 25 por 100 del total de las retenciones» of that year. ${BI_RIRPF_READ} DFN 1/2026 art. 3, read in the BOB PDF on 2026-12-13: «no estarán obligados a autoliquidar e ingresar en la Hacienda Foral de Bizkaia el pago fraccionado correspondiente al primer trimestre de 2026».`,
  basis: 'official_text',
  reasoning: 'Art. 110.1 a) fixes each quarter at 5 % of the 2024 net yield, or 0.5 % of 2024 sales when that yield was not positive; DFN 1/2026 removes the first quarter of 2026.',
  note: Q1_NOTE,
});

export const SS_IRPF_INSTALMENT: Rule = R({
  id: 'irpf.foral.instalment',
  statement: 'Gipuzkoa 2026: each quarterly IRPF instalment of an established business is 5 % of the net yield of economic activities in the penultimate year (2024), less a quarter of that year\'s withholdings, never negative. The first quarter of 2026 is not due.',
  value: 500,
  citations: [
    { source: 'Decreto Foral 33/2014, Reglamento del IRPF de Gipuzkoa, art. 122.1', url: SS_RIRPF },
    { source: 'Decreto Foral-Norma 2/2026 de Gipuzkoa, art. 3 (BOG nº 71 de 20-04-2026)', url: SS_DFNORMA2_2026 },
  ],
  verified: `Art. 122.1: «el importe resultante de aplicar el 5 por 100 a los rendimientos netos de actividades económicas obtenidos en el penúltimo año anterior al de los pagos fraccionados, minorado, en su caso, en una cuarta parte de las retenciones»; «En ningún supuesto el importe del pago fraccionado podrá ser negativo». Art. 123 (1 % of the quarter's volume in exceptional cases) is optional («podrá ingresar»). ${SS_RIRPF_READ} DF-Norma 2/2026 art. 3, read in the BOG PDF on 2026-12-13: the taxpayers with economic activities «no estarán obligados a autoliquidar e ingresar en la Hacienda Foral de Gipuzkoa el pago fraccionado correspondiente al primer trimestre de 2026».`,
  basis: 'official_text',
  reasoning: 'Art. 122.1 fixes each quarter at 5 % of the 2024 net yield; the optional art. 123 is not used (stated); DF-Norma 2/2026 removes the first quarter of 2026.',
  note: Q1_NOTE,
});

export const NA_IRPF_INSTALMENT: Rule = R({
  id: 'irpf.na.instalment',
  statement: 'Navarra 2026 (first modality): a percentage of the total net business yield of the penultimate year (2024) chosen by its amount — 12 % from 12,000.01 to 24,000 €, 18 % from 24,000.01 to 36,000 €, 24 % above 36,000 € — less that year\'s withholdings, paid in four equal quarterly parts.',
  value: 2400,
  citations: [{ source: 'Decreto Foral 174/1999, Reglamento del IRPF de Navarra, art. 92.Uno, modalidad primera', url: NAV_RIRPF_HAC }],
  verified: `Art. 92.Uno: «Primera. La que resulte de la aplicación, sobre la totalidad de los rendimientos netos empresariales o profesionales obtenidos por el sujeto pasivo en el penúltimo año anterior al de los pagos fraccionados, de los siguientes porcentajes»; wording of Decreto Foral 15/2022: «b) El 12 por 100 para rendimientos netos entre 12.000,01 y 24.000 euros.» «c) El 18 por 100 para rendimientos netos entre 24.000,01 y 36.000 euros.»; «d) El 24 por 100 para rendimientos netos que excedan de 36.000 euros.»; «La cantidad resultante de la aplicación de lo dispuesto en los párrafos anteriores se ingresará por cuartas partes». ${NAV_READ} Decreto-ley Foral 1/2026 (BON nº 76 extraordinario de 20-04-2026), read on 2026-12-13, changes only the reinvestment and special investment reserve periods and a housing deduction.`,
  basis: 'official_text',
  reasoning: 'Art. 92.Uno applies one percentage, chosen by the bracket of the 2024 net yield, to the whole of it, and spreads the result in four equal parts.',
  note: 'The consolidated page prints letter a) (6 %) between notes of several wordings, so yields are drawn above 12,000 €, where letters b) to d) are unambiguous; the taxpayer uses the first modality and has no withholdings.',
});

// --- IRPF simplified direct estimation ---------------------------------------------------------------------------
const VI_NF_IRPF = 'https://web.araba.eus/documents/d/araba/indice_norma-foral_irpf_cas-8-pdf';
const VI_NF_IRPF_READ = 'Diputación Foral de Álava consolidated text of Norma Foral 33/2013, del IRPF (last amending norm listed: (38) Norma Foral 23/2026, BOTHA nº 137 de 27-11-26), read on 2026-12-13.';
const BI_NF_IRPF = 'https://www.bizkaia.eus/documents/880307/15187815/ca_13_2013.pdf/ce52e403-4fca-9ef7-bf85-2505ba29f921';
const BI_NF_IRPF_READ = 'Diputación Foral de Bizkaia consolidated text of Norma Foral 13/2013, del IRPF («Actualizado a fecha de: 01/01/2026»; the 2026 Decretos Forales Normativos 1–4/2026 and Normas Forales 3–5/2026 listed under «Novedades tributarias» were read and do not touch art. 28), read on 2026-12-13.';
const SS_NF_IRPF = 'https://www.gipuzkoa.eus/documents/2456431/8.0759126E7/NF%203-2014%20(2026-1).pdf/8ab5c95c-3f89-8fdf-5cb8-01950e3983cc';
const SS_NF_IRPF_READ = 'Diputación Foral de Gipuzkoa «Texto vigente» of Norma Foral 3/2014, del IRPF (file «NF 3-2014 (2026-1)», last amending norm listed: Norma Foral 5/2026, BOG 10-12-2026), read on 2026-12-13.';
const NAV_TR_IRPF = 'https://www.navarra.es/es/web/normativa-hacienda/-/texto-refundido-de-la-ley-foral-del-impuesto-sobre-la-renta-de-las-personas-f%C3%ADsicas-dfl-4/2008-de-2-de-junio-';

const ART28_A = '«Se calificarán y cuantificarán los ingresos y gastos, a excepción de las pérdidas por deterioro, las amortizaciones, las cantidades en concepto de gasto de arrendamiento, cesión o depreciación»';

/** Álava and Gipuzkoa: the difference is reduced by parts (20 % / 15 % / 10 %). */
function basqueSimplifiedByParts(where: string, law: string, url: string, read: string, pct: string): Rule {
  return R({
    id: 'irpf.foral.simplified',
    statement: `${where}: in the simplified modality, income minus the expenses other than depreciation and impairments (corporate tax rules: fines and donations are not deductible) is reduced, for depreciation, impairments and hard-to-justify expenses, by 20 % of the part up to 35,000 €, 15 % of the part from 35,000 to 85,000 € and 10 % of the part above 85,000 €; depreciation is not deducted separately.`,
    value: 2000,
    citations: [{ source: `${law}, art. 28.1`, url }],
    verified: `Art. 28.1 a): ${ART28_A}, «de conformidad con lo dispuesto en la Norma Foral del Impuesto sobre Sociedades»; b): the difference «se minorará en los porcentajes que se indican a continuación, en concepto de amortizaciones, pérdidas por deterioro» … «y gastos de difícil justificación»: «Por la parte de la diferencia entre los ingresos y los gastos mencionados que no supere la magnitud de 35.000», «el porcentaje del 20 por ${pct}»; the part above 35,000 € not above 85,000 €, «el porcentaje del 15 por ${pct}»; the part above 85,000 €, «el porcentaje del 10 por ${pct}». ${read}`,
    basis: 'official_text',
    reasoning: 'Art. 28.1 excludes depreciation from the expenses and replaces it, with impairments and hard-to-justify expenses, by a percentage reduction applied by parts of the difference.',
    note: 'The activity is not in the depopulated areas with a 45 % percentage and has no gains or losses on assets.',
  });
}

export const VI_SIMPLIFIED = basqueSimplifiedByParts('Álava', 'Norma Foral 33/2013, del IRPF de Álava', VI_NF_IRPF, VI_NF_IRPF_READ, 'ciento');
export const SS_SIMPLIFIED = basqueSimplifiedByParts('Gipuzkoa', 'Norma Foral 3/2014, del IRPF de Gipuzkoa', SS_NF_IRPF, SS_NF_IRPF_READ, '100');

export const BI_SIMPLIFIED: Rule = R({
  id: 'irpf.foral.simplified',
  statement: 'Bizkaia: in the simplified modality, income minus the expenses other than depreciation and impairments (corporate tax rules: fines and donations are not deductible) is reduced, for depreciation, impairments and hard-to-justify expenses, by one percentage chosen by the previous year\'s difference: 20 % if it did not exceed 35,000 €, 15 % if it exceeded 35,000 € and not 85,000 €, 10 % above 85,000 €; depreciation is not deducted separately.',
  value: 2000,
  citations: [{ source: 'Norma Foral 13/2013, del IRPF de Bizkaia, art. 28.1', url: BI_NF_IRPF }],
  verified: `Art. 28.1 a): ${ART28_A}, «de conformidad con lo dispuesto en la Norma Foral del Impuesto sobre Sociedades»; b): the difference «se minorará en los porcentajes que se indican a continuación, en concepto de amortizaciones, pérdidas por deterioro y gastos de difícil justificación. Cuando en el año inmediato anterior la diferencia entre los ingresos y los gastos mencionados en la letra anterior no haya superado la magnitud de 35.000 euros, en el porcentaje del 20 por 100»; above 35,000 € and not above 85,000 €, «en el porcentaje del 15 por 100»; above 85,000 €, «en el porcentaje del 10 por 100». ${BI_NF_IRPF_READ}`,
  basis: 'official_text',
  reasoning: 'Bizkaia\'s art. 28.1 b) picks a single percentage from the previous year\'s difference and applies it to the whole current difference, unlike the parts of Álava and Gipuzkoa.',
  note: 'The activity has no gains or losses on assets; the previous year\'s difference is stated.',
});

export const NA_SIMPLIFIED: Rule = R({
  id: 'irpf.na.simplified',
  statement: 'Navarra: in the simplified modality (net turnover of the previous year up to 600,000 €, not in the special modality), the net yield follows the corporate tax rules with table depreciation and no provisions; 5 % of a positive net yield is then deducted, with no cap.',
  value: 500,
  citations: [{ source: 'Decreto Foral Legislativo 4/2008, Texto Refundido de la Ley Foral del IRPF, arts. 34.1 and 36.A) and 36.B).1.b)', url: NAV_TR_IRPF }],
  verified: `Art. 34.1: «El rendimiento neto de las actividades empresariales o profesionales se determinará según las normas del Impuesto sobre Sociedades». Art. 36.A).1: the simplified modality applies where the net turnover «no supere 600.000 euros en el año inmediatamente anterior y no determinen el rendimiento neto en la modalidad especial»; 36.A).2 a): depreciation «únicamente por el método de tablas»; b) «No serán deducibles las provisiones ni las pérdidas por deterioro»; 36.A).3: «Del rendimiento neto positivo calculado de acuerdo con lo dispuesto en el apartado A).2 se deducirá el 5 por 100 del mismo». Art. 36.B).1.b) (wording of Ley Foral 17/2025, from 1 January 2026): the special modality covers businesses under the recargo de equivalencia or the simplified VAT regime with turnover up to 250,000 €. ${NAV_READ}`,
  basis: 'official_text',
  reasoning: 'Art. 36.A).3 deducts 5 % of the positive net yield computed with table depreciation; the taxpayer is under the general VAT regime, so the special modality does not apply.',
});

// --- Foral VAT norms with their own numbering (normative research) ------------------------------------------------
const foralVatRate = (law: string, url: string, quote: string, read: string): Rule =>
  R({
    id: 'vat.foral.general_rate_text',
    statement: 'The foral VAT norm, which reproduces the State rules under the Concierto, sets the general rate at 21 % in its own article 90.Uno.',
    value: 2100,
    citations: [{ source: `${law}, art. 90.Uno`, url }],
    verified: `Art. 90 («Tipo impositivo general»): «${quote}». ${read}`,
    basis: 'official_text',
    reasoning: 'The foral VAT norm is the legal basis a company of the territory cites; its art. 90.Uno carries the same 21 % as LIVA art. 90.Uno.',
  });

export const VI_VAT_TEXT = foralVatRate('Decreto Foral Normativo 12/1993, del IVA de Álava', 'https://web.araba.eus/documents/d/araba/indice_norma-del-impuesto-sobre-el-valor-anadido_cas-1', 'Uno. El Impuesto se exigirá al tipo del 21 por ciento, salvo lo dispuesto en el artículo siguiente', 'Diputación Foral de Álava consolidated text of DFN 12/1993 (last amending norm listed: (100) Orden Foral 437/2026, BOTHA nº 83 de 22-07-26), read on 2026-12-13.');
export const BI_VAT_TEXT = foralVatRate('Norma Foral 7/1994, del IVA de Bizkaia', 'https://www.bizkaia.eus/documents/880307/15187815/ca_7_1994.pdf/610d9a71-b900-5c10-4887-fd9bd332ef99', 'Uno. El Impuesto se exigirá al tipo del 21 por 100, salvo lo dispuesto en el artículo siguiente', 'Diputación Foral de Bizkaia consolidated text of NF 7/1994 («Última modificación normativa: 01/01/2026»), read on 2026-12-13.');
export const SS_VAT_TEXT = foralVatRate('Decreto Foral Normativo 3/2023, del IVA de Gipuzkoa', 'https://www.gipuzkoa.eus/documents/2456431/5.6249172E7/DFN%203-2023%20(2026-1).pdf/26fa1a89-aae8-b998-b721-add08b8012e9', 'Uno. El impuesto se exigirá al tipo del 21 por ciento, salvo lo dispuesto en el artículo', 'Diputación Foral de Gipuzkoa «Texto vigente» of DFN 3/2023 (file «DFN 3-2023 (2026-1)», last amending norm listed: Norma Foral 2/2025), read on 2026-12-13.');

// --- Álava 347 ------------------------------------------------------------------------------------------------------
const VI_DF21 = 'https://www.araba.eus/botha/Boletines/2009/032/2009_032_01758.pdf';
const VI_DF30_2014 = 'https://www.araba.eus/botha/Boletines/2014/069/2014_069_03007_C.pdf';
const VI_DF56_2017 = 'https://www.araba.eus/botha/Boletines/2017/141/2017_141_04435_C.pdf';
const VI_347_READ = 'Read on 2026-12-13 in the BOTHA PDFs: Decreto Foral 21/2009 (BOTHA nº 32 de 16-3-2009) and its amending Decretos Forales 10/2012 (BOTHA nº 24 de 27-2-2012), 30/2014 (BOTHA nº 69 de 20-6-2014, which rewrites art. 3 and leaves art. 4.2 and 4.4 untouched) and 56/2017 (BOTHA nº 141 de 13-12-2017); the Diputación publishes no consolidated text and no later amendment was found.';

export const VI_347: Rule[] = [
  R({
    id: 'ops347.threshold',
    statement: 'Álava annual return of operations with third parties (modelo 347): every counterparty with which total operations in the calendar year exceed 3,005.06 € is declared (sales and purchases separately). Exactly 3,005.06 € is not declared. Businesses in the SII (art. 62.6 of the Álava VAT regulation) do not file it.',
    value: 300_506,
    citations: [
      { source: 'Decreto Foral 21/2009 de Álava, art. 3.1 (wording of Decreto Foral 30/2014)', url: VI_DF30_2014 },
      { source: 'Decreto Foral 21/2009 de Álava, art. 2.1 f) (added by Decreto Foral 56/2017)', url: VI_DF56_2017 },
    ],
    verified: `DF 30/2014, Tres, new art. 3.1: persons «con quienes hayan efectuado operaciones que en su conjunto para cada una de dichas personas o entidades hayan superado la cifra de 3.005,06 euros durante el año natural correspondiente» and «se computarán de forma separada las entregas y las adquisiciones de bienes y servicios». DF 56/2017, Tercero, adds to art. 2.1: «f) Los obligados tributarios a que se refiere el artículo 62.6 del Reglamento del Impuesto sobre el Valor Añadido, aprobado por Decreto Foral 124/1993, de 27 de abril.» (the fixture states the company is not in the SII). ${VI_347_READ}`,
    basis: 'official_text',
    reasoning: 'Art. 3.1 requires declaring counterparties whose operations exceed («superado») 3,005.06 € in the year; exactly 3,005.06 € is not declared.',
  }),
  R({
    id: 'ops347.amount',
    statement: 'The amount is the total consideration including VAT, net of returns, discounts and operations left without effect in the same year.',
    citations: [{ source: 'Decreto Foral 21/2009 de Álava, art. 4.2 a) and 4.4', url: VI_DF21 }],
    verified: `Art. 4.2 a): «se declarará el importe total de las contraprestaciones, incluidas las cuotas y recargos repercutidos o soportados por dicho Impuesto»; art. 4.4: «el importe total de las operaciones se declarará neto de las devoluciones, descuentos y bonificaciones concedidos y de las operaciones que queden sin efecto en el mismo año natural». ${VI_347_READ}`,
    basis: 'official_text',
    reasoning: 'Art. 4.2 a) includes the VAT charged and art. 4.4 nets returns and discounts of the same year before the threshold test.',
  }),
];

// --- Deferral of the quarterly tax payments (L7 cash planning) ------------------------------------------------------
const deferral = (where: string, citations: Rule['citations'], verified: string): Rule =>
  R({
    id: 'deferral.foral',
    statement: `${where}: a deferral of tax debts may be requested only when the taxpayer's economic-financial (treasury) situation transitorily prevents paying on time; the 2026 exceptional deferral of the urgent measures covers only returns due from April to July 2026. A company that can pay its quarterly VAT and withholdings on the deadline while keeping its reserve has no ground to request a deferral, so its decision is to pay.`,
    citations,
    verified,
    basis: 'official_text',
    reasoning: 'Deferral needs a transitory inability to pay; the generator only builds cases in which the company can pay after keeping its reserve, for the second and third quarters (deadlines in late July, August and October 2026, outside the 2026 exceptional windows), so «pay» is the only supported decision.',
    note: 'Shortfall cases are not generated in the foral territories: whether a deferral then «procede» would depend on guarantees and thresholds of each collection regulation (Gipuzkoa DF 38/2006 art. 36.2 and Navarra OF 117/2025 art. 6 limit deferrals of withholdings).',
  });

export const VI_DEFERRAL = deferral('Álava', [
  { source: 'Decreto Foral 48/1994, Reglamento General de Recaudación de Álava, art. 47.1', url: 'https://web.araba.eus/documents/1247685/1248433/REGLAMENTO+GENERAL+DE+RECAUDACI%C3%93N.pdf/ae4e02eb-35d4-feb1-ffd7-305792a12136' },
  { source: 'Decreto Normativo de Urgencia Fiscal 2/2026 de Álava, art. 1.1', url: VI_DNUF2_2026 },
], 'Read on 2026-12-13. DF 48/1994 art. 47.1 (consolidated text, last amendment listed Decreto Foral 38/2023): debts may be deferred «cuando su situación de tesorería les impida, de forma transitoria, efectuar el ingreso en los plazos establecidos». DNUF 2/2026 art. 1.1 (BOTHA nº 45 de 20-04-2026): the exceptional deferral covers self-assessments «cuyo plazo de presentación e ingreso en período voluntario finalice entre el 20 de abril de 2026 y el 20 de julio de 2026».');

export const BI_DEFERRAL = deferral('Bizkaia', [
  { source: 'Norma Foral 2/2005, General Tributaria de Bizkaia, art. 63.1', url: 'https://www.bizkaia.eus/documents/880307/15187815/ca_2_2005.pdf/42a726d5-08dd-a356-9ed4-70b5bad5a854' },
  { source: 'Decreto Foral Normativo 1/2026 de Bizkaia, art. 2.Uno', url: BI_DFN1_2026 },
], 'Read on 2026-12-13. NF 2/2005 art. 63.1 («Última modificación normativa: 01/01/2026»): debts «podrán aplazarse o fraccionarse … cuando su situación económico-financiera le impida, de forma transitoria, efectuar el pago en los plazos establecidos». DFN 1/2026 art. 2.Uno (BOB nº 72 de 20-04-2026, in force the same day): debts «cuyo plazo de presentación e ingreso en período voluntario finalice entre la fecha de entrada en vigor de este Decreto Foral Normativo y los tres meses siguientes».');

export const SS_DEFERRAL = deferral('Gipuzkoa', [
  { source: 'Norma Foral 2/2005, General Tributaria de Gipuzkoa, art. 64.1', url: 'https://www.gipuzkoa.eus/documents/2456431/8.6741042E7/NF%202-2005%20(2026).pdf/b8f36f3d-32d7-f2bf-c007-b7e250cb49e2' },
  { source: 'Decreto Foral-Norma 2/2026 de Gipuzkoa, art. 2.1', url: SS_DFNORMA2_2026 },
], 'Read on 2026-12-13. NF 2/2005 art. 64.1 (file «NF 2-2005 (2026)», amendments listed up to Norma Foral 2/2025): debts «podrán aplazarse o fraccionarse en los términos que se fijen reglamentariamente y previa solicitud del obligado tributario, cuando su situación económico-financiera le impida, de forma transitoria, efectuar el pago en los plazos establecidos». DF-Norma 2/2026 art. 2.1 (BOG nº 71 de 20-04-2026, in force the day of publication): self-assessments «cuyo plazo de presentación e ingreso en período voluntario finalice en el periodo comprendido entre la fecha de entrada en vigor del presente decreto foral-norma y los tres meses siguientes».');

export const NA_DEFERRAL = deferral('Navarra', [
  { source: 'Ley Foral 13/2000, General Tributaria de Navarra, art. 52 bis.1', url: 'https://www.navarra.es/es/web/normativa-hacienda/-/ley-foral-13/2000-de-14-de-diciembre-general-tributaria-lfgt-' },
  { source: 'Orden Foral 34/2026 de Navarra, artículo único', url: 'https://www.navarra.es/es/web/normativa-hacienda/-/aplazamiento-excepcional-de-deudas-tributarias-en-la-comunidad-foral-de-navarra-en-respuesta-a-las-consecuencias-econ%C3%B3micas-por-la-crisis-en-oriente-medio-of-34/2026-de-7-de-abril-' },
], 'Read on 2026-12-13 in the Hacienda Foral texts («Fecha de actualización: 11 de diciembre de 2026»). LF 13/2000 art. 52 bis.1 (wording of Ley Foral 17/2025): debts «podrán aplazarse o fraccionarse … cuando su situación económico-financiera le impida, de forma transitoria, efectuar el pago en los plazos establecidos». Orden Foral 34/2026 (BON nº 69 de 10-04-2026): the exceptional deferral covers IRPF and VAT self-assessments «cuyo plazo de presentación e ingreso en período voluntario finalice el 20 de abril de 2026, en el caso de autoliquidaciones de periodicidad trimestral, o el 30 de abril de 2026».');

// --- Canarias IGIC: deduction document and base modification (L5 / L6) ----------------------------------------------
const L20_1991 = 'https://www.boe.es/buscar/act.php?id=BOE-A-1991-14463';
const L20_READ = 'BOE consolidated text of Ley 20/1991 (PDF, «Última modificación: 24 de diciembre de 2022») read on 2026-12-13.';
export const CN_IGIC_ENV: Rule[] = [
  R({
    id: 'igic.deduction.requires_invoice',
    statement: 'IGIC input tax is deductible only with the original invoice (a pro-forma, quote or order is not one), never above the quota expressly shown in it; a copy of the same invoice is not a second deduction. Input tax is borne when the invoice is received (the benchmark convention stated in the prompt deducts in the quarter of the invoice date).',
    citations: [{ source: 'Ley 20/1991, de modificación de los aspectos fiscales del Régimen Económico Fiscal de Canarias, arts. 31.1, 31.4 and 33.4', url: L20_1991 }],
    verified: `Art. 31.1: «Sólo podrán ejercitar el derecho a la deducción los sujetos pasivos que estén en posesión del documento justificativo de su derecho»: «1.º La factura original expedida por quien realice la entrega o preste el servicio»; 31.4: no deduction «en cuantía superior a la cuota tributaria expresa y separadamente consignada»; 33.4: «Se entenderán soportadas las cuotas deducibles … en el momento en que el empresario o profesional que las soportó reciba la correspondiente factura». ${L20_READ}`,
    basis: 'official_text',
    reasoning: 'Art. 31.1 ties the deduction to holding the invoice, so pro-formas give no deduction and a duplicate copy adds nothing; the period follows the stated convention.',
  }),
  R({
    id: 'igic.base.modification',
    statement: 'When an operation is left totally or partly without effect or its price changes after it was made, the IGIC base is modified by that amount; the issuer may regularise the output tax in the return of the period in which the rectification is made (benchmark convention: in the period of the credit note).',
    citations: [{ source: 'Ley 20/1991, arts. 20.Dos and 22.4', url: L20_1991 }],
    verified: `Art. 22.4: «Cuando por resolución firme, judicial o administrativa o con arreglo a Derecho o a los usos de comercio queden sin efecto total o parcialmente las operaciones gravadas o se altere el precio después del momento en que la operación se haya efectuado, la base imponible se modificará en la cuantía correspondiente.» Art. 20.Dos: the rectification is made «en el momento en que se adviertan las causas», and a reduction may be regularised «en la declaración-liquidación correspondiente al periodo en que deba efectuarse la rectificación o en las posteriores hasta el plazo de un año», with the duty to refund the recipient. ${L20_READ}`,
    basis: 'official_text',
    reasoning: 'A return of goods credited in the same quarter reduces the IGIC base of that quarter (art. 22.4), regularised in that period\'s return (art. 20.Dos b), as the prompt states.',
  }),
];
