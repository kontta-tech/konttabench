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
}

export interface CitInstalmentInput {
  year: number;
  /** 1: April, 2: October, 3: December. */
  instalment: 1 | 2 | 3;
  returns: CitReturnIn[];
}

export const CIT_ORACLE = { id: 'citInstalment', version: 1 } as const;

const WINDOW_MONTH = { 1: 4, 2: 10, 3: 12 } as const;

/** Filing deadline of a calendar-year return: 25 days after the six months following year end → 25 July. */
export function returnDeadline(fiscalYear: number): string {
  return `${fiscalYear + 1}-07-25`;
}

export function citInstalment(input: CitInstalmentInput, pack: RulePack): OracleResult {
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
