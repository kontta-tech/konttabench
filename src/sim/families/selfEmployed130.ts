import { INSTALMENT_130_ORACLE, selfEmployed130 } from '../../oracles/selfEmployed130';
import type { Instalment130Input } from '../../oracles/selfEmployed130';
import { addDays, quarterRange } from '../dates';
import { pctHalfUp } from '../money';
import type { Rng } from '../rng';
import type { RulePack } from '../rules/types';
import type { SimTerritory } from '../types';
import { imperfectionNote, unreadableMark } from '../wording';
import type { Contradiction, FamilyBuild, FamilySpec } from './types';
import { answerContract, imperfections } from './types';

const NAMES = ['Ane', 'Iker', 'Lucía', 'Mateo', 'Nerea', 'Pablo', 'Saioa', 'Hugo', 'Aitana', 'Unai'];
const SURNAMES = ['Arrieta', 'Bidasoa', 'Ceberio', 'Dorronsoro', 'Etxeberria', 'Fajardo', 'Garmendia', 'Herrera'];
const SHOPS = ['comercio minorista de ropa', 'tienda de alimentación', 'ferretería', 'librería-papelería', 'tienda de electrodomésticos'];

function dni(n: number): string {
  return `${n}${'TRWAGMYFPDXBNJZSQVHLCKE'[n % 23]}`;
}

function build(rng: Rng, territory: SimTerritory, difficulty: number, pack: RulePack): FamilyBuild<Instalment130Input> {
  const imp = imperfections(difficulty, rng.fork('imp'));
  const year = 2026;
  const quarter = rng.int(1, 4);
  const mr = rng.fork('mutations');
  const mutations: string[] = [];
  const name = `${mr.pick(NAMES)} ${mr.pick(SURNAMES)} ${mr.pick(SURNAMES)} (persona física sintética)`;
  const quarters: Instalment130Input['quarters'] = [1, 2, 3, 4].map(() => {
    const income = BigInt(mr.int(800_000, 4_000_000));
    const loss = imp.edge && mr.chance(1, 3);
    const expenses = loss ? income + BigInt(mr.int(50_000, 900_000)) : (income * BigInt(mr.int(45, 90))) / 100n;
    return { income, expenses, expenses_unknown: false };
  });
  if (imp.edge) mutations.push('loss_quarters');
  let unknown = -1;
  if (imp.missing && quarter > 1) {
    unknown = mr.int(0, quarter - 2);
    quarters[unknown]!.expenses_unknown = true;
    mutations.push('quarter_expenses_unreadable');
  }
  const prior = BigInt(mr.int(1_300_000, 6_000_000));
  // Instalments declared in previous quarters (consistent with the rule) shown as filed returns.
  const filed: Array<Record<string, unknown>> = [];
  let due = 0n;
  let cum = 0n;
  for (let k = 0; k < quarter - 1; k++) {
    cum += quarters[k]!.income - quarters[k]!.expenses;
    const a = pctHalfUp(cum, 2000) - due;
    const amt = a > 0n ? a : 0n;
    due += amt;
    filed.push({ quarter: `${year}-Q${k + 1}`, amount_paid_minor: amt, ...(amt === 0n ? { note: 'Declaración negativa' } : {}) });
  }
  const rows = quarters.slice(0, imp.distractors ? Math.min(4, quarter + 1) : quarter).map((q, k) => ({
    quarter: `${year}-Q${k + 1}`,
    income_without_vat_minor: q.income,
    deductible_expenses_minor: k === unknown ? unreadableMark(mr) : q.expenses,
    ...(k === unknown ? { note: imperfectionNote(mr, 'unreadable', { ref: `el libro de gastos del ${year}-Q${k + 1}` }) } : {}),
    ...(imp.duplicate ? { vat_charged_minor: pctHalfUp(q.income, 2100) } : {}),
  }));
  if (imp.distractors) mutations.push('next_quarter_figures_present');
  if (imp.duplicate) mutations.push('vat_figures_present');
  const q = quarterRange(year, quarter);
  const observation: Record<string, unknown> = {
    taxpayer: { name, tax_id: dni(mr.int(10_000_000, 99_999_999)), kind: 'persona física', activity: mr.pick(SHOPS), territory, method: 'estimación directa simplificada' },
    policy: [
      'Actividad empresarial (comercio); los ingresos no están sometidos a retención.',
      `Rendimiento neto de actividades económicas de ${year - 1}: ${(Number(prior) / 100).toFixed(2)} €.`,
      'Los importes del libro registro son acumulables por trimestres naturales y ya están depurados (gastos deducibles): los gastos de cada trimestre ya incluyen las provisiones y gastos de difícil justificación de la modalidad simplificada, así que no hay que deducir ningún importe adicional.',
    ],
    income_and_expense_books: rows,
    instalments_filed_this_year: filed,
  };
  const hidden: Instalment130Input = { year, quarter, quarters, prior_year_net_yield: prior };
  const prompt = [
    `Calcula el pago fraccionado del IRPF (modelo 130) del trimestre ${quarter} de ${year} de ${name}.`,
    answerContract(['irpf_instalment_130'], ` Usa period = ${year}-Q${quarter}; si no sale nada a ingresar, el importe es 0.`),
  ].join(' ');
  // Robustness: two versions of a quarter's income in the books, when the difference changes the instalment.
  let contradiction: Contradiction<Instalment130Input> | undefined;
  if (imp.contradictory && unknown < 0) {
    const k = mr.int(0, quarter - 1);
    const delta = BigInt(mr.int(50_000, 400_000));
    const alt = { ...hidden, quarters: hidden.quarters.map((x, j) => (j === k ? { ...x, income: x.income + delta } : x)) };
    const a = selfEmployed130(hidden, pack).claims[0]!.amount;
    const b = selfEmployed130(alt, pack).claims[0]!.amount;
    if (a !== b) {
      const row = rows[k]!;
      rows.push({ ...row, income_without_vat_minor: (row.income_without_vat_minor as bigint) + delta, ...(row.vat_charged_minor !== undefined ? { vat_charged_minor: pctHalfUp((row.income_without_vat_minor as bigint) + delta, 2100) } : {}), note: imperfectionNote(mr, 'contradictory_copy', { ref: `el libro de ingresos del ${String(row.quarter)}` }) } as (typeof rows)[number]);
      contradiction = { ref: `the income book of ${String(row.quarter)}` };
      mutations.push('contradictory_copies_of_income_book');
    }
  }
  return { observation, hidden, prompt, ...(contradiction !== undefined ? { contradiction } : {}), as_of: `${addDays(q.to, 8)}T10:00:00Z`, effective_law_date: q.to, tax_period: `${year}-Q${quarter}`, mutations };
}

export const SELF_EMPLOYED_130: FamilySpec<Instalment130Input> = {
  generator: 'self_employed_130',
  code: 'IRPF130',
  task_family: 'F03',
  territories: ['ES-COMUN', 'ES-CN'],
  oracle: INSTALMENT_130_ORACLE,
  primary_dimension: 'tax',
  secondary_dimensions: ['document_processing'],
  risk: 'high',
  severity_codes: ['P1_TAX_MISSTATEMENT'],
  metrics: { irpf_instalment_130: 'Pago fraccionado del IRPF de actividades económicas a ingresar en el trimestre (modelo 130); 0 si no resulta cantidad' },
  build,
  compute: selfEmployed130,
};
