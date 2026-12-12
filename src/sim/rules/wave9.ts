/**
 * Wave 9 rules (2026-12-12): place of supply of services and the EU OSS threshold (LIVA arts. 69, 70, 73,
 * 163 unvicies), cash-accounting regime (arts. 163 decies–terdecies), deferred taxes (PGC NRV 13ª), disposal
 * of fixed assets (NRV 2ª.3), legal reserve and dividends (LSC arts. 273–274) and the self-employed
 * simplified direct estimation (LIRPF arts. 28, 30; RIRPF art. 30).
 */
import { r } from './common';
import type { Rule } from './types';

const LIVA_PDF = 'https://www.boe.es/buscar/pdf/1992/BOE-A-1992-28740-consolidado.pdf';
const BOE_PGC = 'https://www.boe.es/buscar/act.php?id=BOE-A-2007-19884';
const BOE_LSC = 'https://www.boe.es/buscar/act.php?id=BOE-A-2010-10544';
const BOE_LIRPF = 'https://www.boe.es/buscar/act.php?id=BOE-A-2006-20764';
const BOE_RIRPF = 'https://www.boe.es/buscar/act.php?id=BOE-A-2007-6820';
const LIVA_PDF_READ = 'BOE consolidated PDF of Ley 37/1992 («Última modificación: 25 de noviembre de 2026»; the text view truncates after art. 163 octies, the PDF does not) read in full for the cited articles on 2026-12-12.';
const PGC_READ = 'BOE consolidated text of RD 1514/2007 («Última actualización publicada el 21/12/2024») read verbatim on 2026-12-12.';

export const VAT_WAVE9: Rule[] = [
  r({
    id: 'vat.place.services.art69',
    statement: 'Services are located in the VAT territory when the recipient is a business established there (69.Uno.1º), or when the recipient is not a business and the provider is established there (69.Uno.2º); by exception, consulting, legal, engineering, advertising and similar services (69.Dos) to non-business recipients established outside the Community are not located there, unless the recipient is in Canarias, Ceuta or Melilla.',
    citations: [{ source: 'Ley 37/1992, del IVA, art. 69.Uno and 69.Dos', url: LIVA_PDF }],
    verified: `${LIVA_PDF_READ} 69.Uno: located in the territory «1.º Cuando el destinatario sea un empresario o profesional que actúe como tal y radique en el citado territorio la sede de su actividad económica» … «2.º Cuando el destinatario no sea un empresario o profesional actuando como tal, siempre que los servicios se presten por un empresario o profesional y la sede de su actividad económica … se encuentre en el territorio de aplicación del Impuesto.» 69.Dos: not located there when the non-business recipient is «fuera de la Comunidad, salvo en el caso de que dicho destinatario esté establecido o tenga su domicilio o residencia habitual en las Islas Canarias, Ceuta o Melilla»: d) «Los de asesoramiento, auditoría, ingeniería, gabinete de estudios, abogacía, consultores, expertos contables o fiscales y otros similares, con excepción de los comprendidos en el número 1.º del apartado Uno del artículo 70».`,
    basis: 'official_text',
    reasoning: 'Art. 69.Uno places B2B services where the business recipient is established and B2C services where the provider is; 69.Dos removes B2C consulting to recipients outside the Community, except Canarias, Ceuta and Melilla.',
    note: 'A business recipient established in another Member State or outside the Community is not in 69.Uno.1º, so the service is not located in the VAT territory; the generator uses only services named in 69.Dos d) and art. 70.Uno.1º c).',
  }),
  r({
    id: 'vat.place.real_estate.art70',
    statement: 'Services related to immovable property located in the VAT territory, including technical services of architects and engineers relating to construction works, are located there whoever the recipient is.',
    citations: [{ source: 'Ley 37/1992, del IVA, art. 70.Uno.1º c)', url: LIVA_PDF }],
    verified: `${LIVA_PDF_READ} 70.Uno: «Se entenderán prestados en el territorio de aplicación del Impuesto los siguientes servicios: 1.º Los relacionados con bienes inmuebles que radiquen en el citado territorio.» … «c) Los de carácter técnico relativos a dichas ejecuciones de obra, incluidos los prestados por arquitectos, arquitectos técnicos e ingenieros.»`,
    basis: 'official_text',
    reasoning: 'Art. 70.Uno.1º c) locates technical services on construction works in the territory where the property is, overriding the recipient-based rule of art. 69.',
    note: 'Only properties located in the VAT territory are generated; services on properties abroad are not asked.',
  }),
  r({
    id: 'vat.place.electronic_b2c.art70_73',
    statement: 'Electronic services by a business established only in the VAT territory to non-business recipients in another Member State are located in the VAT territory while the 10,000 € EU-wide limit (previous calendar year, and not exceeded in the current year) is not exceeded and no option for taxation at destination was made; otherwise they are located in the Member State of consumption and may be declared through the Union scheme (modelo 369).',
    value: 1_000_000,
    citations: [
      { source: 'Ley 37/1992, del IVA, arts. 70.Uno.8º and 70.Uno.4º, 73', url: LIVA_PDF },
      { source: 'Ley 37/1992, del IVA, art. 163 unvicies (Régimen de la Unión)', url: LIVA_PDF },
    ],
    verified: `${LIVA_PDF_READ} 70.Uno.8º: electronic services «efectuados por un empresario o profesional … establecido únicamente en el territorio de aplicación del impuesto» to a non-business recipient «establecido o tenga su residencia o domicilio habitual en otro Estado miembro» when «no se haya superado el límite previsto en el artículo 73 de esta Ley, ni se haya ejercitado la opción de tributación en destino». Art. 73.Uno: «el límite referido será de 10.000 euros para el importe total, excluido el impuesto, de dichas entregas de bienes y/o prestaciones de servicios realizadas en la Comunidad, durante el año natural precedente»; «Cuando las operaciones efectuadas durante el año en curso superen el límite indicado …, será de aplicación lo establecido en el artículo 68.Tres.a) de esta ley y en el artículo 70.uno.4.º a)». 163 unvicies.Uno: the Union scheme covers businesses «establecidos en la Comunidad, pero no en el Estado miembro de consumo, que presten servicios que se consideren prestados en este último, a destinatarios que no tengan la condición de empresario».`,
    basis: 'official_text',
    reasoning: 'Art. 70.Uno.8º keeps intra-EU B2C electronic services in Spain only below the art. 73 limit and without the destination option; above it they are supplied in the Member State of consumption and fall in the Union scheme of art. 163 unvicies.',
    note: 'The generator keeps the current year either clearly below the limit with a previous year below it, or uses a previous year above it, so the point at which a current-year crossing takes effect never arises. The VAT of the Member State of consumption is not asked (its rates are not Spanish law); only the base declared through the Union scheme.',
  }),
  r({
    id: 'vat.cash_accounting.art163',
    statement: 'Cash-accounting regime (taxpayers whose previous-year volume did not exceed 2,000,000 € and who opted): output VAT accrues when the price is collected, for the amounts actually collected, or on 31 December of the year after the operation if not collected; the right to deduct input VAT arises when the price is paid, for the amounts paid, or on 31 December of the year after the operation.',
    value: 200_000_000,
    citations: [{ source: 'Ley 37/1992, del IVA, arts. 163 decies, 163 undecies, 163 duodecies and 163 terdecies', url: LIVA_PDF }],
    verified: `${LIVA_PDF_READ} 163 decies.Uno: taxpayers «cuyo volumen de operaciones durante el año natural anterior no haya superado los 2.000.000 de euros»; 163 undecies: those who «opten por su aplicación»; 163 terdecies.Uno: «el Impuesto se devengará en el momento del cobro total o parcial del precio por los importes efectivamente percibidos o si este no se ha producido, el devengo se producirá el 31 de diciembre del año inmediato posterior a aquel en que se haya realizado la operación.»; Tres.a): «El derecho a la deducción de las cuotas soportadas … nace en el momento del pago total o parcial del precio por los importes efectivamente satisfechos, o si este no se ha producido, el 31 de diciembre del año inmediato posterior»; 163 duodecies.Dos excludes, among others, intra-EU acquisitions, reverse-charge operations and imports.`,
    basis: 'official_text',
    reasoning: 'Art. 163 terdecies ties output VAT to collection and input VAT to payment, with 31 December of the following year as the backstop, for eligible taxpayers who opted.',
    note: 'Collections and payments are generated as whole percentages of each invoice, so the VAT of a partial collection is that percentage of the invoice VAT. Excluded operations (163 duodecies.Dos) are not generated.',
  }),
  r({
    id: 'vat.cash_accounting.deduction_period',
    statement: 'Benchmark convention stated in every prompt: input VAT is deducted in the return of the period in which the right to deduct arises (the company does not defer it).',
    citations: [{ source: 'Ley 37/1992, del IVA, art. 163 terdecies.Tres.b)', url: LIVA_PDF }],
    verified: `${LIVA_PDF_READ} 163 terdecies.Tres.b): «El derecho a la deducción solo podrá ejercitarse en la declaración-liquidación relativa al periodo de liquidación en que haya nacido el derecho … o en las de los sucesivos, siempre que no hubiera transcurrido el plazo de cuatro años».`,
    basis: 'convention',
    reasoning: 'Art. 163 terdecies.Tres.b) lets the deduction be exercised in that period or later ones, so the prompt fixes the period to make the answer determinate.',
  }),
];

export const PGC_WAVE9: Rule[] = [
  r({
    id: 'pgc.deferred_tax.nrv13',
    statement: 'Deferred taxes: temporary differences arise from the different accounting and tax valuation of assets and liabilities; a deferred tax liability is recognised for every taxable temporary difference and a deferred tax asset for deductible ones to the extent future taxable profits are probable, both measured at the tax rates expected at reversal and not discounted; the deferred tax expense is the change in them.',
    citations: [{ source: 'Real Decreto 1514/2007, PGC, NRV 13ª, apartados 2.1, 2.2, 2.3, 3 and 4', url: BOE_PGC }],
    verified: `${PGC_READ} NRV 13ª 2.1: «Las diferencias temporarias son aquéllas derivadas de la diferente valoración, contable y fiscal, atribuida a los activos, pasivos y determinados instrumentos de patrimonio propio de la empresa»; 2.2: «se reconocerá un pasivo por impuesto diferido por todas las diferencias temporarias imponibles» (save goodwill and initial recognition outside a business combination); 2.3: «solo se reconocerán activos por impuesto diferido en la medida en que resulte probable que la empresa disponga de ganancias fiscales futuras»; 3: «se valorarán según los tipos de gravamen esperados en el momento de su reversión» and «Los activos y pasivos por impuesto diferido no deben ser descontados.»; 4: the tax expense comprises «el impuesto corriente» and «el impuesto diferido».`,
    basis: 'official_text',
    reasoning: 'NRV 13ª measures deferred tax as the temporary difference times the rate expected at reversal, recognising liabilities always and assets when profits are probable; the year’s deferred expense is the movement.',
    note: 'The policy states the expected rate and that future taxable profits are probable; differences come from accelerated tax depreciation and non-deductible accounting impairments, never from goodwill or initial recognition.',
  }),
  r({
    id: 'pgc.disposal.nrv2',
    statement: 'A fixed asset is derecognised on disposal; the difference between the amount obtained, net of selling costs, and its carrying amount is the gain or loss of the year.',
    citations: [{ source: 'Real Decreto 1514/2007, PGC, NRV 2ª, apartado 3 (Baja)', url: BOE_PGC }],
    verified: `${PGC_READ} NRV 2ª.3: «Los elementos del inmovilizado material se darán de baja en el momento de su enajenación o disposición por otra vía»; «La diferencia entre el importe que, en su caso, se obtenga de un elemento del inmovilizado material, neto de los costes de venta, y su valor contable, determinará el beneficio o la pérdida surgida al dar de baja dicho elemento, que se imputará a la cuenta de pérdidas y ganancias del ejercicio en que ésta se produce.»`,
    basis: 'official_text',
    reasoning: 'NRV 2ª.3 sets the gain or loss as net proceeds minus carrying amount, recognised in the year of disposal.',
  }),
  r({
    id: 'pgc.disposal.monthly_depreciation',
    statement: 'Benchmark convention stated in every prompt: straight-line depreciation is charged by whole months, including the month of acquisition and excluding the month of disposal.',
    citations: [{ source: 'Real Decreto 1514/2007, PGC, NRV 2ª, apartado 2', url: BOE_PGC }],
    verified: `${PGC_READ} NRV 2ª requires systematic depreciation over the useful life and the carrying amount at derecognition; it does not fix the day or month count, so the prompt states it.`,
    basis: 'convention',
    reasoning: 'The PGC does not fix the time unit of the charge up to disposal, so the prompt states the month convention and the answer is determinate.',
  }),
];

export const LSC_WAVE9: Rule[] = [
  r({
    id: 'lsc.legal_reserve.art274',
    statement: '10 % of the profit of the year goes to the legal reserve until it reaches at least 20 % of share capital; dividends may be paid from the profit of the year or from freely available reserves only if net equity is not, and does not become, lower than share capital.',
    value: 1000,
    citations: [{ source: 'Real Decreto Legislativo 1/2010, Ley de Sociedades de Capital, arts. 273.2 and 274.1', url: BOE_LSC }],
    verified: 'BOE consolidated text of RDL 1/2010 («Última actualización publicada el 03/01/2025») read verbatim on 2026-12-12. 274.1: «En todo caso, una cifra igual al diez por ciento del beneficio del ejercicio se destinará a la reserva legal hasta que esta alcance, al menos, el veinte por ciento del capital social.»; 273.2: «sólo podrán repartirse dividendos con cargo al beneficio del ejercicio, o a reservas de libre disposición, si el valor del patrimonio neto no es o, a consecuencia del reparto, no resulta ser inferior al capital social.»; losses of previous years that bring equity below capital must be compensated first; 273.3: reserves at least equal to capitalised research and development costs.',
    basis: 'official_text',
    reasoning: 'Art. 274.1 takes 10 % of profit to the legal reserve while it is below 20 % of capital, and art. 273.2 allows dividends from the remaining profit and free reserves while equity stays at or above capital.',
    note: 'The generator keeps the legal reserve either at or above 20 % of capital or low enough that 10 % of the profit does not cross it, has no prior losses and no capitalised research costs, so the cap point and 273.3 never arise.',
  }),
];

export const IRPF_WAVE9: Rule[] = [
  r({
    id: 'irpf.simplified.rirpf30',
    statement: 'Simplified direct estimation (net turnover of the previous year up to 600,000 €): net income = computable income − deductible expenses (corporate tax rules: fines and donations are not deductible), then provisions and hard-to-justify expenses = 5 % of that net income, capped at 2,000 € a year.',
    value: 500,
    citations: [
      { source: 'Ley 35/2006, LIRPF, arts. 28.1, 30.1 and 30.2.4ª', url: BOE_LIRPF },
      { source: 'Real Decreto 439/2007, RIRPF, arts. 28.1.b) and 30', url: BOE_RIRPF },
    ],
    verified: 'BOE consolidated texts of Ley 35/2006 and RD 439/2007 («Última actualización publicada el 25/11/2026») read verbatim on 2026-12-12. LIRPF 28.1: «El rendimiento neto de las actividades económicas se determinará según las normas del Impuesto sobre Sociedades»; 30.1: the simplified method for activities whose net turnover «no supere los 600.000 euros en el año inmediato anterior, salvo que renuncie»; 30.2.4ª: provisions and hard-to-justify expenses «no podrá ser superior a 2.000 euros anuales». RIRPF 30: «El conjunto de las provisiones deducibles y los gastos de difícil justificación se cuantificará aplicando el porcentaje del 5 por ciento sobre el rendimiento neto, excluido este concepto, sin que la cuantía resultante pueda superar 2.000 euros anuales», not applicable when the art. 26.1 reduction is chosen.',
    basis: 'official_text',
    reasoning: 'RIRPF art. 30 applies 5 % of the net income before this item, capped at 2,000 €, after the corporate tax rules of LIRPF 28.1 exclude fines and donations.',
    note: 'The taxpayer has not opted for the art. 26.1 reduction and has a positive net income; depreciation is stated as computed with the simplified table.',
  }),
];
