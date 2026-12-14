import { WITHHOLDING_ANNUAL_ORACLE, withholdingAnnual } from '../../oracles/withholdingAnnual';
import type { WithholdingAnnualInput } from '../../oracles/withholdingAnnual';
import { generateCompanyYear } from '../company';
import { addDays, ymd } from '../dates';
import type { Rng } from '../rng';
import type { RulePack } from '../rules/types';
import type { PayrollMonth, SimTerritory } from '../types';
import { imperfectionNote } from '../wording';
import { companyBlock, invoiceDoc, numberDocs } from './render';
import type { FamilyBuild, FamilySpec } from './types';
import { answerContract, imperfections } from './types';

const MONTHS = ['diciembre 2025', 'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

function build(rng: Rng, territory: SimTerritory, difficulty: number, pack: RulePack): FamilyBuild<WithholdingAnnualInput> {
  const imp = imperfections(difficulty, rng.fork('imp'));
  const year = 2026;
  const world = generateCompanyYear(rng.fork('world'), territory, pack, { professionals: true, rent: true });
  const mr = rng.fork('mutations');
  const mutations: string[] = [];
  let payroll: PayrollMonth[] = world.payroll.map((p) => ({ ...p }));
  if (imp.edge) {
    const day = mr.int(1, 5);
    payroll = payroll.map((p) => ({ ...p, paid_date: p.month === 12 ? ymd(year + 1, 1, day) : ymd(year, p.month + 1, day) }));
    mutations.push('salaries_paid_next_month');
  }
  const nextMonth = payroll[0]!.paid_date.slice(5, 7) !== '01';
  // Audit CC-6: the December 2025 summary takes every figure from one December payroll (not January's).
  const dec25: PayrollMonth = { ...payroll[11]!, month: 0, paid_date: nextMonth ? payroll[0]!.paid_date.replace(/^2026-02/, '2026-01') : '2025-12-31', ss_paid_date: '2026-01-31' };
  const all = [dec25, ...payroll];
  const invoices = world.invoices.filter((i) => i.withholding !== undefined);
  const asOf = ymd(year + 1, 1, 12);
  let gap: { from: string; to: string } | undefined;
  let hidden_id: string | undefined;
  if (imp.missing) {
    gap = { from: ymd(year, 12, 10), to: ymd(year, 12, 31) };
    const t = invoices.find((i) => i.withholding!.kind === 'professional' && i.date >= ymd(year, 11, 1));
    if (t !== undefined) {
      t.paid_date = addDays(gap.from, mr.int(0, 21));
      hidden_id = t.id;
      mutations.push('bank_statement_gap_hides_a_payment');
    } else gap = undefined;
  }
  const seen = (d: string | null) => d !== null && d >= ymd(year, 1, 1) && d <= asOf && (gap === undefined || d < gap.from || d > gap.to);
  const bank: Array<{ date: string; concept: string; amount_minor: bigint }> = [];
  for (const p of all) if (seen(p.paid_date)) bank.push({ date: p.paid_date, concept: `NOMINAS ${MONTHS[p.month]!.toUpperCase()}`, amount_minor: -p.net });
  for (const i of invoices) {
    if (!seen(i.paid_date)) continue;
    const party = world.parties.find((x) => x.id === i.party_id)!;
    bank.push({ date: i.paid_date!, concept: `TRANSF. ${party.name.toUpperCase()} FRA ${i.number}`, amount_minor: -(i.lines.reduce((s, l) => s + l.base + l.tax, 0n) - i.withholding!.amount) });
  }
  bank.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.concept.localeCompare(b.concept)));
  const docs = invoices.map((i) => invoiceDoc('', i, world.parties, { taxName: territory === 'ES-CN' ? 'IGIC' : 'IVA' }));
  if (imp.duplicate && invoices.length > 0) {
    docs.push(invoiceDoc('', mr.pick(invoices), world.parties, { taxName: territory === 'ES-CN' ? 'IGIC' : 'IVA' }));
    mutations.push('duplicate_invoice');
  }
  const observation: Record<string, unknown> = {
    company: companyBlock(world.profile),
    policy: ['Declaraciones trimestrales de retenciones presentadas; ahora toca el resumen anual del año.'],
    documents: numberDocs(mr, docs),
    payroll_summaries: all.map((p) => ({ month: MONTHS[p.month], gross_minor: p.gross, irpf_withheld_minor: p.irpf, net_minor: p.net })),
    bank_statement: { from: ymd(year, 1, 1), to: asOf, ...(gap !== undefined ? { missing_pages: imperfectionNote(mr, 'statement_gap', { from: gap.from, to: gap.to }) } : {}), movements: bank },
  };
  const hidden: WithholdingAnnualInput = {
    year,
    payroll: all.map((p) => ({ month: p.month, gross: p.gross, irpf: p.irpf, paid_date: p.paid_date, payment_unobservable: false })),
    invoices: invoices.map((i) => ({ id: i.id, kind: i.withholding!.kind, base: i.lines.reduce((s, l) => s + l.base, 0n), rate_bp: i.withholding!.rate_bp, paid_date: i.paid_date, payment_unobservable: i.id === hidden_id })),
  };
  const prompt = [
    // Audit CC-7: payment year, not accrual year.
    `Prepara el resumen anual de retenciones de ${year} de ${world.profile.name}: para rendimientos del trabajo, actividades profesionales y alquileres, la base (rentas íntegras satisfechas) y las retenciones practicadas sobre las rentas pagadas en ${year} (la obligación de retener nace con el pago${territory === 'ES-COMUN' || territory === 'ES-CN' ? ', art. 78.1 RIRPF' : ''}; el resumen anual cuadra con las cuatro autoliquidaciones trimestrales).`,
    answerContract(['wht_employment_base', 'wht_employment_amount', 'wht_professional_base', 'wht_professional_amount', 'wht_rent_base', 'wht_rent_amount'], ` Usa period = ${year}.`),
  ].join(' ');
  return { observation, hidden, prompt, as_of: `${asOf}T10:00:00Z`, effective_law_date: `${year}-12-31`, tax_period: String(year), mutations };
}

export const WITHHOLDING_ANNUAL: FamilySpec<WithholdingAnnualInput> = {
  generator: 'withholding_annual',
  code: 'WHA',
  task_family: 'F06',
  territories: ['ES-COMUN', 'ES-VI', 'ES-BI', 'ES-SS', 'ES-NA', 'ES-CN'],
  oracle: WITHHOLDING_ANNUAL_ORACLE,
  primary_dimension: 'tax',
  secondary_dimensions: ['bank_reconciliation'],
  risk: 'high',
  severity_codes: ['P1_TAX_MISSTATEMENT'],
  metrics: {},
  build,
  compute: withholdingAnnual,
};
