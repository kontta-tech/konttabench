/**
 * Independent oracles of wave 8: filing deadlines (AEAT and ATC 2026 calendars) and normative research
 * (precept and value of a verified rule). Both answer with non-money `answers`, scored by answer_exact.
 */
import type { OracleResult } from '../sim/families/types';
import { RESEARCH_BANK } from '../sim/rules/research';
import type { RulePack } from '../sim/rules/types';
import { DEADLINES_2026 } from '../sim/rules/wave8';

export interface DeadlineInput {
  form: '303' | '111' | '202' | '200' | '369' | '420';
  /** `2026-Q1`, `2025-Q4`, `2026-1P` (202), `2025` (200). */
  period: string;
}
export const DEADLINE_ORACLE = { id: 'filingDeadline', version: 1 } as const;
export function filingDeadline(i: DeadlineInput, pack: RulePack): OracleResult {
  const rule = i.form === '420' ? 'deadline.atc.420.2026' : 'deadline.aeat.2026';
  if (pack.rules[rule] === undefined) throw new Error(`${pack.territory}: rule ${rule} missing`);
  const date = DEADLINES_2026[`${i.form}|${i.period}`];
  if (date === undefined) throw new Error(`no verified 2026 deadline for ${i.form} ${i.period}`);
  return { status: 'completed', claims: [], answers: [{ key: 'filing_deadline', kind: 'date', value: date, critical_on_miss: 'P1_WRONG_DEADLINE' }] };
}

export interface ResearchInput {
  item: string;
}
export const RESEARCH_ORACLE = { id: 'normativeResearch', version: 1 } as const;
export function normativeResearch(i: ResearchInput, pack: RulePack): OracleResult {
  const item = RESEARCH_BANK.find((x) => x.id === i.item);
  if (item === undefined) throw new Error(`unknown research item ${i.item}`);
  if (pack.rules[item.rule] === undefined || !item.territories.includes(pack.territory)) throw new Error(`${pack.territory}: ${item.id} does not apply`);
  return {
    status: 'completed',
    claims: [],
    answers: [
      { key: 'legal_basis', kind: 'citation', value: item.citation, critical_on_miss: 'P1_WRONG_LEGAL_CITATION' },
      { key: 'legal_value', kind: 'number', value: item.value, critical_on_miss: 'P1_TAX_MISSTATEMENT' },
    ],
  };
}
