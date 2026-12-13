/**
 * Minimal XLSX (Office Open XML spreadsheet) writer and reader. One workbook, one or more sheets, inline
 * strings, numbers written as exact decimal literals, three number formats (money «#,##0.00», date
 * «dd/mm/yyyy», integer), merged ranges and column widths. Packaged with the deterministic ZIP writer.
 */
import { readZip, writeZip } from './bytes';
import { excelSerialToIso, formatMinor } from './format';

export type CellStyle = 'text' | 'bold' | 'money' | 'date' | 'int' | 'title';
export type Cell = { t: 's'; v: string; style?: CellStyle } | { t: 'n'; v: string; style?: CellStyle };

export interface Sheet {
  name: string;
  /** Rows of cells; `undefined` leaves a cell empty. */
  rows: Array<Array<Cell | undefined>>;
  merges?: string[];
  widths?: number[];
}

const STYLE_ID: Readonly<Record<CellStyle, number>> = { text: 0, money: 1, date: 2, bold: 3, int: 4, title: 5 };
const ID_STYLE: readonly CellStyle[] = ['text', 'money', 'date', 'bold', 'int', 'title'];

export function colName(i: number): string {
  let s = '';
  let n = i + 1;
  while (n > 0) {
    const r = (n - 1) % 26;
    s = String.fromCharCode(65 + r) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

function xmlEscape(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

const enc = (s: string): Uint8Array => new TextEncoder().encode(s);
const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';

function sheetXml(s: Sheet): string {
  const cols = s.widths === undefined ? '' : `<cols>${s.widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>`;
  const rows = s.rows
    .map((r, ri) => {
      const cells = r
        .map((c, ci) => {
          if (c === undefined) return '';
          const ref = `${colName(ci)}${ri + 1}`;
          const st = STYLE_ID[c.style ?? 'text'];
          const sAttr = st === 0 ? '' : ` s="${st}"`;
          return c.t === 's' ? `<c r="${ref}"${sAttr} t="inlineStr"><is><t xml:space="preserve">${xmlEscape(c.v)}</t></is></c>` : `<c r="${ref}"${sAttr}><v>${c.v}</v></c>`;
        })
        .join('');
      return `<row r="${ri + 1}">${cells}</row>`;
    })
    .join('');
  const merges = s.merges === undefined || s.merges.length === 0 ? '' : `<mergeCells count="${s.merges.length}">${s.merges.map((m) => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>`;
  return `${XML}<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${cols}<sheetData>${rows}</sheetData>${merges}</worksheet>`;
}

const STYLES = `${XML}<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="2"><numFmt numFmtId="164" formatCode="#,##0.00"/><numFmt numFmtId="165" formatCode="dd/mm/yyyy"/></numFmts><fonts count="3"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="13"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="6"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="1" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;

export function writeXlsx(sheets: readonly Sheet[]): Uint8Array {
  const names = sheets.map((s) => s.name);
  if (new Set(names).size !== names.length) throw new Error('sheet names must be unique');
  const ct = `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`;
  const rels = `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`;
  const wb = `${XML}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheets.map((s, i) => `<sheet name="${xmlEscape(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`;
  const wbRels = `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`;
  return writeZip([
    { name: '[Content_Types].xml', data: enc(ct) },
    { name: '_rels/.rels', data: enc(rels) },
    { name: 'xl/workbook.xml', data: enc(wb) },
    { name: 'xl/_rels/workbook.xml.rels', data: enc(wbRels) },
    { name: 'xl/styles.xml', data: enc(STYLES) },
    ...sheets.map((s, i) => ({ name: `xl/worksheets/sheet${i + 1}.xml`, data: enc(sheetXml(s)) })),
  ]);
}

export interface ReadCell {
  ref: string;
  row: number;
  col: number;
  type: 's' | 'n';
  raw: string;
  style: CellStyle;
  /** The text a spreadsheet shows for the cell (number formats applied, Spanish separators). */
  shown: string;
}

export interface ReadSheet {
  name: string;
  cells: ReadCell[];
  merges: string[];
}

function unescapeXml(s: string): string {
  return s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
}

function colIndex(letters: string): number {
  let n = 0;
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

/** Shown text of a numeric cell under one of this writer's styles. */
export function shownNumber(raw: string, style: CellStyle): string {
  if (style === 'date') return excelSerialToIso(Number(raw)).split('-').reverse().join('/');
  if (style === 'money') {
    const m = /^(-?)(\d+)(?:\.(\d{1,2}))?$/.exec(raw);
    if (m === null) return raw;
    const minor = BigInt(m[2]!) * 100n + BigInt((m[3] ?? '0').padEnd(2, '0'));
    return formatMinor(m[1] === '-' ? -minor : minor);
  }
  return raw;
}

/** Reads sheets written by `writeXlsx` (inline strings; shared strings are also understood). */
export function readXlsx(bytes: Uint8Array, inflateRaw: (d: Uint8Array) => Uint8Array): ReadSheet[] {
  const files = readZip(bytes, inflateRaw);
  const text = (name: string): string => new TextDecoder().decode(files.get(name) ?? new Uint8Array());
  const shared = [...text('xl/sharedStrings.xml').matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => unescapeXml([...m[1]!.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((t) => t[1]).join('')));
  const sheetNames = [...text('xl/workbook.xml').matchAll(/<sheet name="([^"]*)"/g)].map((m) => unescapeXml(m[1]!));
  return sheetNames.map((name, i) => {
    const xml = text(`xl/worksheets/sheet${i + 1}.xml`);
    const cells: ReadCell[] = [];
    for (const m of xml.matchAll(/<c r="([A-Z]+)(\d+)"([^>]*)>([\s\S]*?)<\/c>/g)) {
      const attrs = m[3]!;
      const style = ID_STYLE[Number(/ s="(\d+)"/.exec(attrs)?.[1] ?? '0')] ?? 'text';
      const t = / t="([^"]+)"/.exec(attrs)?.[1];
      const body = m[4]!;
      let type: 's' | 'n' = 'n';
      let raw: string;
      if (t === 'inlineStr') {
        type = 's';
        raw = unescapeXml(/<t[^>]*>([\s\S]*?)<\/t>/.exec(body)?.[1] ?? '');
      } else if (t === 's') {
        type = 's';
        raw = shared[Number(/<v>([^<]*)<\/v>/.exec(body)?.[1] ?? '0')] ?? '';
      } else {
        raw = /<v>([^<]*)<\/v>/.exec(body)?.[1] ?? '';
      }
      cells.push({ ref: `${m[1]}${m[2]}`, row: Number(m[2]) - 1, col: colIndex(m[1]!), type, raw, style, shown: type === 's' ? raw : shownNumber(raw, style) });
    }
    const merges = [...xml.matchAll(/<mergeCell ref="([^"]+)"/g)].map((x) => x[1]!);
    return { name, cells, merges };
  });
}

/**
 * A text view of a workbook (what a careful reader sees): one block per sheet, one line per row, cells
 * separated by « | » and empty cells kept, merged ranges listed. Used for models without spreadsheet input.
 */
export function xlsxToText(sheets: readonly ReadSheet[]): string {
  return sheets
    .map((s) => {
      const maxRow = Math.max(-1, ...s.cells.map((c) => c.row));
      const maxCol = Math.max(-1, ...s.cells.map((c) => c.col));
      const lines: string[] = [`Hoja «${s.name}»${s.merges.length > 0 ? ` (celdas combinadas: ${s.merges.join(', ')})` : ''}`];
      for (let r = 0; r <= maxRow; r++) {
        const row: string[] = [];
        for (let c = 0; c <= maxCol; c++) row.push(s.cells.find((x) => x.row === r && x.col === c)?.shown ?? '');
        lines.push(`${r + 1}: ${row.join(' | ')}`);
      }
      return lines.join('\n');
    })
    .join('\n\n');
}
