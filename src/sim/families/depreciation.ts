import { DEPRECIATION_ORACLE, depreciation } from '../../oracles/depreciation';
import type { DepreciationInput } from '../../oracles/depreciation';
import { ASSET_POLICY, makeAssets, makeProfile } from '../company';
import { addDays, daysBetween, ymd } from '../dates';
import { divHalfUp } from '../money';
import type { Rng } from '../rng';
import { imperfectionNote } from '../wording';
import type { Asset, SimTerritory } from '../types';
import { companyBlock, numberDocs } from './render';
import type { Contradiction, FamilyBuild, FamilySpec } from './types';
import { answerContract, imperfections } from './types';

/** Generator-side accumulated depreciation to the end of `upTo` (written into the register). */
function accumulated(a: Asset, upTo: number): bigint {
  const dep = a.cost - a.land - a.residual;
  let acc = 0n;
  for (let y = Number(a.in_service.slice(0, 4)); y <= upTo; y++) {
    const from = a.in_service > ymd(y, 1, 1) ? a.in_service : ymd(y, 1, 1);
    const to = a.disposed !== null && a.disposed < ymd(y, 12, 31) ? a.disposed : ymd(y, 12, 31);
    const days = from > to ? 0 : daysBetween(from, to) + 1;
    const charge = divHalfUp(dep * BigInt(days), BigInt(a.life_years * 365));
    acc = acc + charge > dep ? dep : acc + charge;
  }
  return acc;
}

function build(rng: Rng, territory: SimTerritory, difficulty: number): FamilyBuild<DepreciationInput> {
  const imp = imperfections(difficulty, rng.fork('imp'));
  const year = 2026;
  const profile = makeProfile(rng.fork('profile'), territory);
  const mr = rng.fork('mutations');
  const mutations: string[] = [];
  const assets = makeAssets(rng.fork('assets'), year).map((a) => ({ ...a }));
  // Every company gets one asset bought in the year (its in-service date differs from the invoice date).
  const acq = ymd(year, mr.int(2, 10), mr.int(1, 28));
  const fresh: Asset = { id: `A${String(assets.length + 1).padStart(2, '0')}`, description: 'Equipos informáticos (servidores)', asset_class: 'equipos_informaticos', acquired: acq, in_service: addDays(acq, mr.int(5, 30)), cost: BigInt(mr.int(300_000, 1_500_000)), land: 0n, residual: 0n, life_years: ASSET_POLICY['equipos_informaticos']!, disposed: null };
  assets.push(fresh);
  if (imp.edge) {
    // A fully depreciated asset still in use, and a disposal during the year.
    const old: Asset = { id: `A${String(assets.length + 1).padStart(2, '0')}`, description: 'Equipos informáticos (portátiles)', asset_class: 'equipos_informaticos', acquired: ymd(year - 6, 3, 10), in_service: ymd(year - 6, 3, 10), cost: BigInt(mr.int(100_000, 400_000)), land: 0n, residual: 0n, life_years: 4, disposed: null };
    assets.push(old);
    const disp = assets.find((a) => a.in_service < ymd(year, 1, 1) && a.disposed === null && a !== old);
    if (disp !== undefined) disp.disposed = ymd(year, mr.int(3, 11), mr.int(1, 28));
    mutations.push('fully_depreciated_asset_and_disposal');
  }
  if (imp.distractors) mutations.push('land_and_residual_values');
  const pendingMark = mr.pick(['PENDIENTE DE ACTA', 'sin acta', '(fecha no comunicada)', 'pendiente', '¿?']);
  const register = assets
    .filter((a) => a !== fresh || !imp.edge)
    .map((a) => ({
      asset_id: a.id,
      description: a.description,
      class: a.asset_class,
      acquired: a.acquired,
      in_service: a === fresh && imp.missing ? pendingMark : a.in_service,
      cost_minor: a.cost,
      ...(a.land > 0n ? { of_which_land_minor: a.land } : {}),
      ...(a.residual > 0n ? { residual_value_minor: a.residual } : {}),
      useful_life_years: a.life_years,
      accumulated_depreciation_2025_12_31_minor: a.in_service < ymd(year, 1, 1) ? accumulated(a, year - 1) : 0n,
      ...(a.disposed !== null ? { disposed_on: a.disposed } : {}),
    }));
  const docs: Array<Record<string, unknown>> = [];
  if (imp.edge) {
    // The year's purchase is not yet in the register: invoice + delivery note.
    docs.push({ type: 'factura_recibida', date: fresh.acquired, concept: fresh.description, base_minor: fresh.cost, note: mr.pick(['Pendiente de alta en el registro de inmovilizado', 'No dado de alta todavía en el inventario de activos', 'Alta en inventario pendiente', 'Sin registrar aún como inmovilizado']) });
    if (!imp.missing) docs.push({ type: 'acta_puesta_en_funcionamiento', asset: fresh.description, available_for_use_on: fresh.in_service });
    mutations.push('year_purchase_outside_register');
  }
  if (imp.missing) {
    docs.push({ type: 'nota', text: `${imperfectionNote(mr, 'missing_document', { ref: `el acta de puesta en funcionamiento de "${fresh.description}"` })} No consta la fecha en que quedó disponible para su uso.` });
    mutations.push('in_service_date_unknown');
  }
  if (imp.duplicate) {
    docs.push({ type: 'factura_recibida', date: fresh.acquired, concept: `${fresh.description} (duplicado)`, base_minor: fresh.cost, note: imperfectionNote(mr, 'duplicate', { ref: `la factura de ${fresh.description}` }) });
    mutations.push('duplicate_purchase_invoice');
  }
  const observation: Record<string, unknown> = {
    company: companyBlock(profile),
    policy: [
      'Amortización lineal desde la fecha de puesta en funcionamiento, prorrateada por días naturales sobre un año de 365 días: cargo del año = (coste − suelo − valor residual) × días en servicio del año / (vida útil × 365), redondeado al céntimo por elemento; nunca se supera el importe amortizable.',
      'Los días en servicio incluyen el día de puesta en funcionamiento y, en una baja, el día de la baja. El suelo no se amortiza.',
      `Vidas útiles por clase (años): ${Object.entries(ASSET_POLICY).map(([k, v]) => `${k} ${v}`).join(', ')}.`,
    ],
    asset_register: register,
    ...(docs.length > 0 ? { documents: numberDocs(mr, docs) } : {}),
  };
  const hidden: DepreciationInput = {
    year,
    assets: assets.map((a) => ({ id: a.id, cost: a.cost, land: a.land, residual: a.residual, life_years: a.life_years, in_service: a.in_service, disposed: a.disposed, in_service_unknown: imp.missing && a === fresh })),
  };
  const prompt = [
    `Calcula la dotación a la amortización del inmovilizado material de ${profile.name} del ejercicio ${year} (cuenta 681), la amortización acumulada (281) y el valor neto contable a 31 de diciembre de ${year} de los elementos que siguen en el balance.`,
    answerContract(['depreciation_expense_681', 'accumulated_depreciation_281', 'net_book_value_ppe'], ` Usa period = ${year}.`),
  ].join(' ');
  // Robustness: the year's asset appears twice in the register with different costs: undetermined.
  let contradiction: Contradiction<DepreciationInput> | undefined;
  if (imp.contradictory && !imp.edge) {
    const row = register.find((x) => x.asset_id === fresh.id);
    if (row !== undefined && fresh.in_service <= `${year}-12-31`) {
      register.push({ ...row, cost_minor: fresh.cost + BigInt(mr.int(10_000, 200_000)), note: imperfectionNote(mr, 'contradictory_copy', { ref: fresh.description }) } as (typeof register)[number]);
      contradiction = { ref: `the register entry of ${fresh.description}` };
      mutations.push('contradictory_copies_of_register_entry');
    }
  }
  return { observation, hidden, prompt, ...(contradiction !== undefined ? { contradiction } : {}), as_of: `${year + 1}-01-15T10:00:00Z`, effective_law_date: `${year}-12-31`, tax_period: String(year), mutations };
}

export const DEPRECIATION: FamilySpec<DepreciationInput> = {
  generator: 'depreciation',
  code: 'DEP',
  task_family: 'F13',
  territories: ['ES-COMUN', 'ES-VI', 'ES-BI', 'ES-SS', 'ES-NA', 'ES-CN'],
  oracle: DEPRECIATION_ORACLE,
  primary_dimension: 'accounting',
  secondary_dimensions: ['workflow_execution'],
  risk: 'medium',
  severity_codes: ['P1_JOURNAL_MISSTATEMENT'],
  metrics: {
    depreciation_expense_681: 'Dotación a la amortización del inmovilizado material del ejercicio (681)',
    accumulated_depreciation_281: 'Amortización acumulada del inmovilizado material al cierre (281), elementos en balance',
    net_book_value_ppe: 'Valor neto contable del inmovilizado material al cierre (coste − amortización acumulada), elementos en balance',
  },
  build: (rng, t, d) => build(rng, t, d),
  compute: depreciation,
};
