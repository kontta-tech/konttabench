/**
 * PDF layouts. Three visual styles (modern sans with grey bands and boxes, classic serif with rules,
 * dot-matrix style monospace) and two arrangements (invoice: header, parties, lines, totals, notes;
 * other documents: fields in source order). Table sections become statement-like listings that flow
 * over pages and repeat their header row. Every field is drawn as «Label: value» on one baseline, or as
 * a full-width paragraph when it does not fit, so a text extractor reads each fact in one piece.
 */
import type { Rng } from '../sim/rng';
import type { Block, Field } from './content';
import { blocksOf, tableCells, tableColumns, tableHeaderFields, tableTitle } from './content';
import { titleFor } from './format';
import type { DocItem, TableSection } from './model';
import type { FontName } from './pdf';
import { A4, PdfDoc, PdfPage, textWidth } from './pdf';

interface Style {
  id: 'moderna' | 'clasica' | 'matricial';
  font: FontName;
  bold: FontName;
  size: number;
  title: 'band' | 'center' | 'plain';
  boxes: boolean;
  rules: boolean;
}

export const PDF_STYLES: readonly Style[] = [
  { id: 'moderna', font: 'Helvetica', bold: 'Helvetica-Bold', size: 9.5, title: 'band', boxes: true, rules: false },
  { id: 'clasica', font: 'Times-Roman', bold: 'Times-Bold', size: 10.5, title: 'center', boxes: false, rules: true },
  { id: 'matricial', font: 'Courier', bold: 'Courier-Bold', size: 8.6, title: 'plain', boxes: false, rules: true },
];

const LEFT = 50;
const RIGHT = A4.width - 50;
const BOTTOM = 64;

export function wrapText(s: string, font: FontName, size: number, maxW: number): string[] {
  const lines: string[] = [];
  let cur = '';
  const pushWord = (w: string): void => {
    if (textWidth(w, font, size) <= maxW) {
      cur = w;
      return;
    }
    let chunk = '';
    for (const ch of w) {
      if (textWidth(chunk + ch, font, size) > maxW && chunk !== '') {
        lines.push(chunk);
        chunk = '';
      }
      chunk += ch;
    }
    cur = chunk;
  };
  for (const w of s.split(/ +/)) {
    if (cur === '') pushWord(w);
    else if (textWidth(`${cur} ${w}`, font, size) <= maxW) cur = `${cur} ${w}`;
    else {
      lines.push(cur);
      pushWord(w);
    }
  }
  if (cur !== '' || lines.length === 0) lines.push(cur);
  return lines;
}

class Flow {
  readonly doc: PdfDoc;
  page!: PdfPage;
  y = 0;
  readonly st: Style;
  private readonly footer: string;
  constructor(st: Style, title: string, footer: string) {
    this.st = st;
    this.footer = footer;
    this.doc = new PdfDoc(title);
    this.newPage();
  }
  get lh(): number {
    return this.st.size * 1.45;
  }
  newPage(): void {
    this.page = this.doc.page();
    this.y = A4.height - 56;
    const n = this.doc.pages.length;
    if (this.footer !== '') this.page.text(LEFT, 36, this.footer, this.st.font, 7.5, 0.35);
    this.page.text(RIGHT - 40, 36, `Pág. ${n}`, this.st.font, 7.5, 0.35);
  }
  ensure(h: number): void {
    if (this.y - h < BOTTOM) this.newPage();
  }
  gap(h = 6): void {
    this.y -= h;
  }
  title(text: string, right?: string): void {
    const size = this.st.size + 5;
    this.ensure(size * 2.2);
    if (this.st.title === 'band') {
      this.page.rect(LEFT - 6, this.y - size * 0.55, RIGHT - LEFT + 12, size * 1.9, { fill: 0.88 });
      this.page.text(LEFT, this.y, text, this.st.bold, size, 0.1);
      if (right !== undefined) this.page.text(RIGHT - textWidth(right, this.st.bold, this.st.size + 1), this.y, right, this.st.bold, this.st.size + 1, 0.1);
    } else if (this.st.title === 'center') {
      this.page.text((LEFT + RIGHT) / 2 - textWidth(text, this.st.bold, size) / 2, this.y, text, this.st.bold, size);
      if (right !== undefined) {
        this.y -= size * 1.2;
        this.page.text((LEFT + RIGHT) / 2 - textWidth(right, this.st.font, this.st.size) / 2, this.y, right, this.st.font, this.st.size);
      }
      this.y -= 6;
      this.page.line(LEFT, this.y, RIGHT, this.y, 0.8);
    } else {
      this.page.text(LEFT, this.y, text, this.st.bold, size - 1);
      if (right !== undefined) this.page.text(RIGHT - textWidth(right, this.st.font, this.st.size), this.y, right, this.st.font, this.st.size);
      this.y -= 6;
      this.page.text(LEFT, this.y - 4, '='.repeat(Math.floor((RIGHT - LEFT) / textWidth('=', this.st.font, this.st.size))), this.st.font, this.st.size, 0.3);
      this.y -= 4;
    }
    this.y -= size * 1.3;
  }
  subtitle(text: string): void {
    this.ensure(this.lh * 2);
    this.gap(4);
    this.page.text(LEFT, this.y, text, this.st.bold, this.st.size + 0.5);
    if (this.st.rules) this.page.line(LEFT, this.y - 3, RIGHT, this.y - 3, 0.4, 0.4);
    this.y -= this.lh + 2;
  }
  /** Fields as «Label: value»: two per line when both are short, else one per line, else a paragraph. */
  fields(fs: readonly Field[], x0 = LEFT, x1 = RIGHT): void {
    const colW = (x1 - x0) / 2 - 8;
    const fits = (f: Field, w: number): boolean => textWidth(`${f.label}: `, this.st.bold, this.st.size) + textWidth(f.text, this.st.font, this.st.size) <= w;
    let i = 0;
    while (i < fs.length) {
      const f = fs[i]!;
      const g = fs[i + 1];
      if (fits(f, colW) && g !== undefined && fits(g, colW)) {
        this.ensure(this.lh);
        this.kv(f, x0);
        this.kv(g, x0 + colW + 16);
        this.y -= this.lh;
        i += 2;
      } else if (fits(f, x1 - x0)) {
        this.ensure(this.lh);
        this.kv(f, x0);
        this.y -= this.lh;
        i++;
      } else {
        this.paragraph(f, x0, x1);
        i++;
      }
    }
  }
  private kv(f: Field, x: number): void {
    const lab = `${f.label}:`;
    this.page.text(x, this.y, lab, this.st.bold, this.st.size);
    this.page.text(x + textWidth(`${lab} `, this.st.bold, this.st.size), this.y, f.text, this.st.font, this.st.size);
  }
  paragraph(f: Field, x0 = LEFT, x1 = RIGHT): void {
    const lab = wrapText(`${f.label}:`, this.st.bold, this.st.size, x1 - x0);
    for (const l of lab) {
      this.ensure(this.lh);
      this.page.text(x0, this.y, l, this.st.bold, this.st.size);
      this.y -= this.lh;
    }
    for (const l of wrapText(f.text, this.st.font, this.st.size, x1 - x0 - 12)) {
      this.ensure(this.lh);
      this.page.text(x0 + 12, this.y, l, this.st.font, this.st.size);
      this.y -= this.lh;
    }
  }
  /** Right-aligned totals: «Label: value» with the value flush right. */
  totals(fs: readonly Field[]): void {
    if (fs.length === 0) return;
    const w = Math.max(...fs.map((f) => textWidth(`${f.label}: ${f.text}`, this.st.bold, this.st.size))) + 24;
    if (w > (RIGHT - LEFT) * 0.75) {
      this.fields(fs);
      return;
    }
    const x0 = RIGHT - w;
    this.ensure(this.lh * (fs.length + 1));
    if (this.st.boxes) this.page.rect(x0 - 8, this.y - this.lh * (fs.length - 1) - 5, w + 14, this.lh * fs.length + 4, { stroke: 0.3, width: 0.6 });
    else if (this.st.rules) this.page.line(x0 - 8, this.y + this.lh - 4, RIGHT, this.y + this.lh - 4, 0.5);
    fs.forEach((f, i) => {
      const last = i === fs.length - 1;
      this.page.text(x0, this.y, `${f.label}:`, this.st.bold, this.st.size);
      this.page.text(RIGHT - textWidth(f.text, last ? this.st.bold : this.st.font, this.st.size), this.y, f.text, last ? this.st.bold : this.st.font, this.st.size);
      this.y -= this.lh;
    });
    this.gap(4);
  }
  table(label: string | undefined, cols: ReadonlyArray<{ label: string; money: boolean }>, rows: readonly string[][]): void {
    const size = this.st.size - 0.5;
    const pad = 8;
    const avail = RIGHT - LEFT;
    const natural = cols.map((c, j) => Math.max(textWidth(c.label, this.st.bold, size), ...rows.map((r) => textWidth(r[j] ?? '', this.st.font, size))) + pad);
    const total = natural.reduce((a, b) => a + b, 0);
    let widths = natural;
    let wrapCol: number | null = null;
    if (total > avail) {
      // The widest text column wraps inside the room the others leave, if that room is reasonable.
      let w = -1;
      natural.forEach((x, j) => {
        if (!cols[j]!.money && (w < 0 || x > natural[w]!)) w = j;
      });
      const room = w < 0 ? 0 : avail - (total - natural[w]!);
      if (w >= 0 && room >= Math.max(110, textWidth(cols[w]!.label, this.st.bold, size) + pad)) {
        wrapCol = w;
        widths = natural.map((x, j) => (j === w ? room : x));
      }
    }
    if (label !== undefined) this.subtitle(label);
    if (widths.reduce((a, b) => a + b, 0) > avail + 0.01) {
      // Too wide even with a wrapping column: one stacked block per row.
      rows.forEach((r, i) => {
        this.ensure(this.lh * 2);
        this.page.text(LEFT, this.y, `${label ?? 'Fila'} ${i + 1}`, this.st.bold, size, 0.25);
        this.y -= this.lh;
        this.fields(cols.map((c, j) => ({ key: c.label, label: c.label, text: r[j] ?? '', value: r[j] ?? '' })).filter((f) => f.text !== ''), LEFT + 12, RIGHT);
      });
      return;
    }
    const scale = wrapCol === null ? avail / total : 1;
    const xs: number[] = [];
    let x = LEFT;
    for (const w of widths) {
      xs.push(x);
      x += w * scale;
    }
    const at = (j: number, t: string, font: FontName): number => (cols[j]!.money ? xs[j]! + widths[j]! * scale - pad / 2 - textWidth(t, font, size) : xs[j]!);
    const header = (): void => {
      this.ensure(this.lh * 2);
      if (this.st.boxes) this.page.rect(LEFT - 4, this.y - 4, avail + 8, this.lh + 1, { fill: 0.9 });
      cols.forEach((c, j) => this.page.text(at(j, c.label, this.st.bold), this.y, c.label, this.st.bold, size));
      if (this.st.rules) this.page.line(LEFT, this.y - 4, RIGHT, this.y - 4, 0.5);
      this.y -= this.lh + 2;
    };
    header();
    for (const r of rows) {
      // Cells left of the wrapping column sit on the row's first line, cells right of it on its last line,
      // so a text extractor reads the wrapped cell in one piece.
      const lines = wrapCol === null ? [''] : wrapText(r[wrapCol] ?? '', this.st.font, size, widths[wrapCol]! - pad);
      if (this.y - this.lh * lines.length < BOTTOM) {
        this.newPage();
        header();
      }
      const top = this.y;
      cols.forEach((_, j) => {
        if (j === wrapCol) lines.forEach((l, k) => this.page.text(xs[j]!, top - k * this.lh, l, this.st.font, size));
        else {
          const t = r[j] ?? '';
          const y = wrapCol === null || j < wrapCol ? top : top - (lines.length - 1) * this.lh;
          this.page.text(at(j, t, this.st.font), y, t, this.st.font, size);
        }
      });
      this.y = top - lines.length * this.lh;
    }
    if (this.st.rules) this.page.line(LEFT, this.y + this.lh - 5, RIGHT, this.y + this.lh - 5, 0.3, 0.5);
    this.gap(4);
  }
  group(label: string, fs: readonly Field[]): void {
    if (this.st.boxes) {
      this.subtitle(label);
      this.fields(fs, LEFT + 8, RIGHT);
    } else {
      this.subtitle(label);
      this.fields(fs);
    }
  }
}

const HEAD_KEYS = new Set(['number', 'date', 'issued_on', 'received_on', 'due_date', 'order', 'period', 'year', 'fiscal_year']);
const PARTY_KEYS = new Set(['counterparty', 'customer', 'supplier', 'subsidiary', 'lender', 'partner']);
const LONG = 60;

function isInvoice(kind: string): boolean {
  return kind.startsWith('factura');
}

export function renderDocPdf(item: DocItem, company: { name?: string; tax_id?: string } | undefined, rng: Rng): { bytes: Uint8Array; style: string } {
  const st = rng.pick(PDF_STYLES);
  const blocks = blocksOf(item.record, new Set(['type', 'doc_id']));
  const docRef = item.docId !== undefined ? `Ref. archivo: ${item.docId}` : '';
  const f = new Flow(st, titleFor(item.kind), docRef);
  const numberField = blocks.find((b): b is Extract<Block, { kind: 'field' }> => b.kind === 'field' && b.field.key === 'number');
  f.title(titleFor(item.kind), numberField !== undefined ? `Nº ${numberField.field.text}` : undefined);
  if (docRef !== '') f.fields([{ key: 'doc_id', label: 'Ref. archivo', text: item.docId!, value: item.docId! }]);
  const fields = blocks.filter((b): b is Extract<Block, { kind: 'field' }> => b.kind === 'field').map((b) => b.field);
  const short = (x: Field): boolean => x.text.length <= LONG;
  if (isInvoice(item.kind)) {
    const head = fields.filter((x) => HEAD_KEYS.has(x.key));
    const parties = fields.filter((x) => PARTY_KEYS.has(x.key));
    const money = fields.filter((x) => (x.key.endsWith('_minor') || x.key === 'vat_rate' || x.key === 'igic') && short(x));
    const used = new Set([...head, ...parties, ...money]);
    const rest = fields.filter((x) => !used.has(x) && short(x));
    const notes = fields.filter((x) => !used.has(x) && !short(x));
    f.fields(head);
    if (company?.name !== undefined) {
      const own = item.kind.includes('emitida') || item.kind.includes('venta') ? 'Emisor' : item.kind.includes('recibida') || item.kind.includes('compra') || item.kind.includes('proveedor') ? 'Destinatario' : undefined;
      if (own !== undefined) f.fields([{ key: 'company', label: own, text: `${company.name}${company.tax_id !== undefined ? ` · NIF ${company.tax_id}` : ''}`, value: company.name }]);
    }
    f.fields(parties);
    for (const b of blocks) if (b.kind === 'group') f.group(b.label, b.fields);
    for (const b of blocks) if (b.kind === 'table') f.table(b.label, b.columns, b.rows);
    f.fields(rest);
    f.gap(4);
    f.totals(money);
    for (const n of notes) f.paragraph(n);
  } else {
    f.fields(fields.filter(short));
    for (const b of blocks) if (b.kind === 'group') f.group(b.label, b.fields);
    for (const b of blocks) if (b.kind === 'table') f.table(b.label, b.columns, b.rows);
    for (const n of fields.filter((x) => !short(x))) f.paragraph(n);
  }
  return { bytes: f.doc.bytes(), style: st.id };
}

export function renderTablePdf(t: TableSection, rng: Rng): { bytes: Uint8Array; style: string } {
  const st = rng.pick(PDF_STYLES);
  const f = new Flow(st, tableTitle(t), '');
  f.title(tableTitle(t));
  f.fields(tableHeaderFields(t));
  f.gap(4);
  f.table(undefined, tableColumns(t), tableCells(t));
  return { bytes: f.doc.bytes(), style: st.id };
}
