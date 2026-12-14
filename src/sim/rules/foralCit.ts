/**
 * Corporate income tax of the three Territorios Históricos (2026-12-13): Norma Foral 37/2013 (Álava), Norma Foral
 * 11/2013 (Bizkaia) and Norma Foral 2/2014 (Gipuzkoa), read in the consolidated texts of each Diputación Foral.
 * The three norms share their article numbering for the rules used here; each quote below was read in the text of
 * its own territory.
 */
import { VERIFIED_ON_FORAL, r } from './common';
import type { Rule } from './types';

const R = (s: Parameters<typeof r>[0]): Rule => r({ ...s, verified_on: VERIFIED_ON_FORAL });

export interface BasqueCitText {
  /** Short name used in citations, e.g. «Norma Foral 37/2013, del Impuesto sobre Sociedades de Álava». */
  law: string;
  url: string;
  /** What was read (consolidation, date). */
  read: string;
  /** Verbatim art. 56.1 a) and b). */
  rateGeneral: string;
  rateSmall: string;
  /** Where the surcharge on extraordinary profits sits and its exclusion of medium companies. */
  surcharge: string;
}

export const VI_CIT: BasqueCitText = {
  law: 'Norma Foral 37/2013, del Impuesto sobre Sociedades de Álava',
  url: 'https://web.araba.eus/documents/d/araba/norma-foral-del-impuesto-sobre-sociedades_cas-3-pdf',
  read: 'Diputación Foral de Álava consolidated text of Norma Foral 37/2013 (last amending norm listed: (32) Decreto Normativo de Urgencia Fiscal 3/2026, BOTHA nº 49 de 29-04-26), linked from «Normativa tributaria actual» on web.araba.eus, read on 2026-12-13.',
  rateGeneral: 'a) Con carácter general el 24 por ciento.',
  rateSmall: 'b) Para las microempresas y pequeñas empresas definidas en el artículo 13 de esta norma foral será el 20 por ciento.',
  surcharge: 'Art. 56.7 (periods starting from 1 January 2026 to 31 December 2030) raises the quota of taxpayers at the rates of «las letras a) y c) del apartado 1 y en el apartado 6 del artículo 56 de esta Norma Foral, distintos de las medianas empresas definidas en el artículo 13»',
};

export const BI_CIT: BasqueCitText = {
  law: 'Norma Foral 11/2013, del Impuesto sobre Sociedades de Bizkaia',
  url: 'https://www.bizkaia.eus/documents/880307/15187815/ca_11_2013.pdf/5a463c1d-a59b-7e48-6429-80fd22f30bc6',
  read: 'Diputación Foral de Bizkaia consolidated text of Norma Foral 11/2013 («Actualizado a fecha de: 01/01/2026»), listed under «Normativa vigente – Sociedades» on bizkaia.eus, read on 2026-12-13.',
  rateGeneral: 'a) Con carácter general el 24 por 100.',
  rateSmall: 'b) Para las microempresas y pequeñas empresas definidas en el artículo 13 de esta Norma Foral será el 20 por 100.',
  surcharge: 'Art. 57 bis («Tributación adicional sobre beneficios extraordinarios») raises the quota of taxpayers at the rates of «la letra a) del apartado 1 y en los apartados 6 y 7 del artículo 56 de esta Norma Foral, distintos de las medianas empresas definidas en el artículo 13»',
};

export const SS_CIT: BasqueCitText = {
  law: 'Norma Foral 2/2014, del Impuesto sobre Sociedades de Gipuzkoa',
  url: 'https://www.gipuzkoa.eus/documents/2456431/8.0761374E7/NF%202-2014%20(2026).pdf/f1231a01-1f83-ee15-e569-7b9b84d44d54',
  read: 'Diputación Foral de Gipuzkoa «Texto vigente» of Norma Foral 2/2014 (file «NF 2-2014 (2026)», last amending norm listed: Decreto Foral-Norma 1/2025, BOG 30/12/2025; Decreto Foral-Norma 2/2026, BOG 20/04/2026, was also read and does not amend the articles used), read on 2026-12-13.',
  rateGeneral: 'a) Con carácter general, el 24 por 100.',
  rateSmall: 'b) Para las microempresas y pequeñas empresas definidas en el artículo 13 de esta norma foral, el 20 por 100.',
  surcharge: 'Art. 56.7 raises the quota of taxpayers at the rates of «las letras a) y c) del apartado 1 y en el apartado 6 de este artículo, distintos de las medianas empresas definidas en el artículo 13 de esta norma foral»',
};

/** Micro, small and medium company of art. 13 (identical wording in the three norms). */
const ART13 = 'Art. 13.1 b) and 13.2 b): «Que su activo o su volumen de operaciones, tal y como se define en el Concierto Económico con la Comunidad Autónoma del País Vasco», not above 2 and «no supere los 10 millones de euros»; c) «Que el promedio de su plantilla no alcance las 10 personas empleadas» / «no alcance las 50 personas empleadas»; d) not held «en un 25» per cent or more by companies that do not meet them. Art. 13.3: medium, «que su activo no exceda de 43 millones de euros, o bien, que su volumen de operaciones, tal y como se define en el Concierto Económico con la Comunidad Autónoma del País Vasco, no supere los 50 millones de euros» and «Que el promedio de su plantilla no alcance las 250 personas empleadas». Art. 13.5: the requirements «deberán cumplirse en el período impositivo inmediato anterior al del devengo del impuesto».';

export function basqueCitRates(t: BasqueCitText): Rule {
  return R({
    id: 'cit.foral.rates',
    statement: 'Basque corporate tax rate 2026: 20 % for micro and small companies (economic activity; assets or volume of operations not above 2 M € / 10 M €; average headcount below 10 / 50; not held 25 % or more by companies that are not), measured in the previous period; 24 % otherwise. The surcharge on extraordinary profits never reaches small or medium companies.',
    value: 2400,
    citations: [{ source: `${t.law}, arts. 13 and 56.1`, url: t.url }],
    verified: `Art. 56.1: «${t.rateGeneral}» «${t.rateSmall}» ${ART13} ${t.surcharge}. ${t.read}`,
    basis: 'official_text',
    reasoning: 'Art. 56.1 b) taxes the micro and small companies of art. 13 at 20 % and a) everyone else at 24 %; the generator only draws small and medium companies, so the surcharge (which excludes medium companies and applies only at the 24 % general rate) never applies.',
    note: 'Companies are drawn with assets and volume of operations on the same side of each threshold, so «activo o volumen de operaciones» needs no reading; medium companies have 60–240 employees, assets of 12–40 M € and volume of 10.5–45 M €.',
  });
}

/** Art. 130 bis (pago fraccionado) and art. 126.1 (return deadline); wording read in each territory's text. */
export function basqueCitInstalment(t: BasqueCitText, deadlineWord: 'declaración' | 'autoliquidación'): Rule {
  return R({
    id: 'cit.foral.instalment',
    statement: 'Basque pago fraccionado: once a year, in the first 25 days of October, 5 % of the taxable base of the last tax period whose filing deadline had expired on 1 October, minus the withholdings and payments on account of that period. Micro and small companies (art. 13) do not pay it. The annual return is due within the 25 days after the six months following the period end, so on 1 October 2026 the base period is 2025.',
    value: 500,
    citations: [{ source: `${t.law}, arts. 13, 126.1 and 130 bis`, url: t.url }],
    verified: `Art. 130 bis.1: «En los primeros 25 días naturales del mes de octubre» the taxpayers pay an instalment on account of the period «que esté en curso el día 1 del citado mes de octubre»; «No deberán efectuar el referido pago fraccionado las entidades que», under art. 13, «tengan la consideración de microempresa o pequeña empresa». 130 bis.2: «la base imponible del último período impositivo cuyo plazo de ${deadlineWord} estuviese vencido a 1 de octubre». 130 bis.3: the percentage of 5 («el porcentaje del cinco por ciento» in Álava, «del 5 por» in Bizkaia and Gipuzkoa), and «De la cuota resultante» the withholdings and payments on account «practicados sobre los ingresos del contribuyente» in that period are deducted. Art. 126.1: «La declaración se presentará en el plazo de los 25 días naturales siguientes a los seis meses posteriores a la conclusión del período impositivo». ${t.read}`,
    basis: 'official_text',
    reasoning: 'Art. 130 bis sets one October instalment of 5 % of the base of the last period with an expired deadline (2025 on 1 October 2026), less that period\'s withholdings, and exempts micro and small companies.',
    note: 'The generator keeps the withholdings below 5 % of the base, so the payment is never negative; all periods last twelve months.',
  });
}

const NAV_LFIS = 'https://www.navarra.es/es/web/normativa-hacienda/-/ley-foral-26/2016-de-28-de-diciembre-del-impuesto-sobre-sociedades';
const NAV_S91 = 'https://www.navarra.es/es/web/normativa-hacienda/-/s91.-declaraci%C3%B3n-liquidaci%C3%B3n-de-pagos-fraccionados-del-is-y-del-irnr';
const NAV_READ = 'Hacienda Foral de Navarra consolidated texts («Fecha de actualización: 11 de diciembre de 2026») read on 2026-12-13.';

export const NA_CIT_INSTALMENT: Rule = R({
  id: 'cit.na.instalment',
  statement: 'Navarra pago fraccionado: once a year, in the first 20 days of October, 30 % of the cuota efectiva of the last closed period whose filing deadline had expired on the first of those days, that cuota reduced by the withholdings and payments on account of that period (first modality, automatic unless the company opts for the second). No instalment is due when that amount is below 100 €. The return is due from the first day of the fifth month to the 25th of the seventh month after the period end, so on 1 October 2026 the base period is 2025.',
  value: 3000,
  citations: [
    { source: 'Ley Foral 26/2016, del Impuesto sobre Sociedades de Navarra, arts. 52.3, 68.1 and 75.1', url: NAV_LFIS },
    { source: 'Orden Foral 153/2009 de Navarra (modelo S-91), arts. 2 and 3', url: NAV_S91 },
  ],
  verified: `LF 26/2016 art. 68.1: «Durante los veinte primeros días naturales del mes de octubre de cada año»; «Primera. La que resulte de aplicar el 30 por 100 sobre la cuota efectiva correspondiente al último periodo impositivo cerrado cuyo plazo de presentación de la declaración del Impuesto estuviese vencido el primer día de los veinte a que se refiere el párrafo anterior, minorada esta cuota efectiva en las retenciones e ingresos a cuenta practicados al contribuyente y correspondientes a dicho periodo»; «La aplicación de la primera de las modalidades tendrá carácter automático, salvo que los contribuyentes opten por la segunda». Art. 52.3: «Se entenderá por cuota efectiva la cantidad resultante de minorar la cuota líquida en el importe de las deducciones». Art. 75.1: the period «comenzará el día 1 del quinto mes siguiente a la conclusión del periodo impositivo y finalizará el día 25 del séptimo mes». OF 153/2009 art. 2 (wording of OF 116/2018): «no estarán obligados a presentar la autoliquidación del modelo S-91 los sujetos pasivos cuyo pago fraccionado resultante de la aplicación de la primera de las dos modalidades … sea inferior a 100 euros»; art. 3.1: «en el plazo de los veinte primeros días naturales del mes de octubre». ${NAV_READ}`,
  basis: 'official_text',
  reasoning: 'Art. 68.1 sets 30 % of the last expired-deadline cuota efectiva net of that period\'s withholdings (2025 on 1 October 2026); OF 153/2009 art. 2 removes the obligation below 100 €, so the amount to pay is then 0.',
  note: 'The company has not opted for the second modality; all periods last twelve months; a negative net cuota gives 0.',
});

/** Navarra has no capitalisation reserve: read to build the «not applicable» cell. */
export const NA_NO_CAPITALISATION_READ = `LF 26/2016 (${NAV_READ.replace(' read on 2026-12-13.', '')}): the word «capitalización» appears in no article on a reduction of the base for an increase in own funds; its reductions of the base for reserves are the «reserva especial para inversiones» (arts. 44–46).`;

/** Art. 51 (compensación para fomentar la capitalización empresarial) with art. 47.2 (patrimonio neto a efectos fiscales). */
export function basqueCapitalisation(t: BasqueCitText, excludesContributions: string | undefined): Rule[] {
  const contributions = excludesContributions === undefined
    ? 'Art. 51.2 leaves out only «el importe de los instrumentos financieros compuestos ni las cantidades que hayan sido objeto de dotación a las reservas especiales» and, in letter g), contributions of partners that applied the article themselves: other partner contributions stay in the patrimonio neto.'
    : `Art. 51.2 a): «${excludesContributions}» are not part of the patrimonio neto.`;
  const out: Rule[] = [
    R({
      id: 'cit.foral.capitalisation.art51',
      statement: 'Basque capitalisation offset: the taxable base is reduced by 15 % (20 % for micro and small companies) of the increase of the patrimonio neto a efectos fiscales (own funds at year end, the year\'s result included) over the previous year\'s, with an unavailable reserve equal to the increase kept five years; the reduction cannot make the base negative or larger (excess carried forward). Increases from compulsory reserves do not count.',
      value: 1500,
      citations: [{ source: `${t.law}, arts. 13, 47.2 and 51`, url: t.url }],
      verified: `Art. 51.1: the taxpayers may deduct from the base «una cantidad equivalente al 15 por» cent «del importe del incremento de su patrimonio neto a efectos fiscales respecto al del ejercicio anterior», with «una reserva indisponible por un plazo mínimo de cinco años»; «No dará derecho a aplicar lo dispuesto en este artículo el incremento del patrimonio neto a efectos fiscales derivado de la dotación a reservas que tenga carácter obligatorio». Art. 51.2: the concept of art. 47.2 «sin excluir del mismo el resultado del ejercicio». Art. 47.2: «se entenderá por patrimonio neto a efectos fiscales el importe del patrimonio neto resultante del balance correspondiente al último día del período impositivo que se corresponda con los fondos propios del contribuyente». ${contributions} Art. 51.4: it «no podrá dar lugar a una base imponible negativa ni al incremento de la misma». Art. 51.5: micro and small companies of art. 13 may raise by five «puntos porcentuales el porcentaje establecido en el apartado 1». ${t.read}`,
      basis: 'official_text',
      reasoning: 'Art. 51 reduces the base by 15 % (20 % for micro and small companies) of the year-on-year increase of the own funds including each year\'s result, never below zero base.',
      note: 'The generator states no compulsory reserve is endowed in the year, no holdings, participative loans, foreign establishments or non-business assets exist (second paragraph of art. 51.2), no amounts are pending from earlier years and the company did not use art. 32.4.',
    }),
  ];
  if (excludesContributions !== undefined) {
    out.push(R({
      id: 'cit.foral.capitalisation.partner_contributions',
      statement: 'Partner contributions are left out of the patrimonio neto a efectos fiscales for the capitalisation offset.',
      citations: [{ source: `${t.law}, art. 51.2 a)`, url: t.url }],
      verified: `Art. 51.2 a): «${excludesContributions}». ${t.read}`,
      basis: 'official_text',
      reasoning: 'A cash contribution of the partners in the year does not raise the patrimonio neto that art. 51 compares.',
    }));
  }
  return out;
}

/** Art. 33: elimination of double taxation of dividends. */
export function basqueParticipation(t: BasqueCitText): Rule {
  return R({
    id: 'cit.foral.participation.art33',
    statement: 'Basque dividend relief: dividends are not integrated in the base (100 %) when the holding is at least 5 % (3 % if listed) held for a year before the dividend is payable or kept afterwards to complete it, the subsidiary is subject to an analogous tax (a treaty with exchange of information suffices; never a nominal rate below 10 %) and at least 85 % of its income comes from business activities. When those requirements are not met, dividends of Spanish-resident subsidiaries are integrated at 50 % (half is relieved); foreign ones are fully taxed.',
    value: 10_000,
    citations: [{ source: `${t.law}, art. 33.1, 33.2 and 33.3 a)`, url: t.url }],
    verified: `Art. 33.1: «No se integrarán en la base imponible del contribuyente los dividendos o participaciones en beneficios, siempre que se cumplan los siguientes requisitos»: a) the holding «sea, al menos, del 5 por» cent and «se hubiese poseído de manera ininterrumpida durante el año anterior al día en que sea exigible el beneficio que se distribuya o, en su defecto, se deberá mantener posteriormente durante el tiempo necesario para completar dicho plazo»; b) a non-resident subsidiary is taken as subject to an analogous tax «cuando sea residente en un país con el que el Reino de España tenga suscrito un convenio para evitar la doble imposición internacional»; c) at least «el 85 por» cent of its income from business activities. Art. 33.2: when the requirements are not met and the dividends come from entities resident in Spain, they «se integrarán en la base imponible del contribuyente al 50 por» cent of their amount. Art. 33.3 a): no relief for entities taxed «a un tipo de gravamen nominal inferior al» ten per cent. No reduction for management expenses appears in the article. ${t.read}`,
    basis: 'official_text',
    reasoning: 'Art. 33.1 relieves qualifying dividends in full (no 5 % management reduction, unlike LIS art. 21.10) and art. 33.2 relieves half of non-qualifying Spanish dividends.',
    note: 'The generator states that no subsidiary is listed, patrimonial or below the 85 % business-income test, that foreign subsidiaries are resident in treaty countries with nominal rates of 12.5 % or more, and that the company is not a sociedad patrimonial; dividend amounts are drawn in whole even cents so half is exact.',
  });
}

/** Arts. 42.1, 42.3 a) and 45.2 a): related-party operations at market value. */
export function basqueRelatedParty(t: BasqueCitText, partners: string, pct: string): Rule {
  return R({
    id: 'cit.foral.related_party.art42',
    statement: 'Operations between an entity and a partner holding at least 25 % are valued at normal market value; when the entity sells to the partner below that value, its taxable base is increased by the difference and the part matching the partner\'s percentage is a return on own funds for the entity (participation in profits for the partner).',
    citations: [{ source: `${t.law}, arts. 42.1, 42.3 a) and 45.2 a)`, url: t.url }],
    verified: `Art. 42.1: «Las operaciones efectuadas entre personas o entidades vinculadas se valorarán por su valor normal de mercado.» Art. 42.3 a): «${partners}»; «la participación deberá ser igual o superior al 25 por ${pct}». Art. 45.2 a): «Cuando la diferencia fuese a favor del socio o partícipe, la parte de la diferencia que se corresponda con el porcentaje de participación en la entidad se considerará como retribución de fondos propios para la entidad, y como participación en beneficios de entidades para el socio». ${t.read}`,
    basis: 'official_text',
    reasoning: 'Arts. 42 and 45.2 a) of the Norma Foral mirror LIS 18.1, 18.2 a) and 18.11 a): the entity\'s income is corrected to market value and the partner\'s percentage of the difference is a distribution of profits.',
    note: 'The partner is not a director and has no other relation listed in art. 42.3; only sales to the partner below market value are generated (purchases above it, which would correct the asset\'s value and its later amortisation, are not); restitution is not generated.',
  });
}

const BOE_LSC = 'https://www.boe.es/buscar/act.php?id=BOE-A-2010-10544';
const LSC_READ = 'BOE consolidated text of Real Decreto Legislativo 1/2010 (PDF, «Última modificación: 03 de enero de 2025») read on 2026-12-13.';

export interface BasqueAdjText {
  /** Verbatim art. 31.1 b). */
  taxExpense: string;
  /** Verbatim opening of art. 22.1 (reference date of the circumstances). */
  impairmentWhen: string;
  /** Verbatim art. 22.1 b). */
  concurso: string;
  /** True when the reference date is the deadline to draw up the annual accounts (Álava, Bizkaia). */
  formulationDate: boolean;
}

/** Arts. 21.1 a), 22 and 31 used by the corporate tax adjustments. */
export function basqueAdjustments(t: BasqueCitText, a: BasqueAdjText): Rule[] {
  const rules: Rule[] = [
    R({
      id: 'cit.foral.nondeductible.art31',
      statement: 'Not deductible: the corporate tax expense itself, fines, enforcement and late-filing surcharges, donations and liberalities. Public-relations expenses are deductible: 50 % of restaurant, hotel and travel expenses (cap 5 % of the volume of operations) and gifts up to 300 € per recipient and period when the recipient is documented (above 300 €, up to that amount).',
      citations: [{ source: `${t.law}, art. 31.1 b), c), e) and 31.2`, url: t.url }],
      verified: `Art. 31.1: not deductible b) «${a.taxExpense}»; c) «Las multas y sanciones penales y administrativas, los recargos del período ejecutivo y el recargo por declaración extemporánea sin requerimiento previo»; e) «Los donativos y liberalidades». Art. 31.2: deductible a) «El 50 por» cent «de los gastos por relaciones públicas relativos a servicios de restauración, hostelería, viajes y desplazamientos», with a joint cap of 5 per cent of the volume of operations; b) «Los regalos y demás obsequios siempre que el importe» per recipient and period «no exceda de 300 euros y quede constancia documental de la identidad» of the recipient; above it, «serán deducibles hasta esa cuantía». ${t.read}`,
      basis: 'official_text',
      reasoning: 'Art. 31 adds back the tax expense, fines, surcharges and donations; gifts are deductible up to 300 € per documented recipient and half of hospitality, as in Navarra.',
      note: 'Hospitality is drawn below 2 % of turnover, so the 5 % cap never binds.',
    }),
    R({
      id: 'cit.foral.impairment.art22',
      statement: a.formulationDate
        ? 'Receivable impairments are deductible when, on the last day to draw up the annual accounts (three months after year end: 31 March for a calendar year), six months have passed since the due date, the debtor is in concurso or the debt is claimed in court. Not deductible: debts of public-law entities (unless in court), debts of related parties (unless their insolvency is judicially declared) and global estimates (the 1 % allowance of art. 22.3 is not used).'
        : 'Receivable impairments are deductible when, at the accrual of the tax (year end), six months have passed since the due date, the debtor is in concurso or the debt is claimed in court. Not deductible: debts of public-law entities (unless in court), debts of related parties (unless their insolvency is judicially declared) and global estimates (the 1 % allowance of art. 22.3 is not used).',
      value: 6,
      citations: [
        { source: `${t.law}, art. 22.1 and 22.2`, url: t.url },
        ...(a.formulationDate ? [{ source: 'Real Decreto Legislativo 1/2010, Ley de Sociedades de Capital, art. 253.1', url: BOE_LSC }] : []),
      ],
      verified: `Art. 22.1: deductible «${a.impairmentWhen}»: a) «Que haya transcurrido el plazo de seis meses desde el vencimiento de la obligación»; b) «${a.concurso}»; d) claims in court. Art. 22.2: not deductible a) «Los adeudados o afianzados por entidades de Derecho público» unless in an arbitral or judicial procedure; b) related persons or entities, «salvo en el caso de insolvencia judicialmente declarada»; c) «Las pérdidas basadas en estimaciones globales del riesgo de insolvencias de clientes y deudores», except the allowance of 22.3. ${t.read}${a.formulationDate ? ` LSC art. 253.1: the directors draw up the annual accounts «en el plazo máximo de tres meses contados a partir del cierre del ejercicio social». ${LSC_READ}` : ''}`,
      basis: 'official_text',
      reasoning: a.formulationDate
        ? 'Art. 22.1 tests the circumstances on the last day to draw up the accounts, 31 March of the next year (LSC 253.1), not at year end; a related debtor in concurso has a judicially declared insolvency, so its impairment is deductible.'
        : 'Art. 22.1 tests the circumstances at the accrual of the tax (year end); a related debtor in concurso has a judicially declared insolvency, so its impairment is deductible.',
      note: 'No global estimate is generated in these territories (the micro and SME allowance of art. 22.3 would need the debtors\' balance).',
    }),
    R({
      id: 'cit.foral.free_depreciation.art21',
      statement: 'Optional free depreciation of tangible and intangible assets whose unit value does not exceed 1,500 €, whatever their acquisition date, with no yearly limit.',
      value: 150_000,
      citations: [{ source: `${t.law}, art. 21.1 a)`, url: t.url }],
      verified: `Art. 21.1: «Podrán amortizarse libremente: a) Los elementos del inmovilizado material e intangible cuyo valor unitario no exceda de 1.500 euros, cualquiera que sea la fecha de adquisición de los mismos.» ${t.read}`,
      basis: 'official_text',
      reasoning: 'Art. 21.1 a) lets the company deduct the cost of assets up to 1,500 € each with no yearly limit; it is an option, so an unstated choice supports both readings.',
    }),
  ];
  return rules;
}
