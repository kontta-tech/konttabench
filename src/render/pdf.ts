/**
 * Minimal PDF 1.4 writer: A4 pages, the standard fonts (Helvetica, Times, Courier; no font file is
 * embedded), lines and gray rectangles. Text is WinAnsi-encoded (Spanish letters, «€», «—», «º»…) with
 * one extra code for the minus sign. Content streams are not compressed and carry no date, so the bytes
 * depend only on the drawing calls. `extractPdfText` reads back the text this writer produced.
 */

export type FontName = 'Helvetica' | 'Helvetica-Bold' | 'Times-Roman' | 'Times-Bold' | 'Courier' | 'Courier-Bold';
const FONTS: readonly FontName[] = ['Helvetica', 'Helvetica-Bold', 'Times-Roman', 'Times-Bold', 'Courier', 'Courier-Bold'];

export const A4 = { width: 595.28, height: 841.89 } as const;

const WIN_ANSI_HIGH: Readonly<Record<string, number>> = {
  '€': 0x80, '‚': 0x82, 'ƒ': 0x83, '„': 0x84, '…': 0x85, '†': 0x86, '‡': 0x87, 'ˆ': 0x88, '‰': 0x89, 'Š': 0x8a, '‹': 0x8b, 'Œ': 0x8c, 'Ž': 0x8e,
  '‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94, '•': 0x95, '–': 0x96, '—': 0x97, '˜': 0x98, '™': 0x99, 'š': 0x9a, '›': 0x9b, 'œ': 0x9c, 'ž': 0x9e, 'Ÿ': 0x9f,
  '−': 0x7f, // Differences: 127 /minus
};
const WIN_ANSI_BACK: Readonly<Record<number, string>> = Object.fromEntries(Object.entries(WIN_ANSI_HIGH).map(([c, b]) => [b, c]));

export function winAnsiByte(ch: string): number {
  const cp = ch.codePointAt(0)!;
  if (cp >= 0x20 && cp <= 0x7e) return cp;
  if (cp >= 0xa0 && cp <= 0xff) return cp;
  const b = WIN_ANSI_HIGH[ch];
  if (b === undefined) throw new RangeError(`character U+${cp.toString(16).toUpperCase().padStart(4, '0')} (${ch}) has no WinAnsi code`);
  return b;
}

function pdfString(s: string): string {
  let out = '(';
  for (const ch of s) {
    const b = winAnsiByte(ch);
    if (b === 0x28 || b === 0x29 || b === 0x5c) out += `\\${String.fromCharCode(b)}`;
    else if (b < 0x20 || b > 0x7e) out += `\\${b.toString(8).padStart(3, '0')}`;
    else out += String.fromCharCode(b);
  }
  return `${out})`;
}

// Helvetica advance widths (1/1000 em) for ASCII 32..126; other letters take their base letter's width.
const HELV = [
  278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556,
  1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556,
  333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584,
];
const SPECIAL_W: Readonly<Record<string, number>> = { '€': 556, '—': 1000, '–': 556, '−': 584, 'º': 365, 'ª': 370, '¿': 611, '¡': 333, '«': 556, '»': 556, '×': 584, '·': 278 };

/** Approximate advance width in points (exact for Courier); used only for layout, never for content. */
export function textWidth(s: string, font: FontName, size: number): number {
  if (font.startsWith('Courier')) return [...s].length * 0.6 * size;
  let w = 0;
  for (const ch of s) {
    const cp = ch.codePointAt(0)!;
    if (cp >= 32 && cp <= 126) w += HELV[cp - 32]!;
    else if (SPECIAL_W[ch] !== undefined) w += SPECIAL_W[ch]!;
    else {
      const base = ch.normalize('NFD')[0]!;
      const bcp = base.codePointAt(0)!;
      w += bcp >= 32 && bcp <= 126 ? HELV[bcp - 32]! : 600;
    }
  }
  const k = font === 'Helvetica-Bold' ? 1.06 : font.startsWith('Times') ? 0.93 : 1;
  return (w * k * size) / 1000;
}

const n2 = (x: number): string => {
  const s = x.toFixed(2);
  return s === '-0.00' ? '0.00' : s;
};

export class PdfPage {
  readonly ops: string[] = [];
  text(x: number, y: number, s: string, font: FontName, size: number, gray = 0): void {
    if (s === '') return;
    const f = FONTS.indexOf(font) + 1;
    this.ops.push(`BT ${n2(gray)} g /F${f} ${n2(size)} Tf ${n2(x)} ${n2(y)} Td ${pdfString(s)} Tj ET`);
  }
  line(x1: number, y1: number, x2: number, y2: number, width = 0.5, gray = 0): void {
    this.ops.push(`${n2(gray)} G ${n2(width)} w ${n2(x1)} ${n2(y1)} m ${n2(x2)} ${n2(y2)} l S`);
  }
  rect(x: number, y: number, w: number, h: number, o: { fill?: number; stroke?: number; width?: number } = {}): void {
    const parts: string[] = [];
    if (o.fill !== undefined) parts.push(`${n2(o.fill)} g`);
    if (o.stroke !== undefined) parts.push(`${n2(o.stroke)} G ${n2(o.width ?? 0.5)} w`);
    parts.push(`${n2(x)} ${n2(y)} ${n2(w)} ${n2(h)} re`);
    parts.push(o.fill !== undefined && o.stroke !== undefined ? 'B' : o.fill !== undefined ? 'f' : 'S');
    this.ops.push(parts.join(' '));
  }
}

export class PdfDoc {
  readonly pages: PdfPage[] = [];
  readonly title: string;
  constructor(title: string) {
    this.title = title;
  }
  page(): PdfPage {
    const p = new PdfPage();
    this.pages.push(p);
    return p;
  }
  bytes(): Uint8Array {
    if (this.pages.length === 0) this.page();
    const objs: string[] = [];
    const add = (s: string): number => {
      objs.push(s);
      return objs.length;
    };
    const catalog = add('');
    const pagesObj = add('');
    const enc = add('<< /Type /Encoding /BaseEncoding /WinAnsiEncoding /Differences [127 /minus] >>');
    const fontIds = FONTS.map((f) => add(`<< /Type /Font /Subtype /Type1 /BaseFont /${f} /Encoding ${enc} 0 R >>`));
    const fontDict = fontIds.map((id, i) => `/F${i + 1} ${id} 0 R`).join(' ');
    const kids: number[] = [];
    for (const p of this.pages) {
      const content = `${p.ops.join('\n')}\n`;
      const cid = add(`<< /Length ${latin1Length(content)} >>\nstream\n${content}endstream`);
      kids.push(add(`<< /Type /Page /Parent ${pagesObj} 0 R /MediaBox [0 0 ${n2(A4.width)} ${n2(A4.height)}] /Resources << /Font << ${fontDict} >> >> /Contents ${cid} 0 R >>`));
    }
    objs[catalog - 1] = `<< /Type /Catalog /Pages ${pagesObj} 0 R >>`;
    objs[pagesObj - 1] = `<< /Type /Pages /Kids [${kids.map((k) => `${k} 0 R`).join(' ')}] /Count ${kids.length} >>`;
    const info = add(`<< /Title ${pdfString(this.title)} /Producer (KonttaBench renderer) >>`);
    let out = '%PDF-1.4\n%\xe2\xe3\xcf\xd3\n';
    const offsets: number[] = [];
    objs.forEach((o, i) => {
      offsets.push(latin1Length(out));
      out += `${i + 1} 0 obj\n${o}\nendobj\n`;
    });
    const xref = latin1Length(out);
    out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`;
    out += `trailer\n<< /Size ${objs.length + 1} /Root ${catalog} 0 R /Info ${info} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
    const bytes = new Uint8Array(out.length);
    for (let i = 0; i < out.length; i++) bytes[i] = out.charCodeAt(i) & 0xff;
    return bytes;
  }
}

/** Every string is built from byte-valued chars (≤ 0xff), so its length is its byte length. */
function latin1Length(s: string): number {
  return s.length;
}

function unescapePdf(body: string): string {
  let out = '';
  for (let i = 0; i < body.length; i++) {
    const c = body[i]!;
    if (c !== '\\') {
      out += decodeByte(c.charCodeAt(0));
      continue;
    }
    const nx = body[i + 1]!;
    if (/[0-7]/.test(nx)) {
      const oct = /^[0-7]{1,3}/.exec(body.slice(i + 1))![0];
      out += decodeByte(parseInt(oct, 8));
      i += oct.length;
    } else {
      out += decodeByte(nx.charCodeAt(0));
      i++;
    }
  }
  return out;
}

function decodeByte(b: number): string {
  return WIN_ANSI_BACK[b] ?? String.fromCharCode(b);
}

export interface PdfTextItem {
  page: number;
  x: number;
  y: number;
  text: string;
}

/** Text items of a PDF written by `PdfDoc` (one `Td … Tj` per item), in page then reading order. */
export function extractPdfItems(pdf: Uint8Array): PdfTextItem[] {
  let s = '';
  for (let i = 0; i < pdf.length; i++) s += String.fromCharCode(pdf[i]!);
  const items: PdfTextItem[] = [];
  const streams = [...s.matchAll(/stream\n([\s\S]*?)endstream/g)].map((m) => m[1]!);
  streams.forEach((st, page) => {
    for (const m of st.matchAll(/([-\d.]+) ([-\d.]+) Td \(((?:\\[\s\S]|[^\\)])*)\) Tj/g)) {
      items.push({ page, x: Number(m[1]), y: Number(m[2]), text: unescapePdf(m[3]!) });
    }
  });
  return items.sort((a, b) => a.page - b.page || b.y - a.y || a.x - b.x);
}

/** Lines of text (items on the same baseline joined by a space), the way a PDF text extractor reads them. */
export function extractPdfText(pdf: Uint8Array): string {
  const lines: string[] = [];
  let key = '';
  let cur: string[] = [];
  for (const it of extractPdfItems(pdf)) {
    const k = `${it.page}:${it.y.toFixed(1)}`;
    if (k !== key && cur.length > 0) {
      lines.push(cur.join(' '));
      cur = [];
    }
    key = k;
    cur.push(it.text);
  }
  if (cur.length > 0) lines.push(cur.join(' '));
  return lines.join('\n');
}
