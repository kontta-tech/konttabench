import { PGC, STATE_CIT, STATE_INFORMATIVE, STATE_VAT, STATE_WITHHOLDING, r } from './common';
import { CIT_WAVE2, PGC_WAVE2, STATE_VAT_WAVE2, WHT_WAVE2 } from './wave2';
import { CIT_WAVE5, PGC_WAVE5, VAT_WAVE5 } from './wave5';
import { CIT_WAVE6, NA_CIT_WAVE6, PGC_WAVE6, VAT_WAVE6 } from './wave6';
import { LGT_WAVE11 } from './wave11';
import { VAT_WAVE12 } from './wave12';
import { IRPF_WAVE9, LSC_WAVE9, PGC_WAVE9, VAT_WAVE9 } from './wave9';
import { AEAT_DEADLINES, ATC_DEADLINES, NA_CIT_WAVE8, SS_PAYROLL_WAVE8 } from './wave8';
import { CIT_WAVE7, IGIC_WAVE7, IRPF_WAVE7, PGC_WAVE7, VAT_WAVE7 } from './wave7';
import { IRPF_WAVE3, NA_CIT_WAVE4, NA_WHT_ANNUAL, PGC_WAVE4, SS_WHT_ANNUAL, VAT_WAVE3 } from './wave3';
import type { Exclusion, Rule, RulePack } from './types';
import type { SimTerritory } from '../types';

const byId = (rules: Rule[]): Record<string, Rule> => Object.fromEntries(rules.map((x) => [x.id, x]));

const CONCIERTO = 'https://www.boe.es/buscar/act.php?id=BOE-A-2002-9969';
const CONVENIO = 'https://www.boe.es/buscar/act.php?id=BOE-A-1990-31117';
const CONCIERTO_READ = 'BOE consolidated text of Ley 12/2002 (PDF, «Última modificación: 30 de abril de 2025»; arts. 26 and 27 last amended by Ley 3/2025, de 29 de abril, BOE-A-2025-8568, in force 2025-05-01) read on 2026-12-12.';
const CONVENIO_READ = 'BOE consolidated text of Ley 28/1990 (PDF, «Última modificación: 25 de julio de 2025»; arts. 32 and 33 last amended by Ley 4/2025, de 24 de julio, BOE-A-2025-15423, in force 2025-07-26) read on 2026-12-12.';

const concierto: Rule = r({
  id: 'vat.foral.same_rules',
  statement: 'VAT is a concerted tax governed by the same substantive and formal rules as the State (rates, exemptions, reverse charge, deduction). The foral Hacienda may approve its own return forms and deadlines.',
  citations: [{ source: 'Ley 12/2002, Concierto Económico con el País Vasco, art. 26', url: CONCIERTO }],
  verified: `Art. 26: «El Impuesto sobre el Valor Añadido es un tributo concertado que se regirá por las mismas normas sustantivas y formales establecidas en cada momento por el Estado»; second paragraph: the Territorios Históricos «podrán aprobar los modelos de declaración e ingreso». ${CONCIERTO_READ}`,
  basis: 'official_text',
  reasoning: 'Art. 26 of the Concierto says VAT is governed by the same substantive and formal rules as the State, so the state VAT rules apply unchanged; only the form name and deadline differ, and they are not scored.',
});
const conciertoExaccion: Rule = r({
  id: 'vat.foral.exaccion',
  statement: 'A company whose previous-year volume of operations did not exceed 12 M € pays all its VAT to the Diputación Foral of its tax domicile, wherever it operates; the simulated companies stay far below it.',
  citations: [{ source: 'Ley 12/2002, Concierto Económico, art. 27.Uno, regla Tercera', url: CONCIERTO }],
  verified: `Art. 27.Uno.Tercera: «Los sujetos pasivos cuyo volumen total de operaciones en el año anterior no hubiera excedido de 12 millones de euros tributarán en todo caso, y cualquiera que sea el lugar donde efectúen sus operaciones, … a la Diputación Foral correspondiente cuando su domicilio fiscal esté situado en el País Vasco». ${CONCIERTO_READ} Corrected on 2026-12-12: threshold 10 M € → 12 M €, amending law «Ley 1/2025» → Ley 3/2025.`,
  basis: 'official_text',
  reasoning: 'Art. 27.Uno.Tercera of the Concierto assigns small companies to the administration of their domicile; simulated turnover is far below 12 M €, so the whole quota is paid to the foral Hacienda of the domicile.',
});
const convenio: Rule = r({
  id: 'vat.foral.same_rules',
  statement: 'In levying VAT, Navarra applies the same basic principles and substantive and formal rules (taxable events, exemptions, accrual, base, rates, deductions) as the State.',
  citations: [{ source: 'Ley 28/1990, Convenio Económico con Navarra, art. 32', url: CONVENIO }],
  verified: `Art. 32: «En la exacción del Impuesto sobre el Valor Añadido, incluido el recargo de equivalencia, Navarra aplicará los mismos principios básicos, normas sustantivas y formales vigentes en cada momento en territorio del Estado»; Navarra «podrá aprobar los modelos de declaración e ingreso». ${CONVENIO_READ}`,
  basis: 'official_text',
  reasoning: 'Art. 32 of the Convenio binds Navarra to the state substantive VAT rules, so the state VAT rules of this pack apply unchanged in Navarra.',
});
const convenioExaccion: Rule = r({
  id: 'vat.foral.exaccion',
  statement: 'Navarra levies the VAT of companies with tax domicile in Navarra whose previous-year volume of operations did not exceed 12 M €; the simulated companies stay below it and operate only in Navarra.',
  citations: [{ source: 'Ley 28/1990, Convenio Económico, art. 33.1.a)', url: CONVENIO }],
  verified: `Art. 33.1: «Corresponde a la Comunidad Foral de Navarra la exacción del Impuesto sobre el Valor Añadido de los siguientes sujetos pasivos: a) Los que tengan su domicilio fiscal en Navarra y su volumen total de operaciones en el año anterior no hubiere excedido de doce millones de euros». ${CONVENIO_READ} Corrected on 2026-12-12: threshold 10 M € → 12 M €, article «33» → «33.1.a)».`,
  basis: 'official_text',
  reasoning: 'Art. 33 of the Convenio assigns small companies domiciled in Navarra to the Comunidad Foral: domicile in Navarra and turnover below 12 M €, so the whole quota is paid to Navarra.',
});

const BIZKAIA_BLOCKED = 'every bizkaia.eus page (Decreto Foral 47/2014 consolidated PDF, «Normativa vigente IRPF», FAQ pages, BOB) answered with a human-verification page to automated reads on 2026-12-12, so no Bizkaia text could be read';

const IGIC_NA: Exclusion = { generator: 'igic_quarter', kind: 'na', reason: 'IGIC applies only in Canarias.', short_en: 'IGIC applies only in Canarias', short_es: 'El IGIC solo se aplica en Canarias' };
const IGIC_SPECIAL_NA: Exclusion = { generator: 'igic_special', kind: 'na', reason: 'IGIC applies only in Canarias.', short_en: 'IGIC applies only in Canarias', short_es: 'El IGIC solo se aplica en Canarias' };
/** Wave 7 generators that depend on foral personal income tax or corporate tax texts that were not read. */
const WAVE7_FORAL = (who: string): Exclusion[] => [
  { generator: 'payroll_withholding', kind: 'excluded', short_en: 'Foral withholding tables were not read', short_es: 'No se leyeron las tablas forales de retención', reason: `${who}: employment-income withholding follows the foral personal income tax regulation and its own tables; they were not read in wave 7.` },
  { generator: 'participation_exemption', kind: 'excluded', short_en: 'Foral corporate tax: its exemption article was not read', short_es: 'Impuesto sobre Sociedades foral: su artículo de exención no se leyó', reason: `${who}: corporate income tax is foral; its dividend exemption article was not read in wave 7.` },
  { generator: 'related_party_valuation', kind: 'excluded', short_en: 'Foral corporate tax: its related-party article was not read', short_es: 'Impuesto sobre Sociedades foral: su artículo de operaciones vinculadas no se leyó', reason: `${who}: corporate income tax is foral; its related-party valuation article was not read in wave 7.` },
  IGIC_SPECIAL_NA,
  { generator: 'filing_deadline', kind: 'excluded', short_en: 'The foral 2026 filing calendar could not be read and verified', short_es: 'No se pudo leer ni verificar el calendario foral de 2026', reason: `${who}: the foral 2026 filing calendar (and whether deadlines falling on weekends move) could not be read verbatim in wave 8.` },
];
/** Wave 9 generators built only from state texts: foral IRPF and the foral side of the OSS were not read. */
const WAVE9_FORAL = (who: string): Exclusion[] => [
  { generator: 'self_employed_simplified', kind: 'excluded', short_en: 'Foral personal income tax: its simplified estimation was not read', short_es: 'IRPF foral: su estimación simplificada no se leyó', reason: `${who}: the personal income tax of individuals is foral; its simplified direct estimation rules were not read in wave 9.` },
  { generator: 'oss_electronic_services', kind: 'excluded', short_en: 'How the foral agreement handles OSS operations was not read', short_es: 'No se leyó cómo trata el régimen foral las operaciones de la ventanilla única', reason: `${who}: the OSS return (369) is filed with the AEAT; how the Concierto/Convenio assigns these operations to the foral treasury was not read in wave 9.` },
];
/** Wave 10 environment tasks: built on the state VAT and withholding quarters. */
const ENV_FORAL = (who: string, closeBuilt = true): Exclusion[] => [
  ...(closeBuilt ? [] : [{ generator: 'env_quarter_close', kind: 'excluded' as const, short_en: 'The Bizkaia withholding text could not be read', short_es: 'No se pudo leer el texto de retenciones de Bizkaia', reason: `${who}: the L6 quarter close needs the withholding quarter, which is not built in Bizkaia (texts blocked by human verification).` }]),
  { generator: 'env_cash_planning', kind: 'excluded', short_en: 'Environment task built on the state calendar only', short_es: 'Tarea de entorno construida solo sobre el calendario estatal', reason: `${who}: the L7 cash planning uses the state withholding return and the AEAT 2026 calendar; the foral ones were not combined in wave 10.` },
];
/** Audit D3: no foral VAT law was read, so VAT research questions are not asked in VI, BI and SS (Navarra keeps LFIS items). */
const RESEARCH_FORAL = (who: string): Exclusion => ({ generator: 'normative_research', kind: 'excluded', short_en: 'The foral VAT and tax texts with their own numbering were not read', short_es: 'No se leyeron los textos forales con su propia numeración', reason: `${who}: research questions cite the precept itself; the foral VAT decree and the foral tax laws of this territory were not read, and a LIVA citation is not the foral legal basis.` });
const ENV_CN: Exclusion[] = [
  { generator: 'env_vat_investigation', kind: 'excluded', short_en: 'IGIC version of the environment task not built', short_es: 'No se construyó la versión IGIC de la tarea de entorno', reason: 'Canarias: the L5 investigation is built on the VAT quarter; an IGIC version was not built in wave 10.' },
  { generator: 'env_quarter_close', kind: 'excluded', short_en: 'IGIC version of the environment task not built', short_es: 'No se construyó la versión IGIC de la tarea de entorno', reason: 'Canarias: the L6 quarter close is built on the VAT 303; an IGIC 420 version was not built in wave 10.' },
  { generator: 'env_vat_inspection', kind: 'na', short_en: 'Canarias is outside the VAT territory (IGIC applies)', short_es: 'Canarias está fuera del territorio del IVA (se aplica el IGIC)', reason: 'Canarias is outside the VAT territory; the L6 inspection response is built on the VAT deduction rule (LIVA art. 97); the IGIC equivalent was not read.' },
];
const OUTSIDE_VAT_W9 = (generator: string, what: string): Exclusion => ({ generator, kind: 'na', short_en: 'Canarias is outside the VAT territory (IGIC applies)', short_es: 'Canarias está fuera del territorio del IVA (se aplica el IGIC)', reason: `Canarias is outside the VAT territory; ${what} were not read in wave 9.` });
const OUTSIDE_VAT_W7 = (generator: string, what: string): Exclusion => ({ generator, kind: 'na', short_en: 'Canarias is outside the VAT territory (IGIC applies)', short_es: 'Canarias está fuera del territorio del IVA (se aplica el IGIC)', reason: `Canarias is outside the VAT territory; ${what} were not read in wave 7.` });

/** `cit`: [full reason, short English reason, short Spanish reason]. `en`/`es`: short reasons for 347/349. */
const NO_FORAL_INFORMATIVE = (who: string, cit: [string, string, string], en = 'The foral official text could not be verified', es = 'No se pudo verificar el texto oficial foral'): Exclusion[] => [
  { generator: 'ops347', kind: 'excluded', short_en: en, short_es: es, reason: `${who}: the annual return of operations with third parties is a foral form; its 2026 threshold, amount (VAT included or not) and exclusions were not confirmed from an official foral text.` },
  { generator: 'ops349', kind: 'excluded', short_en: en, short_es: es, reason: `${who}: the foral recapitulative statement of intra-EU operations (periodicity, keys) was not confirmed from an official foral text.` },
  { generator: 'cit_instalment', kind: 'excluded', short_en: cit[1], short_es: cit[2], reason: cit[0] },
];

const NOT_READ_EN = 'The official text for this territory was not read in wave 2';
const NOT_READ_ES = 'El texto oficial de este territorio no se leyó en la ola 2';
const WAVE2_FORAL = (who: string, annualWithholdingBuilt = false, citAdjustmentsBuilt = false): Exclusion[] => [
  { generator: 'cit_quota', kind: 'excluded', short_en: 'Foral corporate tax: its rates were not read', short_es: 'Impuesto sobre Sociedades foral: sus tipos no se leyeron', reason: `${who}: corporate income tax is foral; its 2026 rates were not read.` },
  { generator: 'import_vat', kind: 'excluded', short_en: 'Import VAT collection in this territory was not read', short_es: 'No se leyó cómo se exige aquí el IVA de importación', reason: `${who}: how the Concierto/Convenio assigns the collection of import VAT was not read.` },
  { generator: 'capitalisation_reserve', kind: 'excluded', short_en: 'Foral corporate tax: its capitalisation rule was not read', short_es: 'Impuesto sobre Sociedades foral: su norma no se leyó', reason: `${who}: corporate income tax is foral; its equivalent of the capitalisation reserve was not read.` },
  { generator: 'self_employed_130', kind: 'excluded', short_en: 'Foral personal income tax: its instalment rule was not read', short_es: 'IRPF foral: su norma de pagos fraccionados no se leyó', reason: `${who}: the personal income tax of individuals is foral; the foral instalment article was not read.` },
  ...(annualWithholdingBuilt ? [] : [{ generator: 'withholding_annual', kind: 'excluded', short_en: NOT_READ_EN, short_es: NOT_READ_ES, reason: `${who}: the foral annual withholding summary (regulation article and form) was not read in the foral text.` } as Exclusion]),
  ...(citAdjustmentsBuilt ? [] : [{ generator: 'cit_adjustments', kind: 'excluded', short_en: 'Foral corporate tax: its articles were not read in wave 2', short_es: 'Impuesto sobre Sociedades foral: sus artículos no se leyeron en la ola 2', reason: `${who}: corporate income tax is foral (own Norma Foral); its non-deductible expenses, impairment and free-depreciation articles were not read in wave 2.` } as Exclusion]),

];
const OUTSIDE_VAT = (generator: string, what: string): Exclusion => ({ generator, kind: 'na', short_en: 'Canarias is outside the VAT territory (IGIC applies)', short_es: 'Canarias está fuera del territorio del IVA (se aplica el IGIC)', reason: `Canarias is outside the VAT territory; ${what} was not read in wave 2.` });
const WAVE2_CN: Exclusion[] = [
  OUTSIDE_VAT('import_vat', 'the IGIC and AIEM on imports'),
  OUTSIDE_VAT('vat_bad_debt', 'the IGIC base modification for uncollectible credits'),
  OUTSIDE_VAT('prorrata_regularization', 'the IGIC prorrata'),
  OUTSIDE_VAT('recargo_equivalencia', 'the IGIC régimen de comerciantes minoristas'),
  OUTSIDE_VAT('reverse_charge_construction', 'the IGIC reverse charge'),
  OUTSIDE_VAT('vat_rectification', 'the IGIC rectification rules'),
];

const COMUN: RulePack = {
  territory: 'ES-COMUN',
  fiscal_year: 2026,
  administration: 'Agencia Estatal de Administración Tributaria (AEAT)',
  rules: byId([...STATE_VAT, ...STATE_VAT_WAVE2, ...VAT_WAVE5, ...VAT_WAVE6, ...VAT_WAVE3, ...VAT_WAVE7, ...VAT_WAVE9, ...VAT_WAVE12, ...STATE_WITHHOLDING, ...WHT_WAVE2, ...IRPF_WAVE3, ...STATE_CIT, ...CIT_WAVE2, ...CIT_WAVE5, ...CIT_WAVE6, ...CIT_WAVE7, ...IRPF_WAVE7, ...IRPF_WAVE9, ...AEAT_DEADLINES, ...LGT_WAVE11, ...STATE_INFORMATIVE, ...PGC, ...PGC_WAVE2, ...PGC_WAVE4, ...PGC_WAVE5, ...PGC_WAVE6, ...PGC_WAVE7, ...PGC_WAVE9, ...LSC_WAVE9]),
  excluded: [IGIC_NA, IGIC_SPECIAL_NA],
};

const BI: RulePack = {
  territory: 'ES-BI',
  fiscal_year: 2026,
  administration: 'Hacienda Foral de Bizkaia',
  rules: byId([...STATE_VAT, ...STATE_VAT_WAVE2, ...VAT_WAVE3, ...VAT_WAVE7, ...VAT_WAVE9, ...VAT_WAVE12, concierto, conciertoExaccion, ...PGC, ...PGC_WAVE2, ...PGC_WAVE4, ...PGC_WAVE5, ...PGC_WAVE6, ...PGC_WAVE7, ...PGC_WAVE9, ...LSC_WAVE9]),
  excluded: [RESEARCH_FORAL('Bizkaia'), ...ENV_FORAL('Bizkaia', false), ...WAVE9_FORAL('Bizkaia'), ...WAVE2_FORAL('Bizkaia'), ...WAVE7_FORAL('Bizkaia'), 
    ...NO_FORAL_INFORMATIVE('Bizkaia', [`Bizkaia: the foral corporate income tax regulates its own payments on account; ${BIZKAIA_BLOCKED}.`, 'The Bizkaia official text could not be read and verified', 'No se pudo leer ni verificar el texto oficial de Bizkaia'], 'The Bizkaia official text could not be read and verified', 'No se pudo leer ni verificar el texto oficial de Bizkaia'),
    { generator: 'withholding_quarter', kind: 'excluded', short_en: 'The Bizkaia official text could not be read and verified', short_es: 'No se pudo leer ni verificar el texto oficial de Bizkaia', reason: `Bizkaia: the withholding timing rule and rates (Decreto Foral 47/2014) were only known from search summaries of official FAQ pages; ${BIZKAIA_BLOCKED}. Removed on 2026-12-12 until the decree can be read.` },
    IGIC_NA,
  ],
};

const GIP_RET_2026 = 'https://www.gipuzkoa.eus/es/web/ogasuna/impuestos/retenciones/retenciones-2026';
const GIP_DF33_2018 = 'https://www.gipuzkoa.eus/documents/2456431/6150830/DF+33-2014+(2-2018).pdf/8a554458-dd89-7894-880f-527c56cb8af3';
const GIP_DF33_BOG = 'https://www.gipuzkoa.eus/documents/2456431/2530438/DF%2B33%2B2014.pdf/4a63d8a1-e1c4-76e7-5d31-dbae1838d766';
const GIP_110 = 'https://www.gipuzkoa.eus/es/web/ogasuna/impuestos/modelo/110';
const GIP_READ = 'Read on 2026-12-12: DF 33/2014 as published in the BOG nº 198 of 17-10-2014 (PDF linked from the Diputación\'s modelo 110 page) and the Diputación\'s consolidated text «Texto vigente a 31/12/2018» (the most recent consolidation the Diputación publishes; it lists every amending decree to that date).';

const SS: RulePack = {
  territory: 'ES-SS',
  fiscal_year: 2026,
  administration: 'Hacienda Foral de Gipuzkoa',
  rules: byId([
    ...STATE_VAT, ...STATE_VAT_WAVE2, ...VAT_WAVE3, ...VAT_WAVE7, ...VAT_WAVE9, ...VAT_WAVE12,
    concierto,
    conciertoExaccion,
    SS_WHT_ANNUAL,
    ...SS_PAYROLL_WAVE8,
    ...PGC, ...PGC_WAVE2, ...PGC_WAVE4, ...PGC_WAVE5, ...PGC_WAVE6, ...PGC_WAVE7, ...PGC_WAVE9, ...LSC_WAVE9,
    r({
      id: 'wht.timing.payment',
      statement: 'The obligation to withhold arises when the income is paid; withholdings are declared for the calendar quarter in which the income was paid (first 25 days of April, July and October; the fourth quarter by 31 January).',
      citations: [
        { source: 'Decreto Foral 33/2014, Reglamento del IRPF de Gipuzkoa, arts. 97.1 and 120.1 (BOG 17-10-2014)', url: GIP_DF33_BOG },
        { source: 'Decreto Foral 33/2014, texto vigente a 31/12/2018 (Diputación Foral de Gipuzkoa)', url: GIP_DF33_2018 },
        { source: 'Diputación Foral de Gipuzkoa, modelo 110, plazo de presentación', url: GIP_110 },
      ],
      verified: `Art. 97.1: «Con carácter general, la obligación de retener o ingresar a cuenta nacerá en el momento en que se satisfagan o abonen las rentas correspondientes» (identical in the 2014 BOG text and the 31/12/2018 consolidation, whose notes amend only 97.2 and 97.3); art. 120.1: quarterly declaration «que correspondan por el trimestre natural inmediato anterior». Modelo 110 page: «en los 25 primeros días naturales de los meses de abril, julio y octubre» and «Por el cuarto trimestre del año, la presentación se efectuará hasta el 31 de enero del año siguiente». ${GIP_READ}`,
      basis: 'official_text',
      reasoning: 'Art. 97.1 DF 33/2014 ties the obligation to payment and the 2026 modelo 110 page sets the quarterly return: same payment-date rule as the State, Álava and Navarra.',
      note: 'No Diputación consolidation after 31/12/2018 is published (its «Normativa vigente» list loads dynamically and could not be read); amendments to art. 97.1 after 2018 were not seen.',
    }),
    r({
      id: 'wht.rate.professional',
      statement: 'Withholding on professional activity income: 15 % (7 % at the start of activity, not used).',
      value: 1500,
      citations: [
        { source: 'Diputación Foral de Gipuzkoa, Retenciones 2026', url: GIP_RET_2026 },
        { source: 'Decreto Foral 33/2014, Reglamento del IRPF de Gipuzkoa, art. 108.1', url: GIP_DF33_2018 },
      ],
      verified: `Retenciones 2026 page (Diputación Foral de Gipuzkoa) read on 2026-12-12, «Actividades profesionales»: «General: 15%»; «Para quienes inician su actividad profesional (retención en el año de inicio y en los dos siguientes): 7%». Art. 108.1 (consolidated to 31/12/2018): «se aplicará el tipo de retención del 15 por 100 sobre los ingresos íntegros satisfechos». ${GIP_READ}`,
      basis: 'official_guidance',
      reasoning: 'The Diputación\'s 2026 withholding page gives 15 % as the general rate for professional activities; simulated professionals are established ones, so it applies.',
    }),
    r({
      id: 'wht.rate.rent',
      statement: 'Withholding on rent of urban property: 19 %.',
      value: 1900,
      citations: [
        { source: 'Diputación Foral de Gipuzkoa, Retenciones 2026', url: GIP_RET_2026 },
        { source: 'Decreto Foral 33/2014, Reglamento del IRPF de Gipuzkoa, art. 113', url: GIP_DF33_2018 },
      ],
      verified: `Retenciones 2026 page read on 2026-12-12, «Rendimientos del capital inmobiliario»: «Arrendamiento y subarrendamiento de inmuebles: 19%». Art. 113 (consolidated to 31/12/2018): «el porcentaje del 19 por 100 sobre todos los conceptos que se satisfagan al arrendador, excluido el Impuesto sobre el Valor Añadido». ${GIP_READ} Added on 2026-12-12 (previously excluded).`,
      basis: 'official_guidance',
      reasoning: 'Business premises rent: 19 % on the rent without VAT.',
    }),
  ]),
  excluded: [RESEARCH_FORAL('Gipuzkoa'), ...ENV_FORAL('Gipuzkoa'), ...WAVE9_FORAL('Gipuzkoa'), ...WAVE2_FORAL('Gipuzkoa', true), ...WAVE7_FORAL('Gipuzkoa').filter((e) => e.generator !== 'payroll_withholding'), 
    ...NO_FORAL_INFORMATIVE('Gipuzkoa', ['Gipuzkoa: the foral pago fraccionado (modelo 203, Norma Foral 2/2014 art. 130 bis) is not due by entities that are «microempresa o pequeña empresa» and is paid only in October (Diputación modelo 203 page, read 2026-12-12); its base and percentage for medium companies were not read, and the art. 40.2 LIS rule does not apply.', 'Small companies are exempt under the foral rule; its percentage could not be verified', 'Las pequeñas empresas están exentas según la norma foral; su porcentaje no se pudo verificar']),
    IGIC_NA,
  ],
};

const ALA_RIRPF = 'https://web.araba.eus/documents/d/araba/indice-reglamento_irpf_cas-5-pdf';
const ALA_READ = 'Diputación Foral de Álava consolidated text of Decreto Foral 40/2014 (BOTHA nº 89 de 8-8-14), updated to Decreto Foral 19/2026 (BOTHA nº 60 de 27-5-26), linked from «Normativa tributaria actual» on web.araba.eus, read on 2026-12-12 (the Diputación labels it divulgative).';

const VI: RulePack = {
  territory: 'ES-VI',
  fiscal_year: 2026,
  administration: 'Hacienda Foral de Álava',
  rules: byId([
    ...STATE_VAT, ...STATE_VAT_WAVE2, ...VAT_WAVE3, ...VAT_WAVE7, ...VAT_WAVE9, ...VAT_WAVE12,
    concierto,
    conciertoExaccion,
    ...PGC, ...PGC_WAVE2, ...PGC_WAVE4, ...PGC_WAVE5, ...PGC_WAVE6, ...PGC_WAVE7, ...PGC_WAVE9, ...LSC_WAVE9,
    r({
      id: 'wht.timing.payment',
      statement: 'The obligation to withhold arises when the income is paid; withholdings of income paid in the calendar quarter are declared in the first 25 days of April, July and October (the fourth quarter during January).',
      citations: [{ source: 'Decreto Foral 40/2014, Reglamento del IRPF de Álava, arts. 81.1 and 104.1', url: ALA_RIRPF }],
      verified: `Art. 81.1: «Con carácter general, la obligación de retener o ingresar a cuenta nacerá en el momento en que se satisfagan o abonen las rentas correspondientes»; art. 104.1: declaration «en los primeros veinticinco días naturales de los meses de abril, julio y octubre … por el trimestre natural inmediato anterior» and the last quarter «durante el mes de enero». ${ALA_READ} Added on 2026-12-12 (previously excluded).`,
      basis: 'official_text',
      reasoning: 'Same payment-date rule as the State: income is declared in the quarter in which it is paid.',
    }),
    r({
      id: 'wht.rate.professional',
      statement: 'Withholding on professional activity income: 15 % (7 % at the start of activity, not used).',
      value: 1500,
      citations: [{ source: 'Decreto Foral 40/2014, Reglamento del IRPF de Álava, art. 92.1', url: ALA_RIRPF }],
      verified: `Art. 92.1 (last amended by Decreto Foral 42/2025): «se aplicará el tipo de retención del 15 por ciento sobre los ingresos íntegros satisfechos»; 7 % «en el período impositivo de inicio de actividades y en los dos siguientes». ${ALA_READ}`,
      basis: 'official_text',
      reasoning: 'Simulated professionals are established ones, so the general 15 % applies.',
    }),
    r({
      id: 'wht.rate.rent',
      statement: 'Withholding on rent of urban property: 19 %.',
      value: 1900,
      citations: [{ source: 'Decreto Foral 40/2014, Reglamento del IRPF de Álava, art. 97', url: ALA_RIRPF }],
      verified: `Art. 97: «arrendamiento o subarrendamiento de inmuebles urbanos, cualquiera que sea su calificación, será el resultado de aplicar el porcentaje del 19 por ciento sobre todos los conceptos que se satisfagan al arrendador, excluido el Impuesto sobre el Valor Añadido». ${ALA_READ}`,
      basis: 'official_text',
      reasoning: 'Business premises rent: 19 % on the rent without VAT.',
    }),
  ]),
  excluded: [RESEARCH_FORAL('Álava'), ...ENV_FORAL('Álava'), ...WAVE9_FORAL('Álava'), ...WAVE2_FORAL('Álava'), ...WAVE7_FORAL('Álava'), 
    ...NO_FORAL_INFORMATIVE('Álava', ['Álava: under Norma Foral 37/2013 art. 130 bis the pago fraccionado is due only by medium and large companies («No deberán presentar pago fraccionado las entidades que tengan la consideración de microempresa» …, Diputación information sheet read 2026-12-12); its base and percentage were not read, and the art. 40.2 LIS rule does not apply.', 'Small companies are exempt under the foral rule; its percentage could not be verified', 'Las pequeñas empresas están exentas según la norma foral; su porcentaje no se pudo verificar']),
    IGIC_NA,
  ],
};

const NAV_RIRPF = 'https://www.lexnavarra.navarra.es/detalle.asp?r=10615';
const NAV_RIRPF_HACIENDA = 'https://www.navarra.es/es/web/normativa-hacienda/-/reglamento-del-impuesto-sobre-la-renta-de-las-personas-f%C3%ADsicas-df-174/1999-de-24-de-mayo-';
const NAV_TABLA ='https://www.navarra.es/documents/48192/9456380/tabla+de+retenciones.pdf/d15b05c0-4390-8fa7-3879-6ee80bd28cb0';
const NAV_READ = 'LexNavarra (Gobierno de Navarra legislation database) current text of Decreto Foral 174/1999, Reglamento del IRPF, read on 2026-12-12; the «Nota de vigencia» texts next to each article could not be displayed.';

const NA: RulePack = {
  territory: 'ES-NA',
  fiscal_year: 2026,
  administration: 'Hacienda Foral de Navarra',
  rules: byId([
    ...STATE_VAT, ...STATE_VAT_WAVE2, ...VAT_WAVE3, ...VAT_WAVE7, ...VAT_WAVE9, ...VAT_WAVE12,
    convenio,
    convenioExaccion,
    ...NA_CIT_WAVE4, ...NA_CIT_WAVE6, ...NA_CIT_WAVE8,
    NA_WHT_ANNUAL,
    ...PGC, ...PGC_WAVE2, ...PGC_WAVE4, ...PGC_WAVE5, ...PGC_WAVE6, ...PGC_WAVE7, ...PGC_WAVE9, ...LSC_WAVE9,
    r({
      id: 'wht.timing.payment',
      statement: 'The obligation to withhold arises when the income is paid; withholdings are declared for the quarter in which the income was paid.',
      citations: [
        { source: 'Decreto Foral 174/1999, Reglamento del IRPF de Navarra, art. 68.1 (Hacienda Foral de Navarra consolidated text, «Fecha de actualización: 11 de diciembre de 2026»)', url: NAV_RIRPF_HACIENDA },
        { source: 'Decreto Foral 174/1999, Reglamento del IRPF de Navarra, arts. 68.1 and 90.1 (LexNavarra)', url: NAV_RIRPF },
      ],
      verified: `Hacienda Foral de Navarra consolidated text (updated 11-12-2026), art. 68.1: «Con carácter general, la obligación de retener nacerá en el momento en que se satisfagan o abonen las rentas correspondientes» (no amendment annotation on apartado 1; the DF 79/2018 annotation concerns apartado 3). Replaces the 2010 Hacienda criterion previously cited. LexNavarra art. 90.1: quarterly declaration in «los primeros veinte días naturales del mes siguiente a cada trimestre», with the extension «hasta los días 5 de agosto y 31 de enero, respectivamente». ${NAV_READ}`,
      basis: 'official_text',
      reasoning: 'Art. 68.1 DF 174/1999 ties the obligation to payment and art. 90.1 sets the quarterly return: income is declared in the quarter in which it is paid, whatever its invoice or accrual date.',
    }),
    r({
      id: 'wht.rate.professional',
      statement: 'Withholding on professional activity income: 15 %.',
      value: 1500,
      citations: [
        { source: 'Decreto Foral 174/1999, Reglamento del IRPF de Navarra, art. 78.1', url: NAV_RIRPF },
        { source: 'Hacienda Foral de Navarra, Tabla de otras retenciones', url: NAV_TABLA },
      ],
      verified: `Art. 78.1: «se aplicará el tipo de retención del 15 por 100 sobre los ingresos íntegros satisfechos» (7 % only for listed activities, none simulated); Hacienda Foral table «OTROS PORCENTAJES DE RETENCIÓN»: «Actividades profesionales 15». ${NAV_READ} Added on 2026-12-12 (previously excluded).`,
      basis: 'official_text',
      reasoning: 'Simulated invoices are generic «Honorarios profesionales» of established professionals, none of the activities listed for 7 % in art. 78.1.',
    }),
    r({
      id: 'wht.rate.rent',
      statement: 'Withholding on rent of urban property: 19 %.',
      value: 1900,
      citations: [
        { source: 'Decreto Foral 174/1999, Reglamento del IRPF de Navarra, art. 83', url: NAV_RIRPF },
        { source: 'Hacienda Foral de Navarra, Tabla de otras retenciones', url: NAV_TABLA },
      ],
      verified: `Art. 83: «será el resultado de aplicar el porcentaje del 19 por 100 sobre todos los conceptos que se satisfagan al arrendador»; Hacienda Foral table, note (**): «La retención a practicar sobre los rendimientos procedentes del arrendamiento o subarrendamiento de inmuebles, cualquiera que sea su calificación, será del 19 %» (5 % only for rústicos). ${NAV_READ} Added on 2026-12-12 (was excluded).`,
      basis: 'official_text',
      reasoning: 'Business premises are urban property: 19 % on the rent without VAT.',
    }),
  ]),
  excluded: [...ENV_FORAL('Navarra'), ...WAVE9_FORAL('Navarra'), ...WAVE2_FORAL('Navarra', true, true).filter((e) => e.generator !== 'cit_quota'), ...WAVE7_FORAL('Navarra').filter((e) => e.generator !== 'participation_exemption' && e.generator !== 'related_party_valuation'), 
    ...NO_FORAL_INFORMATIVE('Navarra', ['Navarra: the foral pago fraccionado (modelo S91, Ley Foral 26/2016 art. 68) is computed «en función de la cuota efectiva del último periodo impositivo cerrado» and paid only in October for companies under Navarra law (Gobierno de Navarra S91 page, read 2026-12-12); the article text and its percentage could not be read, and the art. 40.2 LIS rule does not apply.', 'The Navarra rule differs and its percentage could not be verified', 'La norma de Navarra es distinta y su porcentaje no se pudo verificar']),
    IGIC_NA,
  ],
};

const IGIC_TR = 'https://www.boe.es/buscar/act.php?id=BOC-j-2025-90249';
const ATC_420 = 'https://www3.gobiernodecanarias.org/tributos/atc/w/modelo-420?ida=51786&prnt=942-44615';
const IGIC_READ = 'BOE consolidated text of Decreto Legislativo 1/2025, de 13 de octubre (texto refundido IGIC y AIEM, BOC nº 207 de 20-10-2025, in force 2025-10-21) read on 2026-12-12: art. 32.1 in the version in force from 2026-01-01 (apartado 1 amended by Ley 9/2025, de 23 de diciembre, disposición final 9.2, BOE-A-2026-7560); the consolidation is updated to 07/04/2026 and flagged «última actualización en proceso».';

const CN: RulePack = {
  territory: 'ES-CN',
  fiscal_year: 2026,
  administration: 'Agencia Tributaria Canaria (IGIC) and AEAT (IRPF withholding, IS)',
  rules: byId([
    r({
      id: 'igic.rate.general',
      statement: 'General IGIC rate 7 %, applicable to deliveries and services not subject to another rate.',
      value: 700,
      effective_to: '2026-09-30',
      citations: [
        { source: 'Decreto Legislativo 1/2025, texto refundido IGIC y AIEM, art. 32.1 and 32.3', url: IGIC_TR },
        { source: 'Agencia Tributaria Canaria, Modelo 420 (page updated 13/07/2026)', url: ATC_420 },
      ],
      verified: `Art. 32.1: «El tipo general en el impuesto general indirecto canario es el 7 %, siendo aplicable a las entregas, importaciones de bienes y prestaciones de servicios que no se encuentren sometidas a ninguno de los otros tipos impositivos»; 32.3: the rate in force at accrual. Arts. 33–37 (other rates) list no consulting/engineering service; art. 21 exempts only rent of land and housing, not business premises. ATC modelo 420 page: quarterly return, Q1–Q3 filed 1–20 April/July/October. ${IGIC_READ} Corrected on 2026-12-12: the earlier mention of a «Decreto-ley 3/2026» was not found in any official source and was removed.`,
      basis: 'official_text',
      reasoning: 'Art. 32.1 of the 2025 consolidated IGIC text sets 7 % for operations not subject to another rate; consulting/engineering services and business-premises rent fall under no reduced, zero or increased rate.',
      note: 'Q4 2026 is not covered: the consolidation is flagged as being updated and later 2026 measures (e.g. December fuel measures announced by the ATC) were not read.',
    }),
    r({
      id: 'vat.period.policy',
      statement: 'Benchmark convention stated in every prompt: output tax accrues on the invoice date; received invoices are deducted in the quarter of their invoice date (the company deducts 100 %).',
      effective_to: '2026-09-30',
      citations: [{ source: 'Decreto Legislativo 1/2025, texto refundido IGIC y AIEM, art. 32.3', url: IGIC_TR }],
      verified: `Art. 32.3: «El tipo de gravamen aplicable a cada operación será el vigente en el momento del devengo». ${IGIC_READ} The deduction period is fixed by the prompt, not read from the IGIC law (its deduction articles are in Ley 20/1991, not read).`,
      basis: 'convention',
      reasoning: 'The convention is stated in the prompt so the period is not a matter of interpretation, without relying on the IGIC deduction-period rule.',
    }),
    ...STATE_WITHHOLDING, ...WHT_WAVE2, ...IRPF_WAVE3,
    ...STATE_CIT, ...CIT_WAVE2, ...CIT_WAVE5, ...CIT_WAVE6, ...CIT_WAVE7, ...IRPF_WAVE7, ...IRPF_WAVE9, ...IGIC_WAVE7, ...AEAT_DEADLINES, ...LGT_WAVE11, ...ATC_DEADLINES,
    ...PGC, ...PGC_WAVE2, ...PGC_WAVE4, ...PGC_WAVE5, ...PGC_WAVE6, ...PGC_WAVE7, ...PGC_WAVE9, ...LSC_WAVE9,
  ]),
  excluded: [...ENV_CN, ...WAVE2_CN, OUTSIDE_VAT_W9('place_of_supply_services', 'the IGIC place-of-supply rules'), OUTSIDE_VAT_W9('oss_electronic_services', 'the IGIC treatment of electronic services'), OUTSIDE_VAT_W9('vat_cash_accounting', 'the IGIC cash-accounting regime'), OUTSIDE_VAT_W9('vat_advance_payments', 'the IGIC accrual rules for advances'), OUTSIDE_VAT_W7('vat_accrual', 'the IGIC accrual rules'), OUTSIDE_VAT_W7('vat_exempt_leases', 'the IGIC exemptions for leases'), 
    { generator: 'vat_quarter', kind: 'na', short_en: 'Canarias is outside the VAT territory (IGIC applies)', short_es: 'Canarias está fuera del territorio del IVA (se aplica el IGIC)', reason: 'Canarias is outside the VAT territory; IGIC applies (igic_quarter).' },
    { generator: 'ops347', kind: 'excluded', short_en: 'How IGIC enters the amount could not be verified in the official text', short_es: 'No se pudo verificar en el texto oficial cómo entra el IGIC en el importe', reason: 'Canarias: how IGIC enters the 347 amount was not confirmed from an official source (the AEAT «Importe de las operaciones» page, read 2026-12-12, does not mention IGIC).' },
    { generator: 'ops349', kind: 'na', short_en: 'No intra-EU VAT operations in Canarias', short_es: 'En Canarias no hay operaciones intracomunitarias de IVA', reason: 'Canarias is outside the EU VAT territory: no intra-EU operations in the VAT sense.' },
  ],
};

export const RULE_PACKS: Record<SimTerritory, RulePack> = { 'ES-COMUN': COMUN, 'ES-VI': VI, 'ES-BI': BI, 'ES-SS': SS, 'ES-NA': NA, 'ES-CN': CN };

export function rulePack(t: SimTerritory): RulePack {
  return RULE_PACKS[t];
}
