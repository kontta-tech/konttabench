/**
 * Renderer: byte formats, determinism, and fidelity (every fact of every public fixture is present and
 * legible in each rendering: PDF text layer, XLSX cells, text drawn on the image, glyphs on the pixels).
 */
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { inflateRawSync, inflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { Rng } from '../sim/rng';
import { crc32, deflateRaw, encodePngGray, readZip, writeZip } from './bytes';
import { CELL_H, CELL_W, fontCharacters, glyph } from './font';
import type { Leaf } from './format';
import { formatDate, formatLeaf, formatMinor, labelFor, leafMatches, parseDate, parseMinor, squash, titleFor } from './format';
import { docGrid, isTicketSized } from './imageLayouts';
import type { Node, Rec } from './model';
import { analyzeFixture, isLeaf, isRec } from './model';
import { MODALITIES, assignModality, eligibleModalities, renderCase } from './modality';
import { extractPdfText } from './pdf';
import { renderDocPdf, renderTablePdf } from './pdfTemplates';
import { cleanRaster, detCos, detSin, drawnLines } from './raster';
import { renderTableXlsx } from './xlsxBuilder';
import { readXlsx } from './xlsx';

const PKG = join(__dirname, '..', '..');
const inflate = (d: Uint8Array): Uint8Array => new Uint8Array(inflateRawSync(d));
const sha = (b: Uint8Array | string): string => createHash('sha256').update(b).digest('hex');

function fixtures(dir = join(PKG, 'fixtures', 'public-1.0')): Array<{ id: string; text: string }> {
  const out: Array<{ id: string; text: string }> = [];
  const walk = (d: string): void => {
    for (const f of readdirSync(d).sort()) {
      const p = join(d, f);
      if (statSync(p).isDirectory()) walk(p);
      else if (f.endsWith('.yaml')) out.push({ id: f.replace(/\.yaml$/, ''), text: readFileSync(p, 'utf8') });
    }
  };
  walk(dir);
  return out;
}
const ALL = fixtures();

/** Synthetic fixture (independent of the generated public set) for the pinned-bytes test. */
const SYNTH = `# synthetic
fixture_id: test/KB-F01-SYN-COMUN-P0001
currency: EUR
company:
  name: Empresa Prueba Sintética SL
  tax_id: B00000000
documents:
  - type: factura_emitida
    number: F2026-0001
    date: 2026-04-16
    counterparty:
      name: Cliente Ñandú Sintético SA
      tax_id: A00000000
      country: ES
    lines:
      - concept: Servicios de consultoría (abril)
        base_minor: 123456
        tax: IVA 21 %
        tax_minor: 25926
    irpf_withholding:
      rate: 15 %
      amount_minor: 18518
    total_minor: 130864
    due_date: 2026-05-16
    doc_id: ARCH-01
  - type: gasto
    concept: Taxi aeropuerto
    amount_minor: 3450
    doc_id: ARCH-02
bank_statement:
  from: 2026-04-01
  to: 2026-04-30
  movements:
    - date: 2026-04-20
      concept: TRANSF. CLIENTE ÑANDÚ SINTÉTICO SA FRA F2026-0001
      amount_minor: 130864
    - date: 2026-04-28
      concept: COMISIÓN MANTENIMIENTO
      amount_minor: -1200
`;

describe('byte formats', { timeout: 60_000 }, () => {
  it('deflate output inflates back with zlib (text, binary, empty, long runs)', () => {
    const rng = new Rng(7n);
    const samples = [new Uint8Array(0), new TextEncoder().encode('hola '.repeat(5000)), Uint8Array.from({ length: 70_000 }, () => rng.int(0, 255)), Uint8Array.from({ length: 100_000 }, (_, i) => (i % 977 < 600 ? 255 : i % 7))];
    for (const s of samples) expect(Buffer.from(inflate(deflateRaw(s))).equals(Buffer.from(s))).toBe(true);
  });
  it('PNG: valid chunks, IDAT inflates to the filtered rows of the pixels', () => {
    const w = 37;
    const h = 11;
    const px = Uint8Array.from({ length: w * h }, (_, i) => (i * 13) % 256);
    const png = encodePngGray(w, h, px);
    expect([...png.slice(0, 8)]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const dv = new DataView(png.buffer);
    let p = 8;
    const chunks: string[] = [];
    let idat = new Uint8Array();
    while (p < png.length) {
      const len = dv.getUint32(p);
      const type = new TextDecoder().decode(png.slice(p + 4, p + 8));
      expect(dv.getUint32(p + 8 + len)).toBe(crc32(png.slice(p + 4, p + 8 + len)));
      if (type === 'IDAT') idat = png.slice(p + 8, p + 8 + len);
      chunks.push(type);
      p += 12 + len;
    }
    expect(chunks).toEqual(['IHDR', 'IDAT', 'IEND']);
    const raw = new Uint8Array(inflateSync(idat));
    // Undo the filters (None on row 0, Up after) and compare.
    const back = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) back[y * w + x] = (raw[y * (w + 1) + 1 + x]! + (y === 0 ? 0 : back[(y - 1) * w + x]!)) & 0xff;
    expect(Buffer.from(back).equals(Buffer.from(px))).toBe(true);
  });
  it('ZIP: entries read back (CRC-checked by the reader of node zlib)', () => {
    const z = writeZip([{ name: 'a.txt', data: new TextEncoder().encode('uno') }, { name: 'dir/b.xml', data: new TextEncoder().encode('<x/>'.repeat(300)) }]);
    const files = readZip(z, inflate);
    expect(new TextDecoder().decode(files.get('a.txt'))).toBe('uno');
    expect(new TextDecoder().decode(files.get('dir/b.xml'))).toBe('<x/>'.repeat(300));
  });
  it('series sine and cosine agree with Math within 1e-12', () => {
    for (const x of [0, 0.01, -0.05, 1, 2.5, -3.9, 10]) {
      expect(Math.abs(detCos(x) - Math.cos(x))).toBeLessThan(1e-12);
      expect(Math.abs(detSin(x) - Math.sin(x))).toBeLessThan(1e-12);
    }
  });
});

describe('formats (Spanish, exact inverse)', { timeout: 60_000 }, () => {
  it('amounts, dates and leaves round-trip', () => {
    for (const v of [0n, 5n, 99n, 100n, 123456n, -206605n, 100000000n, -1n]) expect(parseMinor(formatMinor(v))).toBe(v);
    expect(formatMinor(163416205n)).toBe('1.634.162,05');
    expect(formatDate('2026-04-16')).toBe('16/04/2026');
    expect(parseDate('16-4-2026')).toBe('2026-04-16');
    expect(formatLeaf('amount_foreign_minor', 1234n, { foreignCurrency: 'USD' })).toBe('12,34 USD');
    expect(formatLeaf('base_minor', '***')).toBe('***');
    expect(formatLeaf('recorded_in_books', true)).toBe('Sí');
    expect(formatLeaf('units', 248n)).toBe('248');
  });
});

/** Every leaf of a record, with the label it is shown under when it is a direct field of the record or of a nested record. */
function leaves(r: Rec, ctx: { foreignCurrency?: string } = {}, depth = 0, inTable = false): Array<{ key: string; value: Leaf; text: string; adjacent: boolean }> {
  const c = typeof r.currency === 'string' ? { foreignCurrency: r.currency } : ctx;
  const out: Array<{ key: string; value: Leaf; text: string; adjacent: boolean }> = [];
  const visit = (k: string, v: Node, d: number, table: boolean): void => {
    if (isLeaf(v)) out.push({ key: k, value: v, text: formatLeaf(k, v, c), adjacent: !table && d <= 1 });
    else if (Array.isArray(v)) v.forEach((x) => (isRec(x) ? out.push(...leaves(x, c, d + 1, true)) : visit(k, x, d, true)));
    else out.push(...leaves(v, c, d + 1, table));
  };
  for (const [k, v] of Object.entries(r)) if (!(depth === 0 && k === 'type')) visit(k, v, depth, inTable);
  return out;
}

function expectFacts(text: string, record: Rec, where: string): void {
  const hay = squash(text);
  for (const l of leaves(record)) {
    expect(leafMatches(l.key, l.value, l.text), `${where}: ${l.key} formatting is not invertible`).toBe(true);
    const needle = l.adjacent ? squash(`${labelFor(l.key)}: ${l.text}`) : squash(l.text);
    expect(hay.includes(needle), `${where}: missing «${l.adjacent ? `${labelFor(l.key)}: ` : ''}${l.text}»`).toBe(true);
  }
}

describe('fidelity on every public fixture', { timeout: 60_000 }, () => {
  it('PDF: the text layer of each document and table carries every fact', () => {
    let n = 0;
    for (const fx of ALL) {
      const m = analyzeFixture(fx.text);
      for (const d of m.docs) {
        const { bytes } = renderDocPdf(d, m.company, new Rng(BigInt(n++)));
        const text = extractPdfText(bytes);
        expect(squash(text).includes(squash(titleFor(d.kind))), `${fx.id}/${d.stem}: title`).toBe(true);
        expectFacts(text, d.record, `${fx.id}/${d.stem}.pdf`);
      }
      for (const t of m.tables) {
        const text = extractPdfText(renderTablePdf(t, new Rng(BigInt(n++))).bytes);
        for (const [k, v] of t.header) expect(squash(text).includes(squash(`${labelFor(k)}: ${formatLeaf(k, v)}`)), `${fx.id}/${t.stem}: header ${k}`).toBe(true);
        for (const r of t.rows) for (const [k, v] of Object.entries(r)) expect(squash(text).includes(squash(formatLeaf(k, v, typeof r.currency === 'string' ? { foreignCurrency: r.currency } : {}))), `${fx.id}/${t.stem}: ${k}`).toBe(true);
        for (const k of t.columns) expect(text.includes(labelFor(k)), `${fx.id}/${t.stem}: column ${k}`).toBe(true);
      }
    }
    expect(n).toBeGreaterThan(500);
  });

  it('XLSX: every cell of every table reads back to its source value', () => {
    let n = 0;
    for (const fx of ALL) {
      for (const t of analyzeFixture(fx.text).tables) {
        const { bytes, plan } = renderTableXlsx(t, new Rng(BigInt(n++)));
        const [sheet] = readXlsx(bytes, inflate);
        const at = (r: number, c: number) => sheet!.cells.find((x) => x.row === r && x.col === c);
        t.columns.forEach((k, j) => expect(at(plan.headerRow, plan.columnAt[j]!)?.shown).toBe(labelFor(k)));
        if (plan.strayColumn !== null) expect(sheet!.cells.some((c) => c.row >= plan.headerRow && c.col === plan.strayColumn)).toBe(false);
        t.rows.forEach((r, i) => {
          t.columns.forEach((k, j) => {
            const cell = at(plan.headerRow + 1 + i, plan.columnAt[j]!);
            if (r[k] === undefined) expect(cell).toBeUndefined();
            else expect(leafMatches(k, r[k]!, cell!.shown) || (typeof r.currency === 'string' && parseMinor(cell!.shown) === r[k]), `${fx.id}/${t.stem} row ${i} ${k}: «${cell?.shown}»`).toBe(true);
          });
        });
        for (const [k, v] of t.header) expect(sheet!.cells.some((c) => leafMatches(k, v, c.shown))).toBe(true);
        if (plan.sumRow !== null) {
          t.columns.forEach((k, j) => {
            const cell = at(plan.sumRow!, plan.columnAt[j]!);
            if (!k.endsWith('_minor') || cell === undefined || cell.type === 's') return;
            expect(parseMinor(cell.shown)).toBe(t.rows.reduce((s, r) => s + (typeof r[k] === 'bigint' ? r[k] : 0n), 0n));
          });
        }
      }
    }
    expect(n).toBeGreaterThan(20);
  });

  it('image: the text drawn on each document carries every fact', () => {
    let tickets = 0;
    for (const fx of ALL) {
      for (const d of analyzeFixture(fx.text).docs) {
        const ticket = isTicketSized(d);
        if (ticket) tickets++;
        const lines = drawnLines(docGrid(d, ticket));
        expect(squash(lines.join('\n')).includes(squash(titleFor(d.kind)))).toBe(true);
        expectFacts(lines.join('\n'), d.record, `${fx.id}/${d.stem}.png`);
      }
    }
    expect(tickets).toBeGreaterThan(50);
  });
});

/** Reads a clean raster back glyph by glyph (regular and bold forms). */
function decodeGrid(l: ReturnType<typeof docGrid>): string[] {
  const r = cleanRaster(l);
  const key = (bits: (x: number, y: number) => boolean): string => {
    let s = '';
    for (let y = 0; y < CELL_H; y++) for (let x = 0; x < CELL_W; x++) s += bits(x, y) ? '#' : '.';
    return s;
  };
  const table = new Map<string, string>();
  for (const ch of fontCharacters()) {
    const g = glyph(ch);
    const on = (x: number, y: number) => x < 5 && g[y]![x] === '#';
    table.set(key(on), ch);
    table.set(key((x, y) => on(x, y) || (x > 0 && on(x - 1, y))), ch);
  }
  const rows: string[] = [];
  for (let row = 0; row < l.rows; row++) {
    let s = '';
    for (let col = 0; col < l.cols; col++) {
      const k = key((x, y) => r.pixels[(row * (CELL_H + 2) + y) * r.width + col * CELL_W + x] === 0);
      s += table.get(k) ?? '?';
    }
    rows.push(s.trimEnd());
  }
  return rows;
}

describe('bitmap font and pixels', { timeout: 60_000 }, () => {
  it('every glyph, regular or bold, is distinct', () => {
    const seen = new Map<string, string>();
    for (const ch of fontCharacters()) {
      const g = glyph(ch).join('');
      expect(seen.get(g), `${ch} and ${seen.get(g)} share a glyph`).toBeUndefined();
      seen.set(g, ch);
    }
  });
  it('the font draws every character of the public fixtures', () => {
    const chars = new Set<string>();
    for (const fx of ALL) for (const ch of fx.text.replace(/^#.*$/gm, '')) if (ch !== '\n' && ch !== '\r') chars.add(ch);
    for (const ch of chars) expect(() => glyph(ch), `U+${ch.codePointAt(0)!.toString(16)}`).not.toThrow();
  });
  it('the pixels of a clean rendering decode back to the drawn text', () => {
    const sample = ALL.filter((_, i) => i % 25 === 0);
    let checked = 0;
    for (const fx of sample) {
      for (const d of analyzeFixture(fx.text).docs.slice(0, 3)) {
        const g = docGrid(d, isTicketSized(d));
        const drawn = drawnLines(g).map((s) => s.replace(/−/g, '-').replace(/–/g, '—'));
        const decoded = decodeGrid(g).filter((_, i) => g.ops.some((op) => op.kind === 'text' && op.row === i));
        expect(decoded).toEqual(drawn);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(5);
  });
});

describe('modalities: eligibility, assignment, served text, determinism', { timeout: 60_000 }, () => {
  it('eligibility follows the content; environment cases stay text', () => {
    for (const fx of ALL) {
      const m = analyzeFixture(fx.text);
      const e = eligibleModalities(m);
      expect(e[0]).toBe('text');
      if (m.environment) expect(e).toEqual(['text']);
      expect(e.includes('image')).toBe(!m.environment && m.docs.length > 0);
      expect(e.includes('xlsx')).toBe(!m.environment && m.tables.length > 0);
    }
  });
  it('assignment is seeded, stays within the eligible set and gives every modality a share', () => {
    const counts: Record<string, number> = { text: 0, pdf: 0, image: 0, xlsx: 0 };
    for (const fx of ALL) {
      const e = eligibleModalities(analyzeFixture(fx.text));
      const m = assignModality(fx.id, sha(fx.text), e);
      expect(assignModality(fx.id, sha(fx.text), e)).toBe(m);
      expect(e).toContain(m);
      counts[m]!++;
    }
    for (const m of MODALITIES) expect(counts[m]).toBeGreaterThan(10);
  });
  it('served text replaces exactly the rendered items and leaves every other field unchanged', () => {
    for (const fx of ALL.filter((_, i) => i % 10 === 0)) {
      const e = eligibleModalities(analyzeFixture(fx.text));
      for (const mod of e.filter((x) => x !== 'image')) {
        const r = renderCase(fx.text, fx.id, mod);
        const orig = parse(fx.text, { intAsBigInt: true }) as Record<string, unknown>;
        const served = parse(r.servedText, { intAsBigInt: true }) as Record<string, unknown>;
        const names = new Set(r.files.map((f) => f.name));
        const replacedTop = new Set(r.files.filter((f) => f.source.kind === 'table').map((f) => f.source.section));
        for (const k of Object.keys(orig)) {
          if (replacedTop.has(k)) expect(served[k]).toEqual({ adjunto: r.files.find((f) => f.source.section === k)!.name });
          else if (!r.files.some((f) => f.source.kind === 'document' && f.source.section === k)) expect(served[k]).toEqual(orig[k]);
        }
        for (const f of r.files.filter((x) => x.source.kind === 'document')) {
          const item = (served[f.source.section] as Array<Record<string, unknown>>)[(f.source as { index: number }).index]!;
          expect(item.adjunto).toBe(f.name);
          expect(names.has(item.adjunto as string)).toBe(true);
        }
        if (mod === 'text') expect(r.servedText).toBe(fx.text);
      }
    }
  });
  it('rendering is byte-for-byte deterministic per case and modality', () => {
    // The fully eligible fixture with the fewest documents (images are the slow part).
    const pick = ALL.filter((fx) => eligibleModalities(analyzeFixture(fx.text)).length === 4)
      .sort((a, b) => analyzeFixture(a.text).docs.length - analyzeFixture(b.text).docs.length)
      .slice(0, 1);
    for (const fx of pick) {
      for (const mod of ['pdf', 'xlsx', 'image'] as const) {
        const a = renderCase(fx.text, fx.id, mod);
        const b = renderCase(fx.text, fx.id, mod);
        expect(b.servedSha256).toBe(a.servedSha256);
        expect(b.files.map((f) => f.sha256)).toEqual(a.files.map((f) => f.sha256));
        // A different case id draws different templates and degradations.
        const c = renderCase(fx.text, `${fx.id}-X`, mod);
        expect(c.files.map((f) => f.sha256)).not.toEqual(a.files.map((f) => f.sha256));
      }
    }
  });
  it('pinned bytes of a synthetic case (same sha256 on every machine)', () => {
    const got = Object.fromEntries((['pdf', 'image', 'xlsx'] as const).map((m) => [m, renderCase(SYNTH, 'KB-F01-SYN-COMUN-P0001', m).files.map((f) => `${f.name}:${f.sha256}`)]));
    expect(got).toMatchInlineSnapshot(`
      {
        "image": [
          "01-ARCH-01.png:452ed0724a7887b7d21f37b0a9e2a12901f2e2d4f1d20be8b24599d1f8aa6250",
          "02-ARCH-02.png:2841a7de8350cf8211f6372eebf7f61bf688d7136d060baa16b0bbad97688f9a",
        ],
        "pdf": [
          "01-ARCH-01.pdf:9f6d2b23a18b34682c318da131b8c82f56e7ebad0f9321f04a78f4b8be927482",
          "02-ARCH-02.pdf:0af7c300c0328b2b60d9dd6bb498f5490b249e2cd8bcf0c5ac05990acc9591a7",
          "bank_statement.pdf:ea717faf2a2a3c1c99c7933af034f788aaa34a6300c647cdb948875084d649d6",
        ],
        "xlsx": [
          "bank_statement.xlsx:4f821552bd728718bb637ab427ff55b1a50997c483a361ab30d7c207cb8bda1c",
        ],
      }
    `);
  });
});
