/**
 * Character-grid layouts for the raster renderer: a narrow till receipt (30 columns, thermal look) for
 * short documents, and a page (64 columns) for invoices, contracts and statements. Text is written line
 * after line; a long field wraps onto the following lines, so every fact stays contiguous in the drawn text.
 */
import type { Block, Field } from './content';
import { blocksOf } from './content';
import { titleFor } from './format';
import type { DocItem } from './model';
import type { GridLayout, LayoutOp } from './raster';

class Grid {
  readonly ops: LayoutOp[] = [];
  row = 0;
  readonly cols: number;
  constructor(cols: number) {
    this.cols = cols;
  }
  text(s: string, o: { bold?: boolean; align?: 'left' | 'center' | 'right'; indent?: number } = {}): void {
    const indent = o.indent ?? 0;
    for (const line of wrap(s, this.cols - indent)) {
      const col = o.align === 'center' ? Math.max(0, Math.floor((this.cols - line.length) / 2)) : o.align === 'right' ? Math.max(0, this.cols - line.length) : indent;
      this.ops.push({ kind: 'text', row: this.row, col, text: line, ...(o.bold ? { bold: true } : {}) });
      this.row++;
    }
  }
  rule(): void {
    this.ops.push({ kind: 'rule', row: this.row, col0: 0, col1: this.cols });
    this.row++;
  }
  blank(): void {
    this.row++;
  }
  /**
   * «Label: value» on one line, else the label then the value indented. On a receipt the value sits flush
   * right; on a page it starts a short way after the label (a long gap across a tilted photo is hard to follow).
   */
  field(f: Field): void {
    const lab = `${f.label}:`;
    const at = this.cols <= 32 ? this.cols - f.text.length : Math.max(lab.length + 2, 22);
    if (lab.length + 1 + f.text.length <= this.cols && at + f.text.length <= this.cols) {
      this.ops.push({ kind: 'text', row: this.row, col: 0, text: lab, bold: true });
      this.ops.push({ kind: 'text', row: this.row, col: at, text: f.text });
      this.row++;
      return;
    }
    this.text(lab, { bold: true });
    this.text(f.text, { indent: 2 });
  }
  layout(): GridLayout {
    return { cols: this.cols, rows: this.row + 1, ops: this.ops };
  }
}

/** Greedy word wrap on a character grid; a word longer than the line is cut. */
export function wrap(s: string, width: number): string[] {
  const out: string[] = [];
  let cur = '';
  for (const w0 of s.split(/ +/)) {
    let w = w0;
    if (cur !== '' && cur.length + 1 + w.length <= width) {
      cur = `${cur} ${w}`;
      continue;
    }
    if (cur !== '') out.push(cur);
    cur = '';
    while (w.length > width) {
      out.push(w.slice(0, width));
      w = w.slice(width);
    }
    cur = w;
  }
  if (cur !== '' || out.length === 0) out.push(cur);
  return out;
}

/**
 * Column widths for a grid table: every column at its natural width, or, when that is too wide, the widest
 * text column wraps inside the space left. Returns undefined when even that does not fit.
 */
export function gridPlan(labels: readonly string[], rows: readonly string[][], money: readonly boolean[], width: number, gap: number, minWrap: number): { widths: number[]; wrapCol: number | null } | undefined {
  const natural = labels.map((l, j) => Math.max(l.length, ...rows.map((r) => (r[j] ?? '').length)));
  const total = natural.reduce((a, w) => a + w, 0) + gap * (labels.length - 1);
  if (total <= width) return { widths: natural, wrapCol: null };
  let wrapCol = -1;
  natural.forEach((w, j) => {
    if (!money[j] && (wrapCol < 0 || w > natural[wrapCol]!)) wrapCol = j;
  });
  if (wrapCol < 0) return undefined;
  const room = width - (total - natural[wrapCol]!);
  if (room < Math.max(minWrap, labels[wrapCol]!.length)) return undefined;
  return { widths: natural.map((w, j) => (j === wrapCol ? room : w)), wrapCol };
}

function tableRows(g: Grid, b: Extract<Block, { kind: 'table' }>, grid: boolean): void {
  g.text(b.label, { bold: true });
  const plan = grid ? gridPlan(b.columns.map((c) => c.label), b.rows, b.columns.map((c) => c.money), g.cols, 2, 16) : undefined;
  if (plan !== undefined) {
    const xs: number[] = [];
    let x = 0;
    for (const w of plan.widths) {
      xs.push(x);
      x += w + 2;
    }
    const put = (row: number, j: number, t: string, bold = false): void => {
      if (t === '') return;
      const c = b.columns[j]!;
      g.ops.push({ kind: 'text', row, col: c.money ? xs[j]! + plan.widths[j]! - t.length : xs[j]!, text: t, ...(bold ? { bold: true } : {}) });
    };
    b.columns.forEach((c, j) => put(g.row, j, c.label, true));
    g.row++;
    g.rule();
    for (const r of b.rows) {
      // Cells left of the wrapping column go on the row's first line, cells right of it on its last line,
      // so the wrapped text reads contiguously.
      const lines = plan.wrapCol === null ? [''] : wrap(r[plan.wrapCol] ?? '', plan.widths[plan.wrapCol]!);
      const first = g.row;
      const last = g.row + lines.length - 1;
      b.columns.forEach((_, j) => {
        if (j === plan.wrapCol) lines.forEach((l, k) => put(first + k, j, l));
        else put(plan.wrapCol === null || j < plan.wrapCol ? first : last, j, r[j] ?? '');
      });
      g.row = last + 1;
    }
    g.rule();
    return;
  }
  b.rows.forEach((r, i) => {
    g.text(`${b.label} ${i + 1}`, { indent: 0 });
    b.columns.forEach((c, j) => {
      if ((r[j] ?? '') !== '') g.field({ key: c.key, label: c.label, text: r[j]!, value: r[j]! });
    });
  });
}

/** True when the document fits a till receipt: few fields, no wide table. */
export function isTicketSized(item: DocItem): boolean {
  const blocks = blocksOf(item.record);
  return blocks.length <= 8 && blocks.every((b) => b.kind === 'field' || (b.kind === 'table' && b.columns.length <= 3 && b.rows.length <= 4));
}

export function docGrid(item: DocItem, ticket: boolean): GridLayout {
  const g = new Grid(ticket ? 30 : 64);
  const blocks = blocksOf(item.record);
  g.text(titleFor(item.kind), { bold: true, align: 'center' });
  g.rule();
  for (const b of blocks) {
    if (b.kind === 'field') g.field(b.field);
    else if (b.kind === 'group') {
      g.text(b.label, { bold: true });
      for (const f of b.fields) g.field(f);
    } else tableRows(g, b, !ticket);
  }
  g.rule();
  return g.layout();
}
