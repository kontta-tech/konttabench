/**
 * What a rendered document says, independent of how it is drawn: a list of blocks built from the fixture
 * record (every leaf, at any depth, becomes a field or a table cell), and the list of facts a reader must
 * be able to find on the rendering. The fidelity tests rebuild the facts from the source data and look
 * for each one in the text extracted from the PDF, the cells of the XLSX or the text drawn on the image.
 */
import type { FormatContext, Leaf } from './format';
import { formatLeaf, labelFor } from './format';
import type { DocItem, Node, Rec, TableSection } from './model';
import { isLeaf, isRec } from './model';

export interface Field {
  key: string;
  label: string;
  text: string;
  value: Leaf;
}

export type Block =
  | { kind: 'field'; field: Field }
  | { kind: 'group'; key: string; label: string; fields: Field[] }
  | { kind: 'table'; key: string; label: string; columns: Array<{ key: string; label: string; money: boolean }>; rows: string[][]; values: Leaf[][] };

function ctxOf(r: Rec, parent: FormatContext): FormatContext {
  return typeof r.currency === 'string' ? { foreignCurrency: r.currency } : parent;
}

function field(key: string, value: Leaf, ctx: FormatContext, prefix = ''): Field {
  return { key, label: `${prefix}${labelFor(key)}`, text: formatLeaf(key, value, ctx), value };
}

/** Flattens a record into fields with dotted labels (used for nested values inside groups and cells). */
function flatFields(key: string, v: Node, ctx: FormatContext, prefix: string, out: Field[]): void {
  if (isLeaf(v)) {
    out.push(field(key, v, ctx, prefix));
    return;
  }
  if (Array.isArray(v)) {
    v.forEach((x, i) => flatFields(key, x, ctx, `${prefix}${labelFor(key)} ${i + 1} · `, out));
    return;
  }
  const c = ctxOf(v, ctx);
  for (const [k, x] of Object.entries(v)) flatFields(k, x, c, isLeaf(x) ? prefix : `${prefix}${labelFor(k)} · `, out);
}

export function blocksOf(record: Rec, skip: ReadonlySet<string> = new Set(['type'])): Block[] {
  const ctx = ctxOf(record, {});
  const blocks: Block[] = [];
  for (const [k, v] of Object.entries(record)) {
    if (skip.has(k)) continue;
    if (isLeaf(v)) {
      blocks.push({ kind: 'field', field: field(k, v, ctx) });
    } else if (Array.isArray(v) && v.length > 0 && v.every(isRec) && v.every((r) => Object.values(r).every(isLeaf))) {
      const rows = v as Array<Record<string, Leaf>>;
      const cols: string[] = [];
      for (const r of rows) for (const c of Object.keys(r)) if (!cols.includes(c)) cols.push(c);
      blocks.push({
        kind: 'table',
        key: k,
        label: labelFor(k),
        columns: cols.map((c) => ({ key: c, label: labelFor(c), money: c.endsWith('_minor') })),
        rows: rows.map((r) => cols.map((c) => (r[c] === undefined ? '' : formatLeaf(c, r[c]!, ctxOf(r, ctx))))),
        values: rows.map((r) => cols.map((c) => r[c] ?? '')),
      });
    } else if (Array.isArray(v) && v.every(isLeaf)) {
      blocks.push({ kind: 'field', field: { key: k, label: labelFor(k), text: v.map((x) => formatLeaf(k, x, ctx)).join(', '), value: v.map(String).join(', ') } });
    } else {
      const fields: Field[] = [];
      if (isRec(v)) {
        const c = ctxOf(v, ctx);
        for (const [kk, x] of Object.entries(v)) flatFields(kk, x, c, '', fields);
      } else flatFields(k, v, ctx, '', fields);
      blocks.push({ kind: 'group', key: k, label: labelFor(k), fields });
    }
  }
  return blocks;
}

/** Facts a reader must find on a rendering of these blocks (whitespace is ignored when matching). */
export function factsOf(blocks: readonly Block[]): string[] {
  const out: string[] = [];
  for (const b of blocks) {
    if (b.kind === 'field') out.push(`${b.field.label}: ${b.field.text}`);
    else if (b.kind === 'group') {
      out.push(b.label);
      for (const f of b.fields) out.push(`${f.label}: ${f.text}`);
    } else {
      out.push(b.label);
      for (const c of b.columns) out.push(c.label);
      for (const r of b.rows) for (const cell of r) if (cell !== '') out.push(cell);
    }
  }
  return out;
}

export function docBlocks(d: DocItem): Block[] {
  return blocksOf(d.record);
}

/** Spanish titles of the table sections the simulator writes; any other section is humanised. */
const TABLE_TITLES: Readonly<Record<string, string>> = {
  bank_statement: 'Extracto bancario',
  bank_movements: 'Movimientos bancarios',
  payroll_summaries: 'Resumen de nóminas',
  sales_register: 'Libro registro de facturas expedidas',
  purchases_register: 'Libro registro de facturas recibidas',
  loan_schedule: 'Cuadro de amortización del préstamo',
  asset_register: 'Registro de inmovilizado',
  unpaid_invoices: 'Facturas impagadas',
  expense_ledger_extract: 'Extracto del mayor de gastos',
  open_receivables: 'Saldos abiertos de clientes',
  open_payables: 'Saldos abiertos de proveedores',
  receivables_aging: 'Antigüedad de saldos de clientes',
  payables_aging: 'Antigüedad de saldos de proveedores',
  movements: 'Movimientos de existencias',
};

export function tableTitle(t: TableSection): string {
  return TABLE_TITLES[t.section] ?? labelFor(t.section);
}

export function tableHeaderFields(t: TableSection): Field[] {
  return t.header.map(([k, v]) => field(k, v, {}));
}

export function tableColumns(t: TableSection): Array<{ key: string; label: string; money: boolean }> {
  return t.columns.map((c) => ({ key: c, label: labelFor(c), money: c.endsWith('_minor') }));
}

export function tableCells(t: TableSection): string[][] {
  return t.rows.map((r) => t.columns.map((c) => (r[c] === undefined ? '' : formatLeaf(c, r[c]!, typeof r.currency === 'string' ? { foreignCurrency: r.currency } : {}))));
}

/** Facts of a table section: title, header fields, column labels, every non-empty cell. */
export function tableFacts(t: TableSection): string[] {
  return [tableTitle(t), ...tableHeaderFields(t).map((f) => `${f.label}: ${f.text}`), ...tableColumns(t).map((c) => c.label), ...tableCells(t).flat().filter((c) => c !== '')];
}
