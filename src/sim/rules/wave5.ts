/**
 * Wave 5 rules (2026-12-12), read verbatim in the BOE consolidated texts: PGC (RD 1514/2007, «Última actualización
 * publicada el 21/12/2024»), Ley 37/1992 (25/11/2026) and Ley 27/2014 (21/11/2026).
 */
import { r } from './common';
import type { Rule } from './types';

const BOE_PGC = 'https://www.boe.es/buscar/act.php?id=BOE-A-2007-19884';
const BOE_LIVA = 'https://www.boe.es/buscar/act.php?id=BOE-A-1992-28740';
const BOE_LIS = 'https://www.boe.es/buscar/act.php?id=BOE-A-2014-12328';
const PGC = 'BOE consolidated text of RD 1514/2007, «Última actualización publicada el 21/12/2024», read verbatim on 2026-12-12.';
const LIVA = 'BOE consolidated text of Ley 37/1992, «Última actualización, publicada el 25/11/2026», read verbatim on 2026-12-12.';
const LIS = 'BOE consolidated text of Ley 27/2014, «Última actualización, publicada el 21/11/2026», read verbatim on 2026-12-12.';

export const PGC_WAVE5: Rule[] = [
  r({
    id: 'pgc.fx.nrv11',
    statement: 'Foreign-currency transactions are recorded at the spot rate of the transaction date; monetary items (receivables, payables, cash) are valued at year end at the closing rate; exchange differences on settlement and at year end go to profit or loss of the year.',
    citations: [{ source: 'Real Decreto 1514/2007, PGC, segunda parte, NRV 11ª.1.1 and 11ª.1.2.1', url: BOE_PGC }],
    verified: `${PGC} NRV 11ª.1.1: «Toda transacción en moneda extranjera se convertirá a moneda funcional, mediante la aplicación al importe en moneda extranjera, del tipo de cambio de contado, en la fecha de la transacción». 1.2.1: «Al cierre del ejercicio se valorarán aplicando el tipo de cambio de cierre»; «Las diferencias de cambio, tanto positivas como negativas, que se originen en este proceso, así como las que se produzcan al liquidar dichos elementos patrimoniales, se reconocerán en la cuenta de pérdidas y ganancias del ejercicio en el que surjan.»`,
    basis: 'official_text',
    reasoning: 'NRV 11ª.1 fixes the spot rate at the transaction, the closing rate for monetary items and the recognition of both kinds of differences in profit or loss.',
  }),
  r({
    id: 'pgc.provisions.nrv15',
    statement: 'Provisions are valued at year end at the present value of the best estimate of the amount needed to settle the obligation; the unwinding of the discount is a financial expense as it accrues; provisions due within one year whose financial effect is not significant are not discounted.',
    citations: [{ source: 'Real Decreto 1514/2007, PGC, segunda parte, NRV 15ª.2', url: BOE_PGC }],
    verified: `${PGC} NRV 15ª.2: «las provisiones se valorarán en la fecha de cierre del ejercicio, por el valor actual de la mejor estimación posible del importe necesario para cancelar o transferir a un tercero la obligación, registrándose los ajustes que surjan por la actualización de la provisión como un gasto financiero conforme se vayan devengando. Cuando se trate de provisiones con vencimiento inferior o igual a un año, y el efecto financiero no sea significativo, no será necesario llevar a cabo ningún tipo de descuento.»`,
    basis: 'official_text',
    reasoning: 'NRV 15ª.2 requires the present value of the best estimate, the unwinding as financial expense, and allows no discount for short provisions without significant financial effect.',
  }),
  r({
    id: 'pgc.grants.nrv18',
    statement: 'Non-reimbursable grants are recognised initially as income directly in equity; a grant to acquire a depreciable asset is transferred to profit or loss in proportion to the depreciation charged on that asset in the period.',
    citations: [{ source: 'Real Decreto 1514/2007, PGC, segunda parte, NRV 18ª.1.1 and 18ª.1.3.c)', url: BOE_PGC }],
    verified: `${PGC} NRV 18ª.1.1: «Las subvenciones, donaciones y legados no reintegrables se contabilizarán inicialmente, con carácter general, como ingresos directamente imputados al patrimonio neto». 1.3.c): «Activos del inmovilizado intangible, material e inversiones inmobiliarias: se imputarán como ingresos del ejercicio en proporción a la dotación a la amortización efectuada en ese periodo para los citados elementos».`,
    basis: 'official_text',
    reasoning: 'NRV 18ª.1.3.c) transfers a capital grant to income in proportion to the depreciation of the asset it financed.',
  }),
];

export const VAT_WAVE5: Rule[] = [
  r({
    id: 'vat.import.base',
    statement: 'Import VAT accrues when the import duties would accrue; its base is the customs value plus taxes and duties accrued outside Spain or on importation (except VAT) and accessory costs (commissions, packaging, transport, insurance) up to the first place of destination in the Community, the one shown on the transport document; costs after that place are not included.',
    citations: [{ source: 'Ley 37/1992, del IVA, arts. 77.Uno and 83.Uno', url: BOE_LIVA }],
    verified: `${LIVA} Art. 77.Uno: «el devengo del impuesto se producirá en el momento en que hubiera tenido lugar el devengo de los derechos de importación». Art. 83.Uno: «la base imponible resultará de adicionar al valor de aduana los conceptos siguientes en cuanto no estén comprendidos en el mismo: a) Los impuestos, derechos, exacciones y demás gravámenes que se devenguen fuera del territorio de aplicación del impuesto, así como los que se devenguen con motivo de la importación, con excepción del Impuesto sobre el Valor Añadido. b) Los gastos accesorios, como las comisiones y los gastos de embalaje, transporte y seguro que se produzcan hasta el primer lugar de destino de los bienes en el interior de la Comunidad.» «primer lugar de destino» is the one «que figure en la carta de porte o en cualquier otro documento que ampare la entrada de los bienes».`,
    basis: 'official_text',
    reasoning: 'Art. 83.Uno builds the import base from the customs value, non-VAT duties and accessory costs up to the first destination shown on the transport document.',
  }),
];

export const CIT_WAVE5: Rule[] = [
  r({
    id: 'cit.capitalisation_reserve.art25',
    statement: 'Capitalisation reserve: entities taxed at the rates of art. 29.1 reduce the taxable base by 20 % of the increase in own funds (higher percentages with headcount growth, not simulated), with a cap of 20 % of the positive taxable base before the reduction (25 % when net turnover of the previous 12 months was below 1 M €). The increase is own funds at the end of the year without the year\'s result minus own funds at the start without the previous year\'s result; partners\' contributions and legal or statutory reserves are not counted. The increase must be kept 3 years and an unavailable reserve recorded.',
    value: 2000,
    citations: [{ source: 'Ley 27/2014, del IS, art. 25.1 and 25.2', url: BOE_LIS }],
    verified: `${LIS} Art. 25.1: «tendrán derecho a una reducción en la base imponible del 20 por ciento del importe del incremento de sus fondos propios»; «que el importe del incremento de los fondos propios de la entidad se mantenga durante un plazo de 3 años»; «Que se dote una reserva por el importe de la reducción»; cap «El 20 por ciento de la base imponible positiva del período impositivo previa a esta reducción» and, below 1 M € turnover, «El 25 por ciento». Art. 25.2: «la diferencia positiva entre los fondos propios existentes al cierre del ejercicio sin incluir los resultados del mismo, y los fondos propios existentes al inicio del mismo, sin incluir los resultados del ejercicio anterior»; not counted: «Las aportaciones de los socios.», «Las reservas de carácter legal o estatutario.»`,
    basis: 'official_text',
    reasoning: 'Art. 25 sets the 20 % reduction on the increase in own funds measured as stated in 25.2, capped at 20 % (25 % for small turnover) of the base.',
  }),
];
