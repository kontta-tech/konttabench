import type { Rule } from './types';

const BOE_LIVA = 'https://www.boe.es/buscar/act.php?id=BOE-A-1992-28740';
const BOE_RIVA = 'https://www.boe.es/buscar/act.php?id=BOE-A-1992-28925';
const BOE_PGC = 'https://www.boe.es/buscar/act.php?id=BOE-A-2007-19884';
const BOE_LIRPF = 'https://www.boe.es/buscar/act.php?id=BOE-A-2006-20764';
const BOE_RIRPF = 'https://www.boe.es/buscar/act.php?id=BOE-A-2007-6820';
const BOE_LIS = 'https://www.boe.es/buscar/act.php?id=BOE-A-2014-12328';
const BOE_RGAT = 'https://www.boe.es/buscar/act.php?id=BOE-A-2007-15984';
const BOE_O349 = 'https://www.boe.es/buscar/act.php?id=BOE-A-2010-5098';
const BOE_RDL_29_2026 = 'https://www.boe.es/buscar/act.php?id=BOE-A-2026-20823';
const AEAT_347_IMPORTE = 'https://sede.agenciatributaria.gob.es/Sede/todas-gestiones/impuestos-tasas/declaraciones-informativas/modelo-347-decla_____racion-anual-operaciones-personas_/importe-operaciones.html';

const FY_FROM = '2026-01-01';
const FY_TO = '2026-12-31';

/** Date on which every rule below was checked against the official text. */
export const VERIFIED_ON = '2026-12-12';
/** Date of the foral and Canarias wave: rules read on that day carry it as their `verified_on`. */
export const VERIFIED_ON_FORAL = '2026-12-13';

/** What was read for the State VAT rules (one consolidated version, plus its 2025–2026 modification list). */
const LIVA_READ =
  'BOE consolidated text of Ley 37/1992 (PDF, «Última modificación: 25 de noviembre de 2026») read on 2026-12-12. Its «Referencias posteriores» list shows no 2025–2026 change to arts. 13, 15, 20.Uno.16º, 21, 25, 69, 75, 78, 84, 85, 90, 97 or 99; arts. 20 and 91 are amended only by RDL 29/2026 with effect from 2026-12-01 (art. 20.Uno.23º e\', art. 91.Uno.2.2º second paragraph, 91.Uno.2.10º and 91.Dos.1.6º: furnished rentals, renovation works and protected housing, none simulated) and by RDL 26/2026, which Resolución de 2 de octubre de 2026 (BOE-A-2026-20526) left without effect.';

interface RuleSpec {
  id: string;
  statement: string;
  citations: Rule['citations'];
  verified: string;
  basis: Rule['basis'];
  reasoning: string;
  value?: number;
  effective_from?: string;
  effective_to?: string;
  note?: string;
  verified_on?: string;
}

export function r(s: RuleSpec): Rule {
  const { value, note, ...rest } = s;
  return {
    effective_from: FY_FROM,
    effective_to: FY_TO,
    verified_on: VERIFIED_ON,
    ...rest,
    ...(value !== undefined ? { value } : {}),
    ...(note !== undefined ? { note } : {}),
  };
}

/**
 * State VAT (Ley 37/1992). Applies in territorio común and, through the Concierto/Convenio, in the foral territories.
 * The rules are valid for the whole of 2026: RDL 29/2026 (in force for VAT from 2026-12-01) touches none of the
 * operations the simulator generates. The vat_quarter generator still draws Q1–Q3 only (a generator scope
 * choice, see the paper); Q4 can be added in a later generator version without changing these rules.
 */
export const STATE_VAT: Rule[] = [
  r({
    id: 'vat.rate.general',
    statement: 'General VAT rate 21 %, at the rate in force at accrual.',
    value: 2100,
    citations: [{ source: 'Ley 37/1992, del IVA, art. 90.Uno and 90.Dos', url: BOE_LIVA }],
    verified: `Art. 90.Uno: «El impuesto se exigirá al tipo del 21 por ciento, salvo lo dispuesto en el artículo siguiente»; 90.Dos: rate in force at accrual. ${LIVA_READ}`,
    basis: 'official_text',
    reasoning: 'Art. 90.Uno sets 21 % and the rate in force at accrual. Every simulated operation not listed in art. 91 is taxed at the art. 90.Uno rate; no change to art. 90 in 2025–2026.',
  }),
  r({
    id: 'vat.rate.reduced',
    statement: 'Reduced VAT rate 10 % (used only for restaurant services, art. 91.Uno.2.2º).',
    value: 1000,
    citations: [
      { source: 'Ley 37/1992, del IVA, art. 91.Uno.2.2º', url: BOE_LIVA },
      { source: 'Real Decreto-ley 29/2026, art. 7 (amends art. 91 from 2026-12-01)', url: BOE_RDL_29_2026 },
    ],
    verified: `Art. 91.Uno: «Se aplicará el tipo del 10 por ciento a las operaciones siguientes»; 91.Uno.2.2º: «Los servicios de hostelería, acampamento y balneario, los de restaurantes y, en general, el suministro de comidas y bebidas para consumir en el acto». RDL 29/2026 keeps that sentence and only adds furnished rentals. ${LIVA_READ}`,
    basis: 'official_text',
    reasoning: 'Art. 91.Uno.2.2º places hospitality and restaurant services at 10 %. Restaurant services are named in art. 91.Uno.2.2º throughout 2026.',
  }),
  r({
    id: 'vat.rate.super_reduced',
    statement: 'Super-reduced VAT rate 4 % (used only for books, art. 91.Dos.1.2º).',
    value: 400,
    citations: [{ source: 'Ley 37/1992, del IVA, art. 91.Dos.1.2º', url: BOE_LIVA }],
    verified: `Art. 91.Dos: «Se aplicará el tipo del 4 por ciento a las operaciones siguientes»; 91.Dos.1.2º: «Los libros, periódicos y revistas … que no contengan única o fundamentalmente publicidad». ${LIVA_READ}`,
    basis: 'official_text',
    reasoning: 'Art. 91.Dos.1.2º places books at 4 %. The simulated books are ordinary books (no advertising, no video/music content), so art. 91.Dos.1.2º applies.',
  }),
  r({
    id: 'vat.exempt.insurance',
    statement: 'Insurance operations are exempt: an insurance premium carries no VAT and gives no input VAT.',
    citations: [{ source: 'Ley 37/1992, del IVA, art. 20.Uno.16º', url: BOE_LIVA }],
    verified: `Art. 20.Uno.16º: «Las operaciones de seguro, reaseguro y capitalización». ${LIVA_READ}`,
    basis: 'official_text',
    reasoning: 'Art. 20.Uno.16º exempts insurance, reinsurance and capitalisation; an exempt operation carries no tax to deduct. An exempt premium has no output VAT, so the insured company has no input VAT to deduct.',
  }),
  r({
    id: 'vat.exempt.intra_eu_delivery',
    statement: 'Intra-EU deliveries of goods to a business identified for VAT in another Member State are exempt (no output VAT).',
    citations: [{ source: 'Ley 37/1992, del IVA, art. 25.Uno', url: BOE_LIVA }],
    verified: `Art. 25.Uno: deliveries of goods «expedidos o transportados, por el vendedor, … al territorio de otro Estado miembro» to a business identified for VAT there are exempt (version in force since 2020-03-01). ${LIVA_READ}`,
    basis: 'official_text',
    reasoning: 'Art. 25 exempts them. Simulated EU customers are businesses with a VAT number of another Member State and the goods are shipped there.',
  }),
  r({
    id: 'vat.exempt.export',
    statement: 'Exports of goods dispatched outside the EU are exempt (no output VAT).',
    citations: [{ source: 'Ley 37/1992, del IVA, art. 21.1º', url: BOE_LIVA }],
    verified: `Art. 21.1º: «Las entregas de bienes expedidos o transportados fuera de la Comunidad por el transmitente» (version in force since 2023-01-01). ${LIVA_READ}`,
    basis: 'official_text',
    reasoning: 'Art. 21 exempts exports. Simulated exports are shipped by the seller to a non-EU customer.',
  }),
  r({
    id: 'vat.not_subject.b2b_service_eu',
    statement: 'A B2B service rendered to a business established in another Member State is located there (general rule): no Spanish output VAT.',
    citations: [{ source: 'Ley 37/1992, del IVA, art. 69.Uno.1º', url: BOE_LIVA }],
    verified: `Art. 69.Uno.1º locates services in Spain «Cuando el destinatario sea un empresario o profesional que actúe como tal y radique en el citado territorio la sede»; a business recipient established elsewhere places the service outside Spain (version in force since 2015-01-01). ${LIVA_READ}`,
    basis: 'official_text',
    reasoning: 'Art. 69.Uno.1º locates B2B services where the recipient business is established, so a recipient in another Member State takes them outside Spanish VAT. The simulated services are general B2B services (no art. 70 special rule) to an EU business.',
  }),
  r({
    id: 'vat.reverse_charge.eu_service',
    statement: 'For a B2B service supplied by a business not established in Spain, the Spanish recipient is the taxable person (reverse charge): it self-assesses output VAT at the general rate and, with full deduction right, deducts the same amount.',
    citations: [{ source: 'Ley 37/1992, del IVA, arts. 69.Uno.1º and 84.Uno.2º.a)', url: BOE_LIVA }],
    verified: `Art. 84.Uno.2º: the taxable person is the business recipient «a) Cuando las mismas se efectúen por personas o entidades no establecidas en el territorio de aplicación del Impuesto»; art. 69.Uno.1º places the service in Spain. ${LIVA_READ}`,
    basis: 'official_text',
    reasoning: 'Art. 84.Uno.2º.a makes the recipient business the taxable person for operations of non-established suppliers; the self-assessed tax is input tax deductible under the general rules. Service located in Spain (art. 69) and supplier not established (art. 84.Uno.2º.a): the recipient self-assesses and, deducting 100 %, deducts it.',
  }),
  r({
    id: 'vat.intra_eu_acquisition',
    statement: 'An intra-EU acquisition of goods is taxed in Spain: the acquirer self-assesses output VAT at the rate of the goods (general rate in the simulator) and deducts it with full deduction right.',
    citations: [{ source: 'Ley 37/1992, del IVA, arts. 13.1º, 15.Uno, 85 and 97.Uno.2º', url: BOE_LIVA }],
    verified: `Art. 13.1º taxes «Las adquisiciones intracomunitarias de bienes efectuadas a título oneroso por empresarios, profesionales»; art. 15.Uno defines them; art. 85: the taxable person is «quienes las realicen»; art. 97.Uno.2º: deduction with the supplier's invoice. ${LIVA_READ}`,
    basis: 'official_text',
    reasoning: 'Arts. 13 and 15 make the acquisition a taxable event in Spain and art. 85 makes the acquirer the taxable person; paper and office supplies are at the general rate. The acquirer is the taxable person (art. 85) and deducts the same quota with the supplier invoice (art. 97.Uno.2º).',
  }),
  r({
    id: 'vat.deduction.requires_invoice',
    statement: 'Input VAT can only be deducted by a taxpayer holding the invoice; a bank payment without an invoice gives no deduction.',
    citations: [{ source: 'Ley 37/1992, del IVA, art. 97.Uno.1º', url: BOE_LIVA }],
    verified: `Art. 97.Uno: «Sólo podrán ejercitar el derecho a la deducción los empresarios o profesionales que estén en posesión del documento justificativo de su derecho»; 1º: «La factura original expedida por quien realice la entrega o preste el servicio». ${LIVA_READ}`,
    basis: 'official_text',
    reasoning: 'Art. 97.Uno.1º requires possession of the invoice to exercise the right to deduct. A bank movement is not one of the documents listed in art. 97.Uno, so no deduction arises in the quarter.',
  }),
  r({
    id: 'vat.period.policy',
    statement: 'Benchmark convention stated in every prompt: output VAT is accrued on the invoice date; received invoices are deducted in the quarter of their invoice date (the company deducts 100 %).',
    citations: [{ source: 'Ley 37/1992, del IVA, arts. 75.Uno and 99.Tres', url: BOE_LIVA }],
    verified: `Art. 75.Uno.1º/2º: accrual on delivery / when the service is rendered; art. 99.Tres: the deduction «solo podrá ejercitarse en la declaración-liquidación relativa al periodo de liquidación en que su titular haya soportado las cuotas deducibles o en las de los sucesivos» within four years; art. 99.Cuatro: «Se entenderán soportadas las cuotas deducibles en el momento en que el empresario o profesional que las soportó reciba la correspondiente factura». ${LIVA_READ}`,
    basis: 'convention',
    reasoning: 'Art. 75 accrues deliveries and services when they are made (invoice date in the simulator); art. 99.Tres allows deduction in the period borne, which the prompt fixes as the invoice quarter. Invoices in these fixtures are received in their own quarter, which is then the earliest period art. 99.Tres/Cuatro allows; the prompt fixes that period so the answer is unique.',
  }),
  r({
    id: 'vat.deduction.period_option',
    statement: 'The right to deduct may be exercised in the return of the period in which the input tax was borne or in any later one within four years: a late-received invoice can be deducted now or later. When the prompt does not fix the convention, both readings are supported (ambiguity case).',
    citations: [{ source: 'Ley 37/1992, del IVA, art. 99.Tres and 99.Cuatro', url: BOE_LIVA }],
    verified: `Art. 99.Tres: deduction «en la declaración-liquidación relativa al periodo de liquidación en que su titular haya soportado las cuotas deducibles o en las de los sucesivos, siempre que no hubiera transcurrido el plazo de cuatro años»; art. 99.Cuatro: the quota is borne when the invoice is received. ${LIVA_READ}`,
    basis: 'official_text',
    reasoning: 'Art. 99.Tres gives the taxpayer the choice of period within four years, so the law does not single out one quarter. An invoice dated in the previous quarter but received in this one is borne in this quarter (99.Cuatro) and may be deducted now or in any later return (99.Tres): both answers are legal.',
  }),
];

/** Plan General de Contabilidad (RD 1514/2007): national commercial law, the same in every territory. */
const PGC_READ = 'BOE consolidated text of RD 1514/2007 (PDF, «Última modificación: 21 de diciembre de 2024») read on 2026-12-12.';
export const PGC: Rule[] = [
  r({
    id: 'pgc.accounts',
    statement: 'Account codes follow the PGC chart (part 4): 281, 400/410, 430, 465, 472, 473, 4751, 476, 477, 480, 520, 527, 170, 6xx expenses, 640, 642, 681, 70x. The chart is not binding (part 4 numbering is a convention), so claims name economic amounts by their PGC account.',
    citations: [{ source: 'Real Decreto 1514/2007, art. 2 (non-binding numbering) and PGC cuarta parte (cuadro de cuentas)', url: BOE_PGC }],
    verified: `RD 1514/2007 art. 2: «no tendrán carácter vinculante los movimientos contables incluidos en la quinta parte … y los aspectos relativos a numeración y denominación de cuentas incluidos en la cuarta parte». ${PGC_READ}`,
    basis: 'official_text',
    reasoning: 'Parts 4 and 5 of the PGC define these accounts and their debit/credit movements; accounting law is state law, applicable in every territory. Because numbering is not binding, the prompt names each account so the expected amounts do not depend on a chart choice.',
  }),
  r({
    id: 'pgc.accrual',
    statement: 'Income and expenses are recorded when they accrue, regardless of payment (principio de devengo).',
    citations: [{ source: 'PGC, primera parte, Marco conceptual, 3º Principios contables, 2. Devengo', url: BOE_PGC }],
    verified: `Marco conceptual 3º.2: «se registrarán cuando ocurran, imputándose al ejercicio … los gastos y los ingresos que afecten al mismo, con independencia de la fecha de su pago o de su cobro». ${PGC_READ}`,
    basis: 'official_text',
    reasoning: 'The Marco conceptual lists accrual among the mandatory accounting principles. Payroll, interest and prepaid expenses are imputed to the period they cover, not to the payment date.',
  }),
  r({
    id: 'pgc.depreciation',
    statement: 'Property, plant and equipment is depreciated systematically over its useful life from the date it is available for use; residual value is not depreciated; land is not depreciated.',
    citations: [{ source: 'PGC, segunda parte, NRV 2ª.2.1 (amortización) and NRV 3ª.a) (solares sin edificar)', url: BOE_PGC }],
    verified: `NRV 2ª.2.1: «Las amortizaciones habrán de establecerse de manera sistemática y racional en función de la vida útil de los bienes y de su valor residual»; NRV 3ª.a): «Normalmente los terrenos tienen una vida ilimitada y, por tanto, no se amortizan». ${PGC_READ}`,
    basis: 'official_text',
    reasoning: 'NRV 2ª.2 requires systematic depreciation over useful life net of residual value; NRV 3ª.a states land is not depreciated. The PGC fixes the principle; the method (straight-line, daily on a 365-day year, cent rounding per asset) is a convention stated in the fixture policy.',
    note: 'Simulator convention (stated in the fixture policy): straight-line, daily pro rata on a 365-day year, rounded to the cent per asset.',
  }),
  r({
    id: 'pgc.current_liabilities',
    statement: 'A liability due within twelve months of the balance-sheet date is current (short term); the rest is non-current.',
    citations: [{ source: 'PGC, tercera parte, normas de elaboración de las cuentas anuales, 6ª Balance, 1.b) (pasivo corriente)', url: BOE_PGC }],
    verified: `6ª.1.b): the current liabilities include «Las obligaciones cuyo vencimiento o extinción se espera que se produzca en el corto plazo, es decir, en el plazo máximo de un año, contado a partir de la fecha de cierre del ejercicio». ${PGC_READ} Citation corrected on 2026-12-12 from «6ª.3» to «6ª.1.b)».`,
    basis: 'official_text',
    reasoning: 'The rules for preparing the annual accounts classify as current the liabilities due within twelve months. Loan instalments due within a year of the closing date go to 520; the rest to 170.',
  }),
];

/** State personal income tax withholding (Ley 35/2006 and RD 439/2007). Used in territorio común and Canarias. */
const RIRPF_READ = 'BOE consolidated text of RD 439/2007 (PDF, «Última modificación: 25 de noviembre de 2026») read on 2026-12-12.';
const LIRPF_READ = 'BOE consolidated text of Ley 35/2006 (PDF, «Última modificación: 25 de noviembre de 2026») read on 2026-12-12.';
export const STATE_WITHHOLDING: Rule[] = [
  r({
    id: 'wht.timing.payment',
    statement: 'The obligation to withhold arises when the income is paid; the quarterly return declares withholdings on income paid in the calendar quarter, filed in the first 20 days of April, July, October and January.',
    citations: [
      { source: 'Real Decreto 439/2007, Reglamento del IRPF, arts. 78.1 and 108.1', url: BOE_RIRPF },
      { source: 'Ley 35/2006, del IRPF, art. 4 (applies in all Spanish territory, Canarias included)', url: BOE_LIRPF },
    ],
    verified: `RIRPF art. 78.1: «Con carácter general, la obligación de retener nacerá en el momento en que se satisfagan o abonen las rentas correspondientes»; art. 108.1: declaration «en los primeros veinte días naturales de los meses de abril, julio, octubre y enero … por el trimestre natural inmediato anterior». LIRPF art. 4.1: «se aplicará en todo el territorio español». ${RIRPF_READ}`,
    basis: 'official_text',
    reasoning: 'Art. 78.1 RIRPF ties the obligation to payment; art. 108.1 RIRPF makes the quarterly return cover the amounts withheld in the quarter. Income is declared in the quarter in which it is paid, whatever its invoice or accrual date.',
  }),
  r({
    id: 'wht.rate.professional',
    statement: 'Withholding on professional activity income of IRPF taxpayers (natural persons): 15 % (7 % for new professionals, not used). Services invoiced by companies carry no IRPF withholding.',
    value: 1500,
    citations: [
      { source: 'Ley 35/2006, del IRPF, art. 101.5.a)', url: BOE_LIRPF },
      { source: 'Real Decreto 439/2007, Reglamento del IRPF, art. 95.1', url: BOE_RIRPF },
    ],
    verified: `LIRPF art. 101.5.a): «El 15 por ciento, en el caso de los rendimientos de actividades profesionales»; RIRPF art. 95.1: «se aplicará el tipo de retención del 15 por ciento sobre los ingresos íntegros satisfechos». ${LIRPF_READ} ${RIRPF_READ}`,
    basis: 'official_text',
    reasoning: 'Art. 101.5.a LIRPF sets 15 % for professional activities of IRPF taxpayers (RIRPF art. 75.1.c). Simulated professionals are established natural persons (no start-of-activity communication), so the general 15 % applies; suppliers that are companies get none.',
    note: 'Added 2026-12-12 after the independent audit (D5): RIRPF art. 75.1 read in full in the BOE consolidated PDF («Última modificación: 25 de noviembre de 2026»): «Estarán sujetas a retención o ingreso a cuenta las siguientes rentas: … c) Los rendimientos de las siguientes actividades económicas: Los rendimientos de actividades profesionales». The generator only gives professional withholding to natural persons with a personal NIF.',
  }),
  r({
    id: 'wht.rate.rent',
    statement: 'Withholding on rent of urban property paid to a natural-person landlord: 19 % of the rent without VAT, unless an exception of RIRPF art. 75.3.g applies (none does in the simulation).',
    value: 1900,
    citations: [
      { source: 'Ley 35/2006, del IRPF, art. 101.8', url: BOE_LIRPF },
      { source: 'Real Decreto 439/2007, Reglamento del IRPF, art. 100', url: BOE_RIRPF },
    ],
    verified: `LIRPF art. 101.8: «arrendamiento o subarrendamiento de bienes inmuebles urbanos, cualquiera que sea su calificación, será del 19 por ciento»; RIRPF art. 100: 19 % «sobre todos los conceptos que se satisfagan al arrendador, excluido el Impuesto sobre el Valor Añadido». ${LIRPF_READ} ${RIRPF_READ}`,
    basis: 'official_text',
    reasoning: 'Art. 101.8 LIRPF sets 19 % on rent of urban property. Simulated business premises are urban and outside Ceuta/Melilla; the base is the rent without VAT.',
    note: 'Added 2026-12-12 after the independent audit (D5): RIRPF art. 75.2.a) and 75.3.g) read in full in the BOE consolidated PDF. Landlords are generated as natural persons (so the IRPF rule applies; the corporate-tax withholding rule for company landlords, RD 634/2015 art. 60, was not needed), rents exceed 900 € a year (75.3.g.2º) and each rent invoice states that the landlord does not prove an exemption (75.3.g.3º).',
  }),
];

/** State corporate income tax (Ley 27/2014). Used in territorio común and Canarias. */
const LIS_READ = 'BOE consolidated text of Ley 27/2014 (PDF, «Última modificación: 21 de noviembre de 2026») read on 2026-12-12.';
export const STATE_CIT: Rule[] = [
  r({
    id: 'cit.instalment.art40_2',
    statement: 'Instalment (art. 40.2 modality): 18 % of the cuota íntegra of the last tax period whose filing deadline had expired on the first day of the instalment window (1–20 April, October, December), minus that period\'s deductions, bonuses, withholdings and payments on account (ingresos a cuenta). Never negative. Prior-year instalments are not subtracted.',
    value: 1800,
    citations: [
      { source: 'Ley 27/2014, del IS, art. 40.1, 40.2 and 40.4', url: BOE_LIS },
      { source: 'Ley 27/2014, del IS, art. 2.1 (applies in all Spanish territory, Canarias included)', url: BOE_LIS },
    ],
    verified: `Art. 40.1: «En los primeros 20 días naturales de los meses de abril, octubre y diciembre»; 40.2: base «la cuota íntegra del último período impositivo cuyo plazo de declaración estuviese vencido el primer día de los 20 naturales …, minorado en las deducciones y bonificaciones … así como en las retenciones e ingresos a cuenta correspondientes a aquél» and «el porcentaje del 18 por ciento»; 40.4 lets the budget law change the percentage (the consolidated text carries 18 %). ${LIS_READ}`,
    basis: 'official_text',
    reasoning: 'Art. 40.2 defines the base by the last expired-deadline period and subtracts only deductions, bonuses, withholdings and ingresos a cuenta of that period, at 18 %. Unlike art. 40.3, art. 40.2 does not subtract the year\'s earlier instalments; a negative base gives 0.',
  }),
  r({
    id: 'cit.instalment.art40_3_threshold',
    statement: 'The art. 40.3 modality is mandatory when net turnover of the previous 12 months exceeded 6,000,000 €; the simulated companies stay below it and have not opted for 40.3.',
    value: 600_000_000,
    citations: [{ source: 'Ley 27/2014, del IS, art. 40.3', url: BOE_LIS }],
    verified: `Art. 40.3: obliged are taxpayers «cuyo importe neto de la cifra de negocios haya superado la cantidad de 6 millones de euros durante los 12 meses anteriores»; otherwise the option is exercised in the censal declaration. ${LIS_READ}`,
    basis: 'official_text',
    reasoning: 'Art. 40.3 makes the base modality compulsory above 6 M € turnover; below it, 40.2 applies unless the company opts for 40.3. Simulated turnover stays below 6 M € and the fixture states no 40.3 option, so art. 40.2 is the only modality.',
  }),
  r({
    id: 'cit.return.deadline',
    statement: 'The annual return is filed within the 25 calendar days following the six months after the end of the tax period: for a calendar year, in July of the following year (25 July, moved to the next working day when it falls on a Saturday or holiday; 27 July 2026 for 2025). For the instalment base only the month matters: the deadline has expired by 1 October and not by 1 April.',
    citations: [
      { source: 'Ley 27/2014, del IS, art. 124.1', url: BOE_LIS },
      { source: 'AEAT, Calendario del contribuyente 2026, «Hasta el 27 de julio» (page updated 11/12/2026)', url: 'https://sede.agenciatributaria.gob.es/Sede/ayuda/calendario-contribuyente/calendario-contribuyente-2026/calendario-anual/julio/hasta-27-julio.html' },
      { source: 'AEAT, Folleto actividades económicas, 4.9.1 Plazo de presentación (page updated 30/04/2026)', url: 'https://sede.agenciatributaria.gob.es/Sede/ayuda/manuales-videos-folletos/manuales-practicos/folleto-actividades-economicas/4-impuesto-sobre-sociedades/4_9-declaracion/4_9_1-plazo-presentacion.html' },
    ],
    verified: `Art. 124.1: «La declaración se presentará en el plazo de los 25 días naturales siguientes a los 6 meses posteriores a la conclusión del período impositivo». ${LIS_READ} AEAT calendar 2026, «Hasta el 27 de julio»: «Declaración anual 2025. Entidades cuyo período impositivo coincida con el año natural: 200, 206, 220»; AEAT folleto 4.9.1: «Hasta el 27 de julio de 2026 para el IS del año 2025», and when the last day «sea festivo o sábado» the period runs to «el primer día hábil siguiente».`,
    basis: 'official_text',
    reasoning: 'Art. 124.1 sets the 25-day period after six months; the AEAT states the 2025 return deadline ends on 27 July 2026. The 2025 return deadline (27 July 2026) has not expired on 1 April 2026 and has on 1 October and 1 December 2026, which decides the base year of each instalment.',
  }),
];

const RGAT_READ = 'BOE consolidated text of RD 1065/2007 (PDF, «Última modificación: 07 de octubre de 2026») read on 2026-12-12.';
const RIVA_READ = 'BOE consolidated text of RD 1624/1992 (PDF, «Última modificación: 25 de noviembre de 2026») read on 2026-12-12.';
export const STATE_INFORMATIVE: Rule[] = [
  r({
    id: 'ops347.threshold',
    statement: 'Annual return of operations with third parties: every counterparty with which total operations in the calendar year exceed 3,005.06 € is declared (sales and purchases separately). Exactly 3,005.06 € is not declared.',
    value: 300_506,
    citations: [{ source: 'Real Decreto 1065/2007, RGAT, art. 33.1 and 33.2', url: BOE_RGAT }],
    verified: `Art. 33.1: persons «con quienes hayan efectuado operaciones que en su conjunto … hayan superado la cifra de 3.005,06 euros durante el año natural» and «se computarán de forma separada las entregas y las adquisiciones»; art. 33.2 lists the excluded operations; letter i) excludes operations already reported in another periodic declaration (the fixture states the company is not in the SII), and the simulated operations (domestic, invoiced, in the course of business) fall in none of letters a)–h). ${RGAT_READ}`,
    basis: 'official_text',
    reasoning: 'Art. 33.1 RGAT requires declaring counterparties whose operations exceed («superado») 3,005.06 € in the calendar year. «Superado» is strict: exactly 3,005.06 € is not declared.',
  }),
  r({
    id: 'ops347.amount',
    statement: 'The amount is the total consideration including VAT, net of credit notes (devoluciones, descuentos, operaciones sin efecto) of the same year.',
    citations: [
      { source: 'AEAT, Modelo 347, Instrucciones – Importe de las operaciones (page updated 08/09/2026)', url: AEAT_347_IMPORTE },
      { source: 'Real Decreto 1065/2007, RGAT, art. 34.1.c)', url: BOE_RGAT },
    ],
    verified: 'AEAT instructions page read on 2026-12-12: the amount is «el importe total de la contraprestación que resulte de aplicar las normas de determinación de la base imponible» to which «se deben añadir las cuotas del Impuesto y recargos de equivalencia repercutidos o soportados», and «El importe total se declarará neto de las devoluciones o descuentos y bonificaciones concedidos y de las operaciones que queden sin efecto, habidas en el mismo año natural». RGAT art. 34.1.c): «El importe total … de las operaciones realizadas con cada persona o entidad durante el año natural».',
    basis: 'official_guidance',
    reasoning: 'The AEAT 347 instructions define the amount as total consideration plus VAT charged, declared net of returns and discounts. The simulated credit notes are issued in the same year as the invoice, so they are netted before the threshold test.',
  }),
  r({
    id: 'ops349.keys',
    statement: 'Recapitulative statement of intra-EU operations: key E (exempt intra-EU deliveries of goods), A (intra-EU acquisitions of goods), S (intra-EU services rendered), I (intra-EU services acquired); amounts are taxable bases without VAT, grouped by operator and period.',
    citations: [
      { source: 'Orden EHA/769/2010 (modelo 349), anexo II, registro de tipo 2, «Clave de operación» and «Base imponible o importe»', url: BOE_O349 },
      { source: 'Real Decreto 1624/1992, Reglamento del IVA, arts. 79.1 and 80.1.1º and 80.3', url: BOE_RIVA },
    ],
    verified: `Orden EHA/769/2010 (BOE consolidated, «Última modificación: 30 de diciembre de 2020»): «E: Entregas intracomunitarias exentas», «A: Adquisiciones intracomunitarias sujetas», «S: Prestaciones intracomunitarias de servicios realizadas por el declarante», «I: Adquisiciones intracomunitarias de servicios … cuyo destinatario es el declarante». RIVA art. 80.1.1º: «la base imponible total relativa a las operaciones efectuadas con cada uno de ellos»; 80.3: in the period of accrual. ${RIVA_READ}`,
    basis: 'official_text',
    reasoning: 'The modelo 349 design record defines keys E, A, S and I and their bases. Exports and domestic exempt operations are not in art. 79.1, so they are not declared.',
  }),
  r({
    id: 'ops349.quarterly',
    statement: 'Quarterly filing applies when neither the quarter nor any of the four previous calendar quarters exceeds 50,000 € of intra-EU deliveries and services (without VAT); the simulated companies stay below it.',
    value: 5_000_000,
    citations: [{ source: 'Real Decreto 1624/1992, Reglamento del IVA, art. 81.2.2º', url: BOE_RIVA }],
    verified: `Art. 81.2.2º: «Cuando ni durante el trimestre de referencia ni en cada uno de los cuatro trimestres naturales anteriores el importe total acumulado de las entregas de bienes … y de las prestaciones intracomunitarias de servicios efectuadas sea superior a 50.000 euros, excluido el Impuesto sobre el Valor Añadido», the statement is quarterly. ${RIVA_READ}`,
    basis: 'official_text',
    reasoning: 'Art. 81.2.2º RIVA allows quarterly filing below 50,000 €. The oracle refuses a quarter whose E+S exceeds 50,000 €, so every generated 349 is quarterly.',
  }),
];
