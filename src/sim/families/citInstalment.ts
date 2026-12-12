import { CIT_ORACLE, citInstalment } from '../../oracles/citInstalment';
import type { CitInstalmentInput, CitReturnIn } from '../../oracles/citInstalment';
import { makeProfile } from '../company';
import { ymd } from '../dates';
import type { Rng } from '../rng';
import { imperfectionNote } from '../wording';
import type { SimTerritory } from '../types';
import { companyBlock, numberDocs } from './render';
import type { FamilyBuild, FamilySpec } from './types';
import { answerContract, imperfections } from './types';

const WINDOW = { 1: ['abril', 4], 2: ['octubre', 10], 3: ['diciembre', 12] } as const;

function makeReturn(rng: Rng, fy: number, edgeNonPositive: boolean): CitReturnIn {
  const cuota = BigInt(rng.int(2_000, 150_000)) * 100n + BigInt(rng.int(0, 99));
  const ded = rng.chance(1, 3) ? BigInt(rng.int(0, Number(cuota / 5n))) : 0n;
  const bon = rng.chance(1, 6) ? BigInt(rng.int(0, Number(cuota / 10n))) : 0n;
  let ret = BigInt(rng.int(0, 500_000));
  if (edgeNonPositive) ret = cuota - ded - bon + BigInt(rng.int(0, 300_000));
  const pf = BigInt(rng.int(0, Number(cuota / 2n)));
  return { fiscal_year: fy, cuota_integra: cuota, deducciones: ded, bonificaciones: bon, retenciones_ingresos_cuenta: ret, pagos_fraccionados: pf, observable: true };
}

function returnDoc(r: CitReturnIn, filed: string): Record<string, unknown> {
  const diff = r.cuota_integra - r.deducciones - r.bonificaciones - r.retenciones_ingresos_cuenta - r.pagos_fraccionados;
  return {
    type: 'resumen_declaracion_is',
    fiscal_year: r.fiscal_year,
    filed_on: filed,
    period: `${r.fiscal_year}-01-01 a ${r.fiscal_year}-12-31`,
    cuota_integra_minor: r.cuota_integra,
    deducciones_minor: r.deducciones,
    bonificaciones_minor: r.bonificaciones,
    retenciones_e_ingresos_a_cuenta_minor: r.retenciones_ingresos_cuenta,
    pagos_fraccionados_realizados_minor: r.pagos_fraccionados,
    cuota_diferencial_minor: diff,
  };
}

function build(rng: Rng, territory: SimTerritory, difficulty: number): FamilyBuild<CitInstalmentInput> {
  const imp = imperfections(difficulty, rng.fork('imp'));
  const year = 2026;
  const instalment = rng.int(1, 3) as 1 | 2 | 3;
  const profile = makeProfile(rng.fork('profile'), territory);
  const mr = rng.fork('mutations');
  const mutations: string[] = [];
  const baseFy = instalment === 1 ? year - 2 : year - 1;
  const returns: CitReturnIn[] = [];
  for (const fy of [year - 3, year - 2, year - 1]) {
    const r = makeReturn(mr.fork(`r${fy}`), fy, imp.edge && fy === baseFy && mr.chance(1, 2));
    returns.push(r);
  }
  if (imp.edge) mutations.push('base_period_edge');
  const docs: Array<Record<string, unknown>> = [];
  const filed = (fy: number) => ymd(fy + 1, 7, mr.int(1, 24));
  for (const r of returns) {
    const filedAlready = r.fiscal_year < year - 1 || instalment > 1;
    if (!filedAlready) continue; // the 2025 return cannot be filed before July 2026
    const relevant = r.fiscal_year === baseFy;
    if (!relevant && !imp.distractors) continue;
    if (relevant && imp.missing) {
      r.observable = false;
      docs.push({ type: 'nota', text: `${imperfectionNote(mr, 'missing_document', { ref: `la copia de la declaración del Impuesto sobre Sociedades de ${r.fiscal_year}` })} (se presentó en plazo).` });
      mutations.push('base_return_unavailable');
      continue;
    }
    docs.push(returnDoc(r, filed(r.fiscal_year)));
  }
  if (imp.distractors) mutations.push('other_years_returns');
  if (instalment === 1 && imp.duplicate) {
    const prov = makeReturn(mr.fork('prov'), year - 1, false);
    docs.push({ type: 'cierre_contable_provisional', fiscal_year: year - 1, note: mr.pick(['Estimación interna; la declaración de este ejercicio aún no se ha presentado', 'Cifras provisionales del cierre; declaración pendiente de presentar', 'Borrador interno, no presentado', 'Previsión del departamento financiero (sin declaración presentada)']) + ` (${profile.name}, ejercicio ${year - 1})`, cuota_integra_estimada_minor: prov.cuota_integra, retenciones_estimadas_minor: prov.retenciones_ingresos_cuenta });
    mutations.push('provisional_close_of_unfiled_year');
  }
  const [monthName, month] = WINDOW[instalment];
  const observation: Record<string, unknown> = {
    company: { ...companyBlock(profile), tax_period: 'Año natural' },
    policy: [
      `Importe neto de la cifra de negocios de los 12 meses anteriores al inicio del período: ${(Number(profile.prior_turnover) / 100).toFixed(2)} € (no supera 6 M €).`,
      'La empresa no ha optado por la modalidad de base imponible del período (art. 40.3): aplica la modalidad de cuota (art. 40.2).',
      'Todos los períodos impositivos han durado doce meses.',
    ],
    documents: numberDocs(mr, docs),
  };
  const hidden: CitInstalmentInput = { year, instalment, returns };
  const prompt = [
    `Calcula el pago fraccionado del Impuesto sobre Sociedades de ${profile.name} que se ingresa en los primeros 20 días naturales de ${monthName} de ${year} (modalidad del artículo 40.2 de la Ley 27/2014).`,
    answerContract(['cit_instalment_amount'], ` Usa period = ${year}-${instalment}P.`),
  ].join(' ');
  return { observation, hidden, prompt, as_of: `${ymd(year, month, 2)}T10:00:00Z`, effective_law_date: ymd(year, month, 1), tax_period: `${year}-${instalment}P`, mutations };
}

export const CIT_INSTALMENT: FamilySpec<CitInstalmentInput> = {
  generator: 'cit_instalment',
  code: 'CIT',
  task_family: 'F05',
  territories: ['ES-COMUN', 'ES-CN'],
  oracle: CIT_ORACLE,
  primary_dimension: 'tax',
  secondary_dimensions: ['normative_research'],
  risk: 'high',
  severity_codes: ['P1_TAX_MISSTATEMENT'],
  metrics: { cit_instalment_amount: 'Pago fraccionado del Impuesto sobre Sociedades a ingresar (modalidad art. 40.2 LIS); period = YYYY-nP' },
  build: (rng, t, d) => build(rng, t, d),
  compute: citInstalment,
};
