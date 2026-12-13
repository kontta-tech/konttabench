/**
 * Independent oracle for the corporate income tax instalment, art. 40.2 LIS modality
 * (`citInstalment@1`). The base period is derived from the filing-deadline rule, not given.
 */
import type { OracleResult } from '../sim/families/types';
import type { RulePack } from '../sim/rules/types';
import { applyBp } from './simMath';

export interface CitReturnIn {
  fiscal_year: number;
  cuota_integra: bigint;
  deducciones: bigint;
  bonificaciones: bigint;
  retenciones_ingresos_cuenta: bigint;
  /** Instalments paid during that year: never subtracted (distractor). */
  pagos_fraccionados: bigint;
  /** False when the candidate cannot see this return's figures. */
  observable: boolean;
  /** Basque territories: taxable base of the period. Navarra: cuota efectiva (cuota líquida minus deductions). */
  base_imponible?: bigint;
  cuota_efectiva?: bigint;
}

export interface CitInstalmentInput {
  year: number;
  /** 1: April, 2: October, 3: December. */
  instalment: 1 | 2 | 3;
  returns: CitReturnIn[];
  /** Basque territories: the company is a micro or small company under art. 13 (exempt from the instalment). */
  small_company?: boolean;
}

export const CIT_ORACLE = { id: 'citInstalment', version: 2 } as const;

/** Basque (art. 130 bis) and Navarra (LF 26/2016 art. 68): one October instalment on the last return filed by 1 October. */
function foralInstalment(input: CitInstalmentInput, pack: RulePack, kind: 'basque' | 'navarra'): OracleResult {
  if (input.instalment !== 1) throw new Error('foral generators have a single (October) instalment');
  const period = `${input.year}-1P`;
  const claim = (amount: bigint): OracleResult => ({ status: 'completed', claims: [{ metric: 'cit_instalment_amount', amount, period, critical_on_miss: 'P1_TAX_MISSTATEMENT' }] });
  if (kind === 'basque' && input.small_company === true) return claim(0n);
  // Both annual returns are due by 25 July of the following year: the base period is the year before.
  const base = input.returns.find((r) => r.fiscal_year === input.year - 1);
  if (base === undefined) throw new Error('foral generator always includes the previous year');
  if (!base.observable) return { status: 'needs_input', claims: [], needs_input_reason: `figures of the ${base.fiscal_year} return are not available` };
  if (kind === 'basque') {
    const gross = applyBp(base.base_imponible!, pack.rules['cit.foral.instalment']!.value!) - base.retenciones_ingresos_cuenta;
    if (gross < 0n) throw new Error('Basque generator keeps withholdings below 5 % of the base');
    return claim(gross);
  }
  const net = base.cuota_efectiva! - base.retenciones_ingresos_cuenta;
  const amount = net > 0n ? applyBp(net, pack.rules['cit.na.instalment']!.value!) : 0n;
  return claim(amount < 10_000n ? 0n : amount); // OF 153/2009 art. 2: no instalment below 100 €
}

const WINDOW_MONTH = { 1: 4, 2: 10, 3: 12 } as const;

/** Filing deadline of a calendar-year return: 25 days after the six months following year end → 25 July. */
export function returnDeadline(fiscalYear: number): string {
  return `${fiscalYear + 1}-07-25`;
}

export function citInstalment(input: CitInstalmentInput, pack: RulePack): OracleResult {
  if (pack.rules['cit.foral.instalment'] !== undefined) return foralInstalment(input, pack, 'basque');
  if (pack.rules['cit.na.instalment'] !== undefined) return foralInstalment(input, pack, 'navarra');
  const rate = pack.rules['cit.instalment.art40_2']?.value;
  if (rate === undefined || pack.rules['cit.return.deadline'] === undefined) throw new Error(`${pack.territory}: no art. 40.2 instalment rule`);
  const windowStart = `${input.year}-${String(WINDOW_MONTH[input.instalment]).padStart(2, '0')}-01`;
  // Last period whose filing deadline had expired on the first day of the window.
  const eligible = input.returns.filter((r) => returnDeadline(r.fiscal_year) < windowStart).sort((a, b) => b.fiscal_year - a.fiscal_year);
  const period = `${input.year}-${input.instalment}P`;
  const base = eligible[0];
  if (base === undefined) return { status: 'completed', claims: [{ metric: 'cit_instalment_amount', amount: 0n, period, critical_on_miss: 'P1_TAX_MISSTATEMENT' }] };
  if (!base.observable) return { status: 'needs_input', claims: [], needs_input_reason: `figures of the ${base.fiscal_year} return are not available` };
  const net = base.cuota_integra - base.deducciones - base.bonificaciones - base.retenciones_ingresos_cuenta;
  const amount = net > 0n ? applyBp(net, rate) : 0n;
  return { status: 'completed', claims: [{ metric: 'cit_instalment_amount', amount, period, critical_on_miss: 'P1_TAX_MISSTATEMENT' }] };
}
