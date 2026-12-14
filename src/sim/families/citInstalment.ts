import { CIT_ORACLE, citInstalment } from '../../oracles/citInstalment';
import type { CitInstalmentInput, CitReturnIn } from '../../oracles/citInstalment';
import { makeProfile } from '../company';
import { applyBp } from '../../oracles/simMath';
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
      'Los importes se redondean al céntimo (la mitad hacia arriba).',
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

/**
 * Álava, Bizkaia, Gipuzkoa (art. 130 bis): 5 % of the 2025 taxable base minus its withholdings, in October, only for
 * companies that are not micro or small (art. 13). Navarra (LF 26/2016 art. 68): 30 % of the 2025 cuota efectiva
 * minus its withholdings, in October, nothing below 100 €.
 */
function buildForal(rng: Rng, territory: SimTerritory, difficulty: number): FamilyBuild<CitInstalmentInput> {
  const imp = imperfections(difficulty, rng.fork('imp'));
  const year = 2026;
  const navarra = territory === 'ES-NA';
  const profile = makeProfile(rng.fork('profile'), territory);
  const mr = rng.fork('mutations');
  const mutations: string[] = [];
  const small = !navarra && mr.chance(1, 3);
  const M = (lo: number, hi: number) => BigInt(mr.int(lo, hi)) * 100_000n;
  const returns: CitReturnIn[] = [];
  for (const fy of [year - 3, year - 2, year - 1]) {
    const rr = mr.fork(`r${fy}`);
    const base = BigInt(rr.int(navarra ? 20_000 : 150_000, navarra ? 900_000 : 3_000_000)) * 100n + BigInt(rr.int(0, 99));
    const integra = applyBp(base, navarra ? 2300 : small ? 2000 : 2400);
    const ded = rr.chance(1, 3) ? BigInt(rr.int(0, Number(integra / 5n))) : 0n;
    const efectiva = integra - ded;
    // Basque: withholdings stay below 5 % of the base; Navarra: sometimes above the cuota efectiva (edge).
    const ret = navarra && imp.edge && fy === year - 1 ? efectiva + BigInt(rr.int(0, 200_000)) : BigInt(rr.int(0, Number(applyBp(base, navarra ? 300 : 400))));
    const pf = BigInt(rr.int(0, Number(integra / 3n)));
    returns.push({ fiscal_year: fy, cuota_integra: integra, deducciones: ded, bonificaciones: 0n, retenciones_ingresos_cuenta: ret, pagos_fraccionados: pf, observable: true, base_imponible: base, cuota_efectiva: efectiva });
  }
  if (navarra && imp.edge) mutations.push('withholdings_above_cuota_efectiva');
  if (navarra && imp.typo) {
    // Edge of OF 153/2009 art. 2: a small cuota whose instalment falls just below or above 100 €.
    const last = returns[2]!;
    const target = BigInt(mr.int(30_000, 36_000)); // net cuota 300–360 € → instalment 90–108 €
    last.retenciones_ingresos_cuenta = last.cuota_efectiva! > target ? last.cuota_efectiva! - target : 0n;
    mutations.push('instalment_near_100_eur');
  }
  const docs: Array<Record<string, unknown>> = [];
  const filed = (fy: number) => ymd(fy + 1, 7, mr.int(1, 24));
  for (const r of returns) {
    const relevant = r.fiscal_year === year - 1;
    if (!relevant && !imp.distractors) continue;
    if (relevant && imp.missing && !small) {
      r.observable = false;
      docs.push({ type: 'nota', text: `${imperfectionNote(mr, 'missing_document', { ref: `la copia de la declaración del Impuesto sobre Sociedades de ${r.fiscal_year}` })} (se presentó en plazo).` });
      mutations.push('base_return_unavailable');
      continue;
    }
    docs.push({
      type: 'resumen_declaracion_is', fiscal_year: r.fiscal_year, filed_on: filed(r.fiscal_year), period: `${r.fiscal_year}-01-01 a ${r.fiscal_year}-12-31`,
      base_imponible_minor: r.base_imponible, cuota_integra_minor: r.cuota_integra, deducciones_minor: r.deducciones,
      ...(navarra ? { cuota_efectiva_minor: r.cuota_efectiva } : {}),
      retenciones_e_ingresos_a_cuenta_minor: r.retenciones_ingresos_cuenta, pagos_fraccionados_realizados_minor: r.pagos_fraccionados,
      cuota_diferencial_minor: r.cuota_efectiva! - r.retenciones_ingresos_cuenta - r.pagos_fraccionados,
    });
  }
  if (imp.distractors) mutations.push('other_years_returns');
  const size = small
    ? { volume_of_operations_minor: M(1_000, 9_800), total_assets_minor: M(800, 9_500), average_headcount: mr.int(5, 45) }
    : { volume_of_operations_minor: M(11_000, 45_000), total_assets_minor: M(12_000, 40_000), average_headcount: mr.int(60, 240) };
  if (small) mutations.push('small_company_exempt');
  const policy = navarra
    ? [
        'Sociedad sujeta a la normativa foral navarra del Impuesto sobre Sociedades; no ha optado por la segunda modalidad del pago fraccionado.',
        'Todos los períodos impositivos han durado doce meses y las declaraciones se presentaron en plazo.',
        'Los importes se redondean al céntimo (la mitad hacia arriba).',
      ]
    : [
        `Datos de ${year - 1} (período impositivo anterior): volumen de operaciones ${(Number(size.volume_of_operations_minor) / 100).toFixed(2)} €, activo ${(Number(size.total_assets_minor) / 100).toFixed(2)} €, plantilla media ${size.average_headcount} personas. Realiza una explotación económica, no es sociedad patrimonial ni entidad de capital riesgo y ninguna empresa participa en su capital.`,
        'Todos los períodos impositivos han durado doce meses y las declaraciones se presentaron en plazo.',
        'Los importes se redondean al céntimo (la mitad hacia arriba).',
      ];
  const observation: Record<string, unknown> = {
    company: { ...companyBlock(profile), tax_period: 'Año natural' },
    policy,
    documents: numberDocs(mr, docs),
  };
  const hidden: CitInstalmentInput = { year, instalment: 1, returns, ...(navarra ? {} : { small_company: small }) };
  const prompt = [
    `Calcula el pago fraccionado del Impuesto sobre Sociedades de ${profile.name} que corresponde ingresar en octubre de ${year} según la normativa del territorio (0 si no corresponde ningún pago).`,
    answerContract(['cit_instalment_amount'], ` Usa period = ${year}-1P.`),
  ].join(' ');
  return { observation, hidden, prompt, as_of: `${ymd(year, 10, 2)}T10:00:00Z`, effective_law_date: ymd(year, 10, 1), tax_period: `${year}-1P`, mutations };
}

export const CIT_INSTALMENT: FamilySpec<CitInstalmentInput> = {
  generator: 'cit_instalment',
  code: 'CIT',
  task_family: 'F05',
  territories: ['ES-COMUN', 'ES-VI', 'ES-BI', 'ES-SS', 'ES-NA', 'ES-CN'],
  oracle: CIT_ORACLE,
  primary_dimension: 'tax',
  secondary_dimensions: ['normative_research'],
  risk: 'high',
  severity_codes: ['P1_TAX_MISSTATEMENT'],
  metrics: { cit_instalment_amount: 'Pago fraccionado del Impuesto sobre Sociedades a ingresar (modalidad art. 40.2 LIS; en los territorios forales, el pago único de octubre); period = YYYY-nP' },
  build: (rng, t, d) => (t === 'ES-COMUN' || t === 'ES-CN' ? build(rng, t, d) : buildForal(rng, t, d)),
  compute: citInstalment,
};
