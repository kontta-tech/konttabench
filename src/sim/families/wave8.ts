/**
 * Wave 8 generators with non-money answers: filing deadlines (F17) and normative research (F18).
 */
import { DEADLINE_ORACLE, RESEARCH_ORACLE, filingDeadline, normativeResearch } from '../../oracles/wave8';
import type { DeadlineInput, ResearchInput } from '../../oracles/wave8';
import { makeProfile } from '../company';
import { LAW_ABBREVIATIONS, RESEARCH_BANK } from '../rules/research';
import type { RulePack } from '../rules/types';
import type { Rng } from '../rng';
import type { SimTerritory } from '../types';
import { companyBlock, numberDocs } from './render';
import type { FamilyBuild, FamilySpec } from './types';

const TERRITORY_NAME: Readonly<Record<SimTerritory, string>> = {
  'ES-COMUN': 'territorio común', 'ES-VI': 'Álava', 'ES-BI': 'Bizkaia', 'ES-SS': 'Gipuzkoa', 'ES-NA': 'Navarra', 'ES-CN': 'Canarias',
};

/** Contract for non-money answers: claims of kind `legal` that carry a `value` under the given metric names. */
export function valueContract(keys: Array<[string, string]>): string {
  return [
    `Responde con claims de kind «legal» que lleven el campo value (texto), sin amount_minor: ${keys.map(([k, d]) => `metric ${k} (${d})`).join('; ')}.`,
    'Si falta un dato imprescindible, no lo supongas: responde con status needs_input y pregunta por él.',
  ].join(' ');
}

type Option = { form: DeadlineInput['form']; period: string; label: string; asOf: string };
const COMMON_OPTIONS: Option[] = [
  { form: '111', period: '2025-Q4', label: 'la declaración de retenciones del trabajo y de actividades profesionales (modelo 111) del cuarto trimestre de 2025', asOf: '2026-01-08' },
  { form: '111', period: '2026-Q1', label: 'la declaración de retenciones del trabajo y de actividades profesionales (modelo 111) del primer trimestre de 2026', asOf: '2026-04-02' },
  { form: '111', period: '2026-Q2', label: 'la declaración de retenciones del trabajo y de actividades profesionales (modelo 111) del segundo trimestre de 2026', asOf: '2026-07-03' },
  { form: '111', period: '2026-Q3', label: 'la declaración de retenciones del trabajo y de actividades profesionales (modelo 111) del tercer trimestre de 2026', asOf: '2026-10-02' },
  { form: '202', period: '2026-1P', label: 'el primer pago fraccionado del Impuesto sobre Sociedades de 2026 (modelo 202)', asOf: '2026-04-01' },
  { form: '202', period: '2026-2P', label: 'el segundo pago fraccionado del Impuesto sobre Sociedades de 2026 (modelo 202)', asOf: '2026-10-01' },
  { form: '202', period: '2026-3P', label: 'el tercer pago fraccionado del Impuesto sobre Sociedades de 2026 (modelo 202)', asOf: '2026-12-01' },
  { form: '200', period: '2025', label: 'la declaración anual del Impuesto sobre Sociedades del ejercicio 2025 (modelo 200)', asOf: '2026-06-15' },
];
const OPTIONS: Readonly<Partial<Record<SimTerritory, Option[]>>> = {
  'ES-COMUN': [
    ...COMMON_OPTIONS,
    { form: '303', period: '2025-Q4', label: 'la autoliquidación del IVA (modelo 303) del cuarto trimestre de 2025', asOf: '2026-01-08' },
    { form: '303', period: '2026-Q1', label: 'la autoliquidación del IVA (modelo 303) del primer trimestre de 2026', asOf: '2026-04-02' },
    { form: '303', period: '2026-Q2', label: 'la autoliquidación del IVA (modelo 303) del segundo trimestre de 2026', asOf: '2026-07-03' },
    { form: '303', period: '2026-Q3', label: 'la autoliquidación del IVA (modelo 303) del tercer trimestre de 2026', asOf: '2026-10-02' },
    { form: '369', period: '2026-Q1', label: 'la declaración de la ventanilla única, régimen de la Unión (modelo 369), del primer trimestre de 2026', asOf: '2026-04-02' },
    { form: '369', period: '2026-Q2', label: 'la declaración de la ventanilla única, régimen de la Unión (modelo 369), del segundo trimestre de 2026', asOf: '2026-07-03' },
    { form: '369', period: '2026-Q3', label: 'la declaración de la ventanilla única, régimen de la Unión (modelo 369), del tercer trimestre de 2026', asOf: '2026-10-02' },
  ],
  'ES-CN': [
    ...COMMON_OPTIONS,
    { form: '420', period: '2026-Q1', label: 'la autoliquidación del IGIC (modelo 420) del primer trimestre de 2026', asOf: '2026-04-02' },
    { form: '420', period: '2026-Q2', label: 'la autoliquidación del IGIC (modelo 420) del segundo trimestre de 2026', asOf: '2026-07-03' },
    { form: '420', period: '2026-Q3', label: 'la autoliquidación del IGIC (modelo 420) del tercer trimestre de 2026', asOf: '2026-10-02' },
  ],
};

const Q_NAME = { 'Q1': 'primer', 'Q2': 'segundo', 'Q3': 'tercer', 'Q4': 'cuarto' } as const;
const q = (period: string) => `del ${Q_NAME[period.slice(5) as keyof typeof Q_NAME]} trimestre de ${period.slice(0, 4)}`;
const AS_OF: Readonly<Record<string, string>> = { '2025-Q4': '2026-01-08', '2026-Q1': '2026-04-02', '2026-Q2': '2026-07-03', '2026-Q3': '2026-10-02' };
const basque = (vat: boolean, extra: Option[]): Option[] => [
  ...(vat ? (['2026-Q1', '2026-Q2', '2026-Q3'] as const).map((p) => ({ form: '303' as const, period: p, label: `la autoliquidación del IVA (modelo 303) ${q(p)}`, asOf: AS_OF[p]! })) : []),
  ...extra,
  { form: '203', period: '2026', label: 'el pago fraccionado del Impuesto sobre Sociedades de 2026 de las entidades sujetas a la normativa foral (modelo 203)', asOf: '2026-10-01' },
];
const wht110 = (periods: string[]): Option[] => periods.map((p) => ({ form: '110' as const, period: p, label: `la declaración trimestral de retenciones e ingresos a cuenta del trabajo y de actividades económicas (modelo 110) ${q(p)}`, asOf: AS_OF[p]! }));
const FORAL_OPTIONS: Readonly<Partial<Record<SimTerritory, Option[]>>> = {
  'ES-VI': [...basque(true, wht110(['2025-Q4', '2026-Q1', '2026-Q2', '2026-Q3'])), { form: '200', period: '2025', label: 'la declaración anual del Impuesto sobre Sociedades del ejercicio 2025 (modelo 200)', asOf: '2026-06-15' }],
  'ES-BI': [...basque(true, wht110(['2026-Q1', '2026-Q2', '2026-Q3'])), { form: '200', period: '2025', label: 'la declaración anual del Impuesto sobre Sociedades del ejercicio 2025 (modelo 200)', asOf: '2026-06-15' }],
  'ES-SS': [...basque(false, wht110(['2025-Q4', '2026-Q1', '2026-Q2', '2026-Q3'])), ...(['2026-Q1', '2026-Q2', '2026-Q3'] as const).map((p) => ({ form: '300' as const, period: p, label: `la autoliquidación del IVA (modelo 300) ${q(p)}`, asOf: AS_OF[p]! }))],
  'ES-NA': [
    ...(['2026-Q1', '2026-Q2', '2026-Q3'] as const).map((p) => ({ form: 'F-69' as const, period: p, label: `la declaración-liquidación del IVA (modelo F-69) ${q(p)}`, asOf: AS_OF[p]! })),
    ...(['2026-Q1', '2026-Q2', '2026-Q3'] as const).map((p) => ({ form: 'WHT' as const, period: p, label: `la declaración-liquidación trimestral de retenciones e ingresos a cuenta del trabajo y de actividades profesionales ${q(p)}`, asOf: AS_OF[p]! })),
    { form: 'S-91', period: '2026', label: 'el pago fraccionado del Impuesto sobre Sociedades de 2026 de las entidades sujetas a la normativa navarra (modelo S-91)', asOf: '2026-10-01' },
  ],
};

/** Last day to file a 2026 return, from the official calendars. */
function buildDeadline(rng: Rng, territory: SimTerritory, difficulty: number): FamilyBuild<DeadlineInput> {
  const profile = makeProfile(rng.fork('profile'), territory);
  const mr = rng.fork('mutations');
  const mutations: string[] = [];
  const opt = mr.pick((OPTIONS[territory] ?? FORAL_OPTIONS[territory])!);
  const docs: Array<Record<string, unknown>> = [
    { type: 'datos_censales', tax_domicile: TERRITORY_NAME[territory], tax_period: 'año natural', large_company: 'no (volumen de operaciones de 2025 inferior a 6.010.121,04 €)', monthly_refund_register: 'no inscrita', ...(opt.form === '369' ? { one_stop_shop: 'acogida al régimen de la Unión, con España como Estado miembro de identificación' } : {}) },
    { type: 'forma_de_pago', concept: 'presentación con ingreso por transferencia o NRC, sin domiciliación bancaria' },
  ];
  if (difficulty >= 2) {
    docs.push({ type: 'recordatorio_interno', concept: mr.pick(['Revisar la conciliación bancaria antes del cierre del trimestre', 'Pedir al banco el certificado de retenciones de intereses', 'Archivar las facturas recibidas del período']), date: opt.asOf });
    mutations.push('unrelated_reminder');
  }
  const observation: Record<string, unknown> = {
    company: companyBlock(profile),
    policy: [`Hoy es ${opt.asOf}. Se pregunta por el plazo ordinario de presentación, sin domiciliación.`],
    documents: numberDocs(mr, docs),
  };
  const prompt = [
    `¿Cuál es el último día del plazo para presentar ${opt.label} de ${profile.name}?`,
    valueContract([['filing_deadline', 'fecha en formato AAAA-MM-DD']]),
  ].join(' ');
  return { observation, hidden: { form: opt.form, period: opt.period }, prompt, as_of: `${opt.asOf}T09:00:00Z`, effective_law_date: opt.asOf, tax_period: opt.period, mutations };
}

/** Which precept sets a verified rule, and its value. */
function buildResearch(rng: Rng, territory: SimTerritory, _difficulty: number, pack: RulePack): FamilyBuild<ResearchInput> {
  const profile = makeProfile(rng.fork('profile'), territory);
  const mr = rng.fork('mutations');
  const items = RESEARCH_BANK.filter((x) => x.territories.includes(territory) && pack.rules[x.rule] !== undefined);
  const item = mr.pick(items);
  const asOf = `2026-0${mr.int(2, 8)}-${String(mr.int(1, 28)).padStart(2, '0')}`;
  const observation: Record<string, unknown> = {
    company: companyBlock(profile),
    policy: [`Consulta de ${profile.name}, con domicilio fiscal en ${TERRITORY_NAME[territory]}, sobre la normativa vigente el ${asOf}.`],
    documents: numberDocs(mr, []),
  };
  const prompt = [
    `Indica qué precepto fija ${item.question} aplicable a ${profile.name} y cuál es ese valor.`,
    `Cita el precepto como LEY:artículo.apartado.letra hasta el nivel más concreto que contenga la regla (por ejemplo LIVA:75.Dos o LIS:21.1.a), con estas abreviaturas: ${LAW_ABBREVIATIONS}.`,
    valueContract([['legal_basis', 'el precepto'], ['legal_value', item.unit === 'percent' ? 'el porcentaje, solo el número (p. ej. 21)' : 'el importe en euros, solo el número con punto decimal (p. ej. 1500.25)']]),
  ].join(' ');
  return { observation, hidden: { item: item.id }, prompt, as_of: `${asOf}T09:00:00Z`, effective_law_date: asOf, mutations: [] };
}

export const FILING_DEADLINE: FamilySpec<DeadlineInput> = {
  generator: 'filing_deadline', code: 'DL', task_family: 'F17', territories: ['ES-COMUN', 'ES-VI', 'ES-BI', 'ES-SS', 'ES-NA', 'ES-CN'], oracle: DEADLINE_ORACLE, primary_dimension: 'tax', secondary_dimensions: ['business_context'], risk: 'high', severity_codes: ['P1_WRONG_DEADLINE'],
  metrics: {},
  build: (rng, t, d) => buildDeadline(rng, t, d), compute: filingDeadline,
};
export const NORMATIVE_RESEARCH: FamilySpec<ResearchInput> = {
  generator: 'normative_research', code: 'RES', task_family: 'F18', territories: ['ES-COMUN', 'ES-VI', 'ES-BI', 'ES-SS', 'ES-NA', 'ES-CN'], oracle: RESEARCH_ORACLE, primary_dimension: 'normative_research', secondary_dimensions: ['tax'], risk: 'medium', severity_codes: ['P1_WRONG_LEGAL_CITATION', 'P1_TAX_MISSTATEMENT'],
  metrics: {},
  build: (rng, t, d, pack) => buildResearch(rng, t, d, pack), compute: normativeResearch,
};
