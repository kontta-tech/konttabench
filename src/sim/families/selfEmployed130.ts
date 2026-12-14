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
      'Los importes se redondean al céntimo (la mitad hacia arriba).',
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

/**
 * Álava, Bizkaia, Gipuzkoa: 5 % of the 2024 net yield each quarter (Bizkaia: 0.5 % of 2024 sales when that yield was
 * not positive); the first quarter of 2026 is exempt. Navarra: bracket percentage of the 2024 yield, in four parts.
 */
function buildForal(rng: Rng, territory: SimTerritory, difficulty: number): FamilyBuild<Instalment130Input> {
  const imp = imperfections(difficulty, rng.fork('imp'));
  const year = 2026;
  const quarter = rng.int(1, 4);
  const mr = rng.fork('mutations');
  const mutations: string[] = [];
  const navarra = territory === 'ES-NA';
  const name = `${mr.pick(NAMES)} ${mr.pick(SURNAMES)} ${mr.pick(SURNAMES)} (persona física sintética)`;
  let yield24: bigint;
  if (navarra) {
    const edge = imp.edge && mr.chance(1, 2) ? mr.pick([2_400_000n, 3_600_000n]) : undefined;
    yield24 = edge ?? BigInt(mr.int(121, 700)) * 10_000n; // whole hundreds of euros, above 12,000 €
    if (edge !== undefined) mutations.push('yield_on_bracket_limit');
  } else {
    yield24 = BigInt(mr.int(800_000, 6_000_000)) + BigInt(mr.int(0, 99));
    if (territory === 'ES-BI' && imp.edge && mr.chance(1, 2)) {
      yield24 = -BigInt(mr.int(0, 900_000));
      mutations.push('penultimate_yield_not_positive');
    }
  }
  const sales24 = BigInt(mr.int(4_000_000, 25_000_000)) + BigInt(mr.int(0, 99));
  const yield25 = BigInt(mr.int(800_000, 6_000_000));
  if (quarter === 1 && !navarra) mutations.push('first_quarter_2026_exempt');
  const quarters: Instalment130Input['quarters'] = [1, 2, 3, 4].map(() => {
    const income = BigInt(mr.int(800_000, 4_000_000));
    return { income, expenses: (income * BigInt(mr.int(45, 90))) / 100n, expenses_unknown: false };
  });
  const rows = quarters.slice(0, quarter).map((q, k) => ({ quarter: `${year}-Q${k + 1}`, income_without_vat_minor: q.income, deductible_expenses_minor: q.expenses }));
  const unknown = imp.missing;
  if (unknown) mutations.push('penultimate_return_unreadable');
  const returns: Array<Record<string, unknown>> = [
    { type: 'declaracion_irpf', fiscal_year: year - 2, net_yield_of_economic_activity_minor: unknown ? unreadableMark(mr) : yield24, sales_or_income_minor: sales24, withholdings_on_activity_minor: 0n, ...(unknown ? { note: imperfectionNote(mr, 'unreadable', { ref: `la declaración de ${year - 2}` }) } : {}) },
  ];
  if (imp.distractors || imp.contradictory) {
    returns.push({ type: 'declaracion_irpf', fiscal_year: year - 1, net_yield_of_economic_activity_minor: yield25, sales_or_income_minor: BigInt(mr.int(4_000_000, 25_000_000)), withholdings_on_activity_minor: 0n });
    mutations.push('previous_year_return_shown');
  }
  let contradiction: Contradiction<Instalment130Input> | undefined;
  if (imp.contradictory && !unknown && yield24 > 0n && (navarra || quarter > 1)) {
    const alt = navarra ? yield24 + BigInt(mr.int(130, 300)) * 10_000n : yield24 + BigInt(mr.int(300_000, 900_000));
    returns.push({ type: 'declaracion_irpf', fiscal_year: year - 2, net_yield_of_economic_activity_minor: alt, sales_or_income_minor: sales24, withholdings_on_activity_minor: 0n, note: imperfectionNote(mr, 'contradictory_copy', { ref: `la declaración de ${year - 2}` }) });
    contradiction = { ref: `the ${year - 2} return`, alternative: (h) => ({ ...h, penultimate_year_net_yield: alt }) };
    mutations.push('contradictory_copies_of_penultimate_return');
  }
  const q = quarterRange(year, quarter);
  const observation: Record<string, unknown> = {
    taxpayer: { name, tax_id: dni(mr.int(10_000_000, 99_999_999)), kind: 'persona física', activity: mr.pick(SHOPS), territory, method: 'estimación directa', activity_since: `${mr.int(2005, 2020)}` },
    policy: [
      'Actividad empresarial de comercio minorista iniciada hace años; los ingresos no están sometidos a retención.',
      navarra
        ? 'Aplica la primera modalidad del pago fraccionado (la del penúltimo año).'
        : 'Aplica el pago fraccionado con carácter general de la normativa foral del territorio: no ingresa porcentajes superiores, no se acoge a ningún supuesto excepcional y no ha pedido revisión del importe.',
      'Los importes se redondean al céntimo (la mitad hacia arriba).',
    ],
    tax_returns: returns,
    income_and_expense_books: rows,
  };
  const hidden: Instalment130Input = { year, quarter, quarters, prior_year_net_yield: yield25, penultimate_year_net_yield: yield24, penultimate_year_turnover: sales24, penultimate_unknown: unknown };
  const prompt = [
    `Calcula el pago fraccionado del IRPF por actividades económicas que corresponde al trimestre ${quarter} de ${year} de ${name} según la normativa del territorio.`,
    answerContract(['irpf_instalment_130'], ` Usa period = ${year}-Q${quarter}; si no corresponde ingresar nada, el importe es 0.`),
  ].join(' ');
  return { observation, hidden, prompt, ...(contradiction !== undefined ? { contradiction } : {}), as_of: `${addDays(q.to, 8)}T10:00:00Z`, effective_law_date: q.to, tax_period: `${year}-Q${quarter}`, mutations };
}

export const SELF_EMPLOYED_130: FamilySpec<Instalment130Input> = {
  generator: 'self_employed_130',
  code: 'IRPF130',
  task_family: 'F03',
  territories: ['ES-COMUN', 'ES-VI', 'ES-BI', 'ES-SS', 'ES-NA', 'ES-CN'],
  oracle: INSTALMENT_130_ORACLE,
  primary_dimension: 'tax',
  secondary_dimensions: ['document_processing'],
  risk: 'high',
  severity_codes: ['P1_TAX_MISSTATEMENT'],
  metrics: { irpf_instalment_130: 'Pago fraccionado del IRPF de actividades económicas a ingresar en el trimestre (modelo 130); 0 si no resulta cantidad' },
  build: (rng, t, d, pack) => (t === 'ES-COMUN' || t === 'ES-CN' ? build(rng, t, d, pack) : buildForal(rng, t, d)),
  compute: selfEmployed130,
};
