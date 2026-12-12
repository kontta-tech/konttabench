/**
 * Normative research bank (wave 8): each item asks for the precept that holds a verified rule and the value it
 * sets. The citation is in the published form `LAW:article.apartado.letter`; `evidence` must appear verbatim in
 * the rule's `verified` text (tested), so the value is the one read in the official text.
 */
import type { SimTerritory } from '../types';

export interface ResearchItem {
  id: string;
  /** Rule that holds the answer; the item is only used where the territory's pack has it. */
  rule: string;
  territories: readonly SimTerritory[];
  question: string;
  unit: 'percent' | 'euros';
  citation: string;
  value: string;
  /** Text that must appear in the rule's `verified` field. */
  evidence: string;
}

/**
 * Audit D3: VAT questions only for the common territory. In the foral territories the VAT rules are the same
 * (Concierto art. 26, Convenio) but their own laws carry their own numbering (Navarra: Ley Foral 19/1992), which was
 * not read; a LIVA citation for a foral company is not the expected legal basis there.
 */
const VAT_T: readonly SimTerritory[] = ['ES-COMUN'];
const STATE_DIRECT: readonly SimTerritory[] = ['ES-COMUN', 'ES-CN'];

export const RESEARCH_BANK: readonly ResearchItem[] = [
  { id: 'vat_general_rate', rule: 'vat.rate.general', territories: VAT_T, question: 'el tipo general del IVA', unit: 'percent', citation: 'LIVA:90.Uno', value: '21', evidence: 'tipo del 21 por ciento' },
  { id: 'vat_restaurant_rate', rule: 'vat.rate.reduced', territories: VAT_T, question: 'el tipo del IVA de los servicios de restaurante', unit: 'percent', citation: 'LIVA:91.Uno.2.2', value: '10', evidence: 'tipo del 10 por ciento' },
  { id: 'vat_books_rate', rule: 'vat.rate.super_reduced', territories: VAT_T, question: 'el tipo del IVA de los libros', unit: 'percent', citation: 'LIVA:91.Dos.1.2', value: '4', evidence: 'tipo del 4 por ciento' },
  { id: 'ops347_threshold', rule: 'ops347.threshold', territories: ['ES-COMUN'], question: 'el importe anual por encima del cual se declara a un cliente o proveedor en la declaración de operaciones con terceras personas', unit: 'euros', citation: 'RGAT:33.1', value: '3005.06', evidence: '3.005,06 euros' },
  { id: 'ops349_quarterly', rule: 'ops349.quarterly', territories: ['ES-COMUN'], question: 'el importe de entregas y servicios intracomunitarios por debajo del cual la declaración recapitulativa puede ser trimestral', unit: 'euros', citation: 'RIVA:81.2.2', value: '50000', evidence: '50.000 euros' },
  { id: 'professional_wht', rule: 'wht.rate.professional', territories: STATE_DIRECT, question: 'el porcentaje general de retención sobre los rendimientos de actividades profesionales', unit: 'percent', citation: 'RIRPF:95.1', value: '15', evidence: '15 por ciento' },
  { id: 'irpf130_rate', rule: 'irpf.instalment.art110', territories: STATE_DIRECT, question: 'el porcentaje del pago fraccionado del IRPF de actividades en estimación directa', unit: 'percent', citation: 'RIRPF:110.1.a', value: '20', evidence: 'el 20 por ciento del rendimiento neto' },
  { id: 'cit_instalment_pct', rule: 'cit.instalment.art40_2', territories: STATE_DIRECT, question: 'el porcentaje del pago fraccionado del Impuesto sobre Sociedades en la modalidad de cuota', unit: 'percent', citation: 'LIS:40.2', value: '18', evidence: 'el porcentaje del 18 por cie' },
  { id: 'cit_instalment_threshold', rule: 'cit.instalment.art40_3_threshold', territories: STATE_DIRECT, question: 'la cifra de negocios a partir de la cual el pago fraccionado del Impuesto sobre Sociedades debe calcularse sobre la base del período', unit: 'euros', citation: 'LIS:40.3', value: '6000000', evidence: '6 millones de euros' },
  { id: 'cit_small_assets', rule: 'cit.free_depreciation.small_value', territories: STATE_DIRECT, question: 'el valor unitario máximo de los elementos nuevos del inmovilizado material que pueden amortizarse libremente', unit: 'euros', citation: 'LIS:12.3.e', value: '300', evidence: '300 euros' },
  { id: 'cit_participation_holding', rule: 'cit.participation_exemption.art21', territories: STATE_DIRECT, question: 'el porcentaje mínimo de participación para la exención de dividendos en el Impuesto sobre Sociedades', unit: 'percent', citation: 'LIS:21.1.a', value: '5', evidence: 'al menos, del 5 por ciento' },
  { id: 'cit_participation_reduction', rule: 'cit.participation_exemption.art21', territories: STATE_DIRECT, question: 'el porcentaje en que se reduce el importe exento de los dividendos en concepto de gastos de gestión', unit: 'percent', citation: 'LIS:21.10', value: '5', evidence: 'en un 5 por ciento en concepto de gastos de gestión' },
  { id: 'cit_related_threshold', rule: 'cit.related_party.art18', territories: STATE_DIRECT, question: 'el porcentaje mínimo de participación de un socio para que la sociedad y el socio sean personas vinculadas', unit: 'percent', citation: 'LIS:18.2', value: '25', evidence: 'igual o superior al 25 por ciento' },
  { id: 'irpf_personal_minimum', rule: 'irpf.payroll_withholding.procedure', territories: STATE_DIRECT, question: 'el mínimo del contribuyente con carácter general en el IRPF', unit: 'euros', citation: 'LIRPF:57.1', value: '5550', evidence: '5.550 euros anuales' },
  { id: 'irpf_other_expenses', rule: 'irpf.payroll_withholding.procedure', territories: STATE_DIRECT, question: 'el importe anual de «otros gastos» deducibles de los rendimientos del trabajo con carácter general', unit: 'euros', citation: 'LIRPF:19.2.f', value: '2000', evidence: '2.000 euros anuales' },
  { id: 'igic_general_rate', rule: 'igic.rate.general', territories: ['ES-CN'], question: 'el tipo general del IGIC', unit: 'percent', citation: 'TRIGIC:32.1', value: '7', evidence: 'es el 7 %' },
  { id: 'igic_small_business', rule: 'igic.small_business', territories: ['ES-CN'], question: 'el volumen de operaciones del año anterior que no deben superar en 2026 las personas físicas para estar en el régimen especial del pequeño empresario o profesional del IGIC', unit: 'euros', citation: 'TRIGIC:89.1', value: '30000', evidence: '30.000 euros' },
  { id: 'igic_jewellery_rate', rule: 'igic.rate.increased_15', territories: ['ES-CN'], question: 'el tipo del IGIC de las joyas', unit: 'percent', citation: 'TRIGIC:36.Uno', value: '15', evidence: 'incrementado del 15 por ciento' },
  { id: 'na_free_depreciation', rule: 'cit.na.free_depreciation', territories: ['ES-NA'], question: 'el valor unitario máximo de los elementos del inmovilizado material que pueden amortizarse libremente en el Impuesto sobre Sociedades de Navarra', unit: 'euros', citation: 'LFIS:18.1.e', value: '1800', evidence: 'no exceda de 1.800 euros' },
  { id: 'na_gifts', rule: 'cit.na.gifts', territories: ['ES-NA'], question: 'el importe máximo deducible por obsequio y destinatario en el Impuesto sobre Sociedades de Navarra', unit: 'euros', citation: 'LFIS:23.2.b', value: '300', evidence: '300' },
  { id: 'na_participation_holding', rule: 'cit.na.participation_exemption.art35', territories: ['ES-NA'], question: 'el porcentaje mínimo de participación para la exención de dividendos en el Impuesto sobre Sociedades de Navarra', unit: 'percent', citation: 'LFIS:35.1.a', value: '5', evidence: 'al menos, del 5 por 100' },
  { id: 'na_related_threshold', rule: 'cit.na.related_party.art28', territories: ['ES-NA'], question: 'el porcentaje mínimo de participación de un socio para que la sociedad y el socio sean personas vinculadas en el Impuesto sobre Sociedades de Navarra', unit: 'percent', citation: 'LFIS:28.1', value: '25', evidence: 'igual o superior al 25 por 100' },
  { id: 'na_micro_rate', rule: 'cit.na.rates', territories: ['ES-NA'], question: 'el tipo de gravamen de las microempresas en el Impuesto sobre Sociedades de Navarra', unit: 'percent', citation: 'LFIS:51.1.b', value: '19', evidence: 'del 19 por 100 para las pequeñas empresas' },
];

/** Law abbreviations published in the prompt. */
export const LAW_ABBREVIATIONS = 'LIVA (Ley 37/1992 del IVA), RIVA (Real Decreto 1624/1992), LIS (Ley 27/2014), LIRPF (Ley 35/2006), RIRPF (Real Decreto 439/2007), RGAT (Real Decreto 1065/2007), TRIGIC (Decreto Legislativo 1/2025 de Canarias), LFIS (Ley Foral 26/2016 de Navarra)';
