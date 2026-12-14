/**
 * Wave 8 rules (2026-12-12): 2026 filing deadlines (AEAT and ATC calendars, LIS 40.1 and 124.1, RIVA 71.4,
 * Ley 39/2015 art. 30), the Gipuzkoa 2026 employment withholding table and Navarra corporate tax
 * (Ley Foral 26/2016 arts. 12, 28–29, 35 and 51).
 */
import { r } from './common';
import type { Rule } from './types';

const CAL = 'https://sede.agenciatributaria.gob.es/Sede/ayuda/calendario-contribuyente/calendario-contribuyente-2026/calendario-anual/';
const BOE_LIS = 'https://www.boe.es/buscar/act.php?id=BOE-A-2014-12328';
const BOE_RIVA = 'https://www.boe.es/buscar/act.php?id=BOE-A-1992-28925';
const BOE_LPAC = 'https://www.boe.es/buscar/act.php?id=BOE-A-2015-10565';
const BOE_LGT = 'https://www.boe.es/buscar/act.php?id=BOE-A-2003-23186';
const ATC_420 = 'https://www3.gobiernodecanarias.org/tributos/atc/w/modelo-420?ida=51786&prnt=942-44615';
const LFIS_URL = 'https://www.lexnavarra.navarra.es/detalle.asp?r=38307';
const GIP_TABLE = 'https://www.gipuzkoa.eus/es/web/ogasuna/impuestos/retenciones/tabla-retenciones-rendimientos-trabajo-2026';
const GIP_RULES = 'https://www.gipuzkoa.eus/es/web/ogasuna/impuestos/retenciones/reglas-determinar-retencion-trabajo-2026';
const CAL_READ = 'AEAT «Calendario del contribuyente 2026» day pages («Página actualizada: 11/diciembre/2026») read verbatim on 2026-12-12.';
const LFIS = 'LexNavarra consolidated text of Ley Foral 26/2016 (r=38307) read verbatim on 2026-12-12 up to art. 55; the «Nota de Vigencia» texts are links whose content was not served, so amendments are known only as reflected in the consolidated wording.';

/** Last day of each 2026 filing window, as the official calendars print it. Keys: `<form>|<period>`. */
export const DEADLINES_2026: Readonly<Record<string, string>> = {
  '303|2025-Q4': '2026-01-30',
  '303|2026-Q1': '2026-04-20',
  '303|2026-Q2': '2026-07-20',
  '303|2026-Q3': '2026-10-20',
  '111|2025-Q4': '2026-01-20',
  '111|2026-Q1': '2026-04-20',
  '111|2026-Q2': '2026-07-20',
  '111|2026-Q3': '2026-10-20',
  '202|2026-1P': '2026-04-20',
  '202|2026-2P': '2026-10-20',
  '202|2026-3P': '2026-12-21',
  '200|2025': '2026-07-27',
  '369|2026-Q1': '2026-04-30',
  '369|2026-Q2': '2026-07-31',
  '369|2026-Q3': '2026-10-31',
  '420|2026-Q1': '2026-04-20',
  '420|2026-Q2': '2026-07-20',
  '420|2026-Q3': '2026-10-20',
};

export const AEAT_DEADLINES: Rule[] = [
  r({
    id: 'deadline.aeat.2026',
    statement: 'Last day to file in 2026 (state forms): 303 4T 2025 30 January; 111 4T 2025 20 January; 303 and 111 of 1T–3T 2026 on 20 April, 20 July and 20 October; 202 on 20 April, 20 October and 21 December (20 December 2026 is a Sunday); 200 for calendar-year 2025 on 27 July (25 July is a Saturday); 369 (OSS, Union and non-Union schemes) on 30 April, 31 July and 31 October.',
    citations: [
      { source: 'AEAT, Calendario del contribuyente 2026 (day pages «Hasta el 20 de enero», «Hasta el 30 de enero», «Hasta el 20 de abril», «Hasta el 30 de abril», «Hasta el 20 de julio», «Hasta el 27 de julio», «Hasta el 31 de julio», «Hasta el 20 de octubre», «Hasta el 31 de octubre», «Hasta el 21 de diciembre»)', url: `${CAL}abril/hasta-20-abril.html` },
      { source: 'Real Decreto 1624/1992, RIVA, art. 71.4', url: BOE_RIVA },
      { source: 'Ley 27/2014, del IS, arts. 40.1 and 124.1', url: BOE_LIS },
      { source: 'Ley 39/2015, art. 30.2 and 30.5', url: BOE_LPAC },
      { source: 'Ley 58/2003, General Tributaria, art. 7.2', url: BOE_LGT },
    ],
    verified: `${CAL_READ} «Hasta el 20 de enero»: «Cuarto trimestre 2025: 111, 115, …»; «Hasta el 30 de enero»: «Cuarto trimestre 2025. Autoliquidación: 303»; «Hasta el 20 de abril», «Hasta el 20 de julio», «Hasta el 20 de octubre»: «Primer/Segundo/Tercer trimestre 2026: 111, …» and «… Autoliquidación: 303», April and October also «Régimen general: 202»; «Hasta el 21 de diciembre»: «Régimen general: 202»; «Hasta el 27 de julio»: «Declaración anual 2025. Entidades cuyo período impositivo coincida con el año natural: 200, 206, 220.»; «Hasta el 30 de abril…», «Hasta el 31 de julio», «Hasta el 31 de octubre»: «… trimestre 2026: Ventanilla única – Regímenes exterior y de la Unión: 369» («Hasta el 2 de noviembre» does not list 369). RIVA 71.4 (BOE consolidated text read on 2026-12-12, wording in force until RDL 43/2026 takes effect on 1 January 2027): «durante los veinte primeros días naturales del mes siguiente al correspondiente período de liquidación» and the last period «durante los treinta primeros días naturales del mes de enero». LIS 40.1: «En los primeros 20 días naturales de los meses de abril, octubre y diciembre»; 124.1: «en el plazo de los 25 días naturales siguientes a los 6 meses posteriores a la conclusión del período impositivo». Ley 39/2015 30.2 excludes «los sábados, los domingos y los declarados festivos»; 30.5: «Cuando el último día del plazo sea inhábil, se entenderá prorrogado al primer día hábil siguiente.»; LGT 7.2: «Tendrán carácter supletorio las disposiciones generales del derecho administrativo».`,
    basis: 'official_guidance',
    reasoning: 'The calendar prints the last day of each window, already moved past weekends as Ley 39/2015 art. 30.5 requires; the norms give the window and the calendar the date.',
    note: 'Only deadlines falling in 2026 are used. Monthly filers (large companies, REDEME) and non-calendar tax periods are not generated. The 369 of 3T 2026 is not generated: its printed last day (31 October) is a Saturday and the calendar does not move it, which the general weekend rule would.',
  }),
];

export const ATC_DEADLINES: Rule[] = [
  r({
    id: 'deadline.atc.420.2026',
    statement: 'IGIC modelo 420 (quarterly): filed in the first twenty days of the following month: 1–20 April, 1–20 July and 1–20 October 2026 for the first three quarters.',
    effective_to: '2026-10-20',
    citations: [{ source: 'Agencia Tributaria Canaria, Modelo 420 (page modified 13/07/2026)', url: ATC_420 }],
    verified: 'ATC modelo 420 page («Fecha de la última modificación: 13/07/2026») read verbatim on 2026-12-12: «su presentación debe realizarse en los primeros veinte días del mes natural siguiente», «a excepción del mes de enero, que se podrá presentar durante todo el mes (1-31 enero; 1-20 abril, 1-20 julio; 1-20 octubre)».',
    basis: 'official_guidance',
    reasoning: 'The ATC page lists the 2026 windows 1–20 April, July and October; 20 April, 20 July and 20 October 2026 are weekdays, so no move applies.',
    note: 'The fourth quarter (1–31 January; 31 January 2027 is a Sunday) is not generated: whether the ATC moves it was not read.',
  }),
];

export const SS_PAYROLL_WAVE8: Rule[] = [
  r({
    id: 'irpf.ss.withholding_table_2026',
    statement: 'Gipuzkoa 2026: the employment withholding percentage is read from the 2026 table by expected gross annual remuneration (cash and in kind, fixed and foreseeable variable) and number of descendants; for no descendants: 0 % up to 20,000 €, then 7 % … 40 % above 236,060 € (35 brackets). Each payment\'s withholding = percentage × gross payment.',
    citations: [
      { source: 'Diputación Foral de Gipuzkoa, Tabla de retenciones de rendimientos del trabajo 2026', url: GIP_TABLE },
      { source: 'Diputación Foral de Gipuzkoa, Reglas para determinar la retención del trabajo 2026', url: GIP_RULES },
    ],
    verified: 'Gipuzkoa Ogasuna pages read verbatim on 2026-12-12: «Tabla de Retenciones de rendimientos del trabajo 2026», «Tabla de retenciones aplicable con carácter general a cada escala de retribuciones», retention on the «percepción íntegra anual satisfecha»; rules page: «El porcentaje de retención se obtendrá de la tabla de retenciones del trabajo», counting «las retribuciones dinerarias y en especie, tanto fijas como variables, que sean previsibles» and the family situation «existente el día primero del año natural»; minimum 2 % only for contracts shorter than a year, 15 % for special dependent relations. Rows for 0 descendants from 0,00–20.000,00 (0) to 236.060,01–en adelante (40).',
    basis: 'official_guidance',
    reasoning: 'The Diputación publishes the 2026 table as the general withholding rule; with no descendants and an indefinite ordinary contract the percentage is the table row of the gross annual pay.',
    note: 'The decree approving the table was not found on the pages read; the table page itself is the source. Employees are generated with no descendants, ordinary indefinite contracts and pay of 36,000–130,000 €.',
  }),
];

/** Gipuzkoa 2026 table, no descendants: [upper bound of the bracket in cents (inclusive), percentage]. */
export const SS_TABLE_2026_NO_DESCENDANTS: ReadonlyArray<readonly [bigint, number]> = [
  [2_000_000n, 0], [2_051_000n, 7], [2_130_000n, 8], [2_215_000n, 9], [2_322_000n, 10], [2_405_000n, 11], [2_541_000n, 12], [2_744_000n, 13], [2_979_000n, 14],
  [3_261_000n, 15], [3_635_000n, 16], [4_067_000n, 17], [4_456_000n, 18], [4_806_000n, 19], [5_202_000n, 20], [5_678_000n, 21], [6_182_000n, 22], [6_571_000n, 23],
  [7_008_000n, 24], [7_502_000n, 25], [8_073_000n, 26], [8_677_000n, 27], [9_219_000n, 28], [9_835_000n, 29], [10_538_000n, 30], [11_318_000n, 31], [12_203_000n, 32],
  [13_220_000n, 33], [14_414_000n, 34], [15_730_000n, 35], [17_228_000n, 36], [19_041_000n, 37], [21_282_000n, 38], [23_606_000n, 39],
];

export const NA_CIT_WAVE8: Rule[] = [
  r({
    id: 'cit.na.rates',
    statement: 'Navarra corporate tax rates: small companies (economic activity, net turnover of the previous period below 20 M €, not held over 25 % by entities that are not small) 23 %; microenterprises (previous-period turnover up to 1 M €) 19 %; both only if the period\'s net turnover is at least 50 % of the taxable base and never for patrimonial entities.',
    value: 2300,
    citations: [{ source: 'Ley Foral 26/2016, del Impuesto sobre Sociedades de Navarra, arts. 12.1, 12.2 and 51.1.b)', url: LFIS_URL }],
    verified: `${LFIS} Art. 51.1.b): «El 23 por 100 para las pequeñas empresas.» «El tipo de gravamen será del 19 por 100 para las pequeñas empresas que tengan la consideración de microempresas.»; they «solo podrán aplicarse si el importe neto de la cifra de negocios del periodo impositivo … representa al menos el 50 por 100 de la base imponible de dicho periodo»; never for «entidad patrimonial». Art. 12.1: «el importe neto de la cifra de negocios habida en el periodo impositivo inmediato anterior» … «sea inferior a veinte millones de euros», not «participada directa o indirectamente en más de un 25 por 100» by non-small entities; 12.2: microenterprise turnover «igual o inferior a un millón de euros».`,
    basis: 'official_text',
    reasoning: 'Art. 51.1.b) sets 23 % for small companies and 19 % for microenterprises as defined in art. 12, subject to the 50 % turnover-to-base condition.',
    note: 'Only small and micro companies that meet the 50 % condition are generated, so the general 28 % / 25 % of art. 51.1.a) and its conditions never apply. DT 11ª (rate changes) was not read; the consolidated art. 51 wording is applied.',
  }),
  r({
    id: 'cit.na.participation_exemption.art35',
    statement: 'Navarra: dividends are exempt with a holding of at least 5 % held for one year (completable afterwards) and, for non-residents, a foreign tax at a nominal rate of at least 10 %; the exempt amount is reduced by 5 % as management expenses, except for a recipient below 40 M € receiving from a wholly owned subsidiary created after 1 January 2021, in the 3 years after its incorporation.',
    value: 9500,
    citations: [{ source: 'Ley Foral 26/2016, del Impuesto sobre Sociedades de Navarra, art. 35.1, 35.11 and 35.12', url: LFIS_URL }],
    verified: `${LFIS} Art. 35.1: «Estarán exentos los dividendos o participaciones en beneficios cuando se cumplan los siguientes requisitos.» a) «sea, al menos, del 5 por 100», «se deberá poseer de manera ininterrumpida durante el año anterior al día en que sea exigible» or «se deberá mantener posteriormente durante el tiempo necesario para completar dicho plazo»; second-tier test when dividends «representan más del 70 por 100 de los ingresos de la entidad participada»; b) foreign tax «a un tipo nominal de, al menos, el 10 por 100» (or a treaty with exchange of information). 35.11: «se reducirá … en un 5 por 100 en concepto de gastos de gestión»; 35.12: not applied for a recipient «inferior a 40 millones de euros», not patrimonial, not previously in a group or holding 5 %, from an entity constituted after 1 January 2021 wholly owned since constitution, in the 3 years after it.`,
    basis: 'official_text',
    reasoning: 'Art. 35 reproduces the state conditions (5 %, one year, 10 % foreign tax) and the 95 % / 100 % split, so the same computation applies in Navarra.',
    note: 'The generator states that no subsidiary earns over 70 % of its income from dividends or gains on holdings, and foreign subsidiaries are taxed at 10 % or more.',
  }),
  r({
    id: 'cit.na.related_party.art28',
    statement: 'Navarra: operations between an entity and a partner holding at least 25 % are valued at market value; the part of a difference in favour of the partner matching its percentage is a return on own funds for the entity.',
    citations: [{ source: 'Ley Foral 26/2016, del Impuesto sobre Sociedades de Navarra, arts. 28.1 a), 28.2 and 29.2', url: LFIS_URL }],
    verified: `${LFIS} Art. 28.1: «Se considerarán personas o entidades vinculadas las siguientes:» a) «Una entidad y sus socios o partícipes.»; «la participación deberá ser igual o superior al 25 por 100»; 28.2: «Las operaciones efectuadas entre personas o entidades vinculadas se valorarán por su valor de mercado.»; 29.2: where the difference «fuese a favor del socio o partícipe», the part proportional to the holding is «retribución de fondos propios para la entidad» and «participación en beneficios para el socio».`,
    basis: 'official_text',
    reasoning: 'Arts. 28 and 29.2 of the Navarra law mirror LIS 18.1, 18.2 a) and 18.11 a), so the adjustment and the deemed distribution are computed the same way.',
    note: 'The partner has no other relation listed in art. 28.1 (relatives, directors); restitution (29.2) is not generated.',
  }),
];
