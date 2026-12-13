/**
 * 2026 filing deadlines of the foral treasuries (2026-12-13): windows read in the regulations and orders of each
 * territory, last days read in each Hacienda's 2026 calendar or form page, and the rule that moves a last day falling
 * on a Saturday or holiday (Álava Decreto Foral 44/2003 as quoted by its calendar; Gipuzkoa form pages and Orden
 * Foral 352/2018; Bizkaia Norma Foral General Tributaria art. 6.4 with Ley 39/2015 art. 30.5 and its calendar note).
 * Only windows whose last day is unambiguous are used: in Navarra all chosen last days are weekdays.
 */
import { VERIFIED_ON_FORAL, r } from './common';
import type { Rule } from './types';
import type { SimTerritory } from '../types';

const R = (s: Parameters<typeof r>[0]): Rule => r({ ...s, verified_on: VERIFIED_ON_FORAL });

/** Last day of each 2026 window per foral territory. Keys: `<form>|<period>`. */
export const FORAL_DEADLINES_2026: Readonly<Partial<Record<SimTerritory, Readonly<Record<string, string>>>>> = {
  'ES-VI': {
    '303|2026-Q1': '2026-04-27', '303|2026-Q2': '2026-07-27', '303|2026-Q3': '2026-10-26',
    '110|2025-Q4': '2026-02-02', '110|2026-Q1': '2026-04-27', '110|2026-Q2': '2026-07-27', '110|2026-Q3': '2026-10-26',
    '203|2026': '2026-10-26', '200|2025': '2026-07-27',
  },
  'ES-BI': {
    '303|2026-Q1': '2026-04-27', '303|2026-Q2': '2026-07-27', '303|2026-Q3': '2026-10-26',
    '110|2026-Q1': '2026-04-27', '110|2026-Q2': '2026-07-27', '110|2026-Q3': '2026-10-26',
    '203|2026': '2026-10-26', '200|2025': '2026-07-27',
  },
  'ES-SS': {
    '300|2026-Q1': '2026-04-27', '300|2026-Q2': '2026-07-27', '300|2026-Q3': '2026-10-26',
    '110|2025-Q4': '2026-02-02', '110|2026-Q1': '2026-04-27', '110|2026-Q2': '2026-07-27', '110|2026-Q3': '2026-10-26',
    '203|2026': '2026-10-26',
  },
  'ES-NA': {
    'F-69|2026-Q1': '2026-04-20', 'F-69|2026-Q2': '2026-08-05', 'F-69|2026-Q3': '2026-10-20',
    'WHT|2026-Q1': '2026-04-20', 'WHT|2026-Q2': '2026-08-05', 'WHT|2026-Q3': '2026-10-20',
    'S-91|2026': '2026-10-20',
  },
};

const VI_CAL = 'https://web.araba.eus/documents/1247685/3486603/CALENDARIO+FISCAL_2026_es_OK.pdf/4f78d99a-fa5e-a6cf-d4b8-802e29c52c95';
const VI_RIVA = 'https://web.araba.eus/documents/d/araba/indices_reglamento_iva-cas-2-pdf';
const VI_RIRPF = 'https://web.araba.eus/documents/d/araba/indice-reglamento_irpf_cas-5-pdf';
const VI_NFIS = 'https://web.araba.eus/documents/d/araba/norma-foral-del-impuesto-sobre-sociedades_cas-3-pdf';
const BI_CAL = 'https://www.bizkaia.eus/documents/d/guest/calendario-fiscal-2026';
const BI_OF362 = 'https://www.bizkaia.eus/lehendakaritza/Bao_bob/2023/09/22/I-1127_cas.pdf';
const BI_RIRPF = 'https://www.bizkaia.eus/documents/880307/15187815/ca_47_2014.pdf/c17e2f7e-e4dd-789c-235e-21add02afe5e';
const BI_NFIS = 'https://www.bizkaia.eus/documents/880307/15187815/ca_11_2013.pdf/5a463c1d-a59b-7e48-6429-80fd22f30bc6';
const BI_NFGT = 'https://www.bizkaia.eus/documents/880307/15187815/ca_2_2005.pdf/42a726d5-08dd-a356-9ed4-70b5bad5a854';
const BOE_LPAC = 'https://www.boe.es/buscar/act.php?id=BOE-A-2015-10565';
const SS_110 = 'https://www.gipuzkoa.eus/es/web/ogasuna/impuestos/modelo/110';
const SS_203 = 'https://www.gipuzkoa.eus/es/web/ogasuna/impuestos/modelo/203';
const SS_300 = 'https://www.gipuzkoa.eus/es/web/ogasuna/impuestos/modelo/300';
const SS_NFGT = 'https://www.gipuzkoa.eus/documents/2456431/8.6741042E7/NF%202-2005%20(2026).pdf/b8f36f3d-32d7-f2bf-c007-b7e250cb49e2';
const SS_OF352 = 'https://www.gipuzkoa.eus/documents/2456431/2840629/Orden+Foral+2018-352/c9010209-b499-735a-8485-2a8162068a66';
const NA_RIVA = 'https://www.navarra.es/es/web/normativa-hacienda/-/reglamento-del-impuesto-sobre-el-valor-a%C3%B1adido-iva-df-86/1993-de-8-de-marzo-';
const NA_RIRPF = 'https://www.navarra.es/es/web/normativa-hacienda/-/reglamento-del-impuesto-sobre-la-renta-de-las-personas-f%C3%ADsicas-df-174/1999-de-24-de-mayo-';
const NA_LFIS = 'https://www.navarra.es/es/web/normativa-hacienda/-/ley-foral-26/2016-de-28-de-diciembre-del-impuesto-sobre-sociedades';
const NA_CAL = 'https://www.navarra.es/es/hacienda/calendario-fiscal';

export const VI_DEADLINES = R({
  id: 'deadline.foral.2026',
  statement: 'Álava 2026: 303 and 110 of the first three quarters by 27 April, 27 July and 26 October (the 25th falls on a weekend); 110 of the fourth quarter of 2025 by 2 February; 203 (foral corporate tax instalment) by 26 October; 200 for 2025 by 27 July.',
  citations: [
    { source: 'Diputación Foral de Álava, Calendario fiscal 2026 (and its monthly pages «Hasta el 2», «Hasta el 27», «Hasta el 26»)', url: VI_CAL },
    { source: 'Decreto Foral 124/1993, Reglamento del IVA de Álava, art. 71.4', url: VI_RIVA },
    { source: 'Decreto Foral 40/2014, Reglamento del IRPF de Álava, art. 104.1', url: VI_RIRPF },
    { source: 'Norma Foral 37/2013, del Impuesto sobre Sociedades de Álava, arts. 126.1 and 130 bis.1', url: VI_NFIS },
  ],
  verified: 'Read on 2026-12-13. RIVA art. 71.4: «durante los veinticinco primeros días naturales del mes siguiente al correspondiente período de liquidación mensual o trimestral». RIRPF art. 104.1: «en los primeros veinticinco días naturales de los meses de abril, julio y octubre» and the last quarter «durante el mes de enero del año inmediato posterior». NF 37/2013 art. 130 bis.1: «En los primeros 25 días naturales del mes de octubre»; art. 126.1: «en el plazo de los 25 días naturales siguientes a los seis meses posteriores a la conclusión del período impositivo». Calendar 2026 («confeccionado en diciembre de 2025»): February «HASTA EL 2»: «Cuarto trimestre 2025» 110; April «HASTA EL 27»: «Primer Trimestre 2026» 110 and «Primer trimestre 2026. Régimen General. Autoliquidación» 303; July «HASTA EL 27»: «Segundo trimestre 2026» 110 and 303, «Declaración-liquidación ejercicio 2025» 200; October «HASTA EL 26»: 203 «sometidos a normativa foral» and «Tercer trimestre 2026. Régimen General. Autoliquidación» 303. Its note: «Si coincidiera la fecha de vencimiento para la presentación de declaraciones tributarias en día festivo o sábado, se trasladará la misma al primer día hábil inmediato siguiente a la fecha de vencimiento que corresponda (Decreto Foral 44/2003 de 7 de marzo BOTHA nº 36 de 28 de marzo de 2003)».',
  basis: 'official_guidance',
  reasoning: 'The regulations give the 25-day (or January) windows; their 2026 last days fall on Saturdays or Sundays and the Diputación\'s calendar prints them moved to the next working day under Decreto Foral 44/2003.',
  note: 'Decreto Foral 44/2003 is cited through the calendar\'s quotation of it. Monthly filers are not generated.',
});

export const BI_DEADLINES = R({
  id: 'deadline.foral.2026',
  statement: 'Bizkaia 2026: 303 and 110 of the first three quarters by 27 April, 27 July and 26 October; 203 (foral corporate tax instalment) by 26 October; 200 for 2025 by 27 July. Each window ends on the 25th, a Saturday or Sunday in those months, and moves to the next working day.',
  citations: [
    { source: 'Orden Foral 362/2023 de Bizkaia (modelo 303), art. 3.Dos', url: BI_OF362 },
    { source: 'Decreto Foral 47/2014, Reglamento del IRPF de Bizkaia, art. 106.2', url: BI_RIRPF },
    { source: 'Norma Foral 11/2013, del Impuesto sobre Sociedades de Bizkaia, arts. 126.1 and 130 bis.1', url: BI_NFIS },
    { source: 'Norma Foral 2/2005, General Tributaria de Bizkaia, art. 6.4', url: BI_NFGT },
    { source: 'Ley 39/2015, del Procedimiento Administrativo Común, art. 30.5', url: BOE_LPAC },
    { source: 'Diputación Foral de Bizkaia, Calendario fiscal 2026', url: BI_CAL },
  ],
  verified: 'Read on 2026-12-13. OF 362/2023 art. 3.Dos: quarterly 303 «en los veinticinco primeros días naturales del mes siguiente a la finalización del correspondiente período de liquidación trimestral». DF 47/2014 art. 106.2: «en los primeros veinticinco días naturales de los meses de abril, julio, octubre y enero». NF 11/2013 art. 130 bis.1: «En los primeros 25 días naturales del mes de octubre»; art. 126.1: «en el plazo de los 25 días naturales siguientes a los seis meses posteriores a la conclusión del período impositivo». NF 2/2005 art. 6.4 («Última modificación normativa: 01/01/2026»): «Tendrán carácter supletorio las disposiciones generales del derecho administrativo». Ley 39/2015 art. 30.5 (BOE consolidated text, «Última modificación: 06 de noviembre de 2024»): «Cuando el último día del plazo sea inhábil, se entenderá prorrogado al primer día hábil siguiente»; 30.2 excludes «los sábados, los domingos y los declarados festivos». Calendar 2026 note: «Cuando alguno de los vencimientos finalice en día festivo o en sábado, el plazo finalizará el día hábil inmediato posterior».',
  basis: 'official_guidance',
  reasoning: 'Each window ends on the 25th (a weekend day in April, July and October 2026 and on 25 July for the 2025 return); the supplementary administrative rule and the Diputación\'s calendar move it to the next working day (27 April, 27 July, 26 October).',
  note: 'January windows are not generated: the calendar shows 1–31 January for some forms while DF 47/2014 art. 106.2 says 25 days, and the order reconciling them was not found.',
});

export const SS_DEADLINES = R({
  id: 'deadline.foral.2026',
  statement: 'Gipuzkoa 2026: 300 (VAT) and 110 of the first three quarters by 27 April, 27 July and 26 October and 110 of the fourth quarter of 2025 by 2 February (31 January is a Saturday); 203 (foral corporate tax instalment) by 26 October.',
  citations: [
    { source: 'Diputación Foral de Gipuzkoa, modelo 300, plazo de presentación', url: SS_300 },
    { source: 'Norma Foral 2/2005, General Tributaria de Gipuzkoa, art. 6.4', url: SS_NFGT },
    { source: 'Ley 39/2015, del Procedimiento Administrativo Común, art. 30.5', url: BOE_LPAC },
    { source: 'Diputación Foral de Gipuzkoa, modelo 110, plazo de presentación', url: SS_110 },
    { source: 'Diputación Foral de Gipuzkoa, modelo 203, plazo de presentación', url: SS_203 },
    { source: 'Orden Foral 352/2018 de Gipuzkoa (modelo 203), art. 6', url: SS_OF352 },
  ],
  verified: 'Read on 2026-12-13. Modelo 300 page: «Trimestral . A presentar dentro de los 25 primeros días naturales de los meses de abril, julio y octubre.» NF 2/2005 art. 6.4 (file «NF 2-2005 (2026)»): «Tendrán carácter supletorio las disposiciones generales del Derecho Administrativo y los preceptos del derecho común»; Ley 39/2015 art. 30.5: «Cuando el último día del plazo sea inhábil, se entenderá prorrogado al primer día hábil siguiente». Modelo 110 page: «La presentación se efectuará en los 25 primeros días naturales de los meses de abril, julio y octubre»; «Por el cuarto trimestre del año, la presentación se efectuará hasta el 31 de enero del año siguiente. Si el último día del plazo de presentación resultara sábado o inhábil, el plazo se prorrogará al día hábil siguiente.» Modelo 203 page and OF 352/2018 art. 6: «entre los días 1 y 25 de octubre, ambos inclusive»; «Cuando el último día del plazo sea inhábil, se entenderá prorrogado al primer día hábil siguiente». Decreto Foral-Resolución 10/2026 (BOG 16-01-2026) lists «a) Los sábados y domingos.» among the 2026 non-working days.',
  basis: 'official_guidance',
  reasoning: 'The windows end on 25 April, 25 July, 25 October and 31 January, all weekend days in 2026; the 110 and 203 rules and, for the 300, the supplementary administrative rule move them to the next working day.',
  note: 'The 200 page does not state the weekend rule, so that form is not generated.',
});

export const NA_DEADLINES = R({
  id: 'deadline.foral.2026',
  statement: 'Navarra 2026: F-69 (VAT) and the quarterly withholding return of the first three quarters by 20 April, 5 August and 20 October; S-91 (corporate tax instalment) by 20 October. All are weekdays, so no move applies.',
  citations: [
    { source: 'Decreto Foral 86/1993, Reglamento del IVA de Navarra, art. 62.4', url: NA_RIVA },
    { source: 'Decreto Foral 174/1999, Reglamento del IRPF de Navarra, art. 90.1', url: NA_RIRPF },
    { source: 'Ley Foral 26/2016, del Impuesto sobre Sociedades de Navarra, art. 68.1', url: NA_LFIS },
    { source: 'Hacienda Foral de Navarra, Calendario fiscal 2026', url: NA_CAL },
  ],
  verified: 'Read on 2026-12-13 in the Hacienda Foral consolidated texts («Fecha de actualización: 11 de diciembre de 2026»). DF 86/1993 art. 62.4 (wording of Decreto Foral 91/2017): quarterly returns «Durante los veinte primeros días naturales del mes siguiente al correspondiente periodo de liquidación trimestral»; «las declaraciones-liquidaciones correspondientes al segundo y al cuarto trimestre podrán presentarse hasta los días 5 de agosto y 31 de enero». DF 174/1999 art. 90.1: «los primeros veinte días naturales del mes siguiente a cada trimestre», with «hasta los días 5 de agosto y 31 de enero». LF 26/2016 art. 68.1: «Durante los veinte primeros días naturales del mes de octubre». Calendar 2026 («confeccionado en el mes de diciembre de 2025»): F-69, the withholding return and 130 on 20 April, 5 August and 20 October; S-91 (normativa de Navarra) on 20 October.',
  basis: 'official_guidance',
  reasoning: 'The windows end on 20 April (Monday), 5 August (Wednesday) and 20 October (Tuesday) 2026, so the last day is the one the regulation names.',
  note: 'Fourth-quarter returns and the S-90 annual return (whose 25 July 2026 last day is a Saturday) are not generated: the legal basis of the weekend move in Navarra was not found, only the calendar note.',
});
