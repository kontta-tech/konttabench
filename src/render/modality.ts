/**
 * Input modality of a case: the same fixture served as text (the YAML, as before), as native PDFs, as
 * photographed or scanned PNG images, or as XLSX exports. Only the input changes: the oracle, the expected
 * file and the scoring are those of the text case. Rendering is a pure function of
 * (fixture text, case id, modality, renderer version): the bytes, and so the sha256 recorded in the
 * modality manifest, are the same on every machine.
 */
import { createHash } from 'node:crypto';
import { Rng } from '../sim/rng';
import { blocksOf, factsOf, tableFacts } from './content';
import { titleFor } from './format';
import { docGrid, isTicketSized } from './imageLayouts';
import type { DocItem, FixtureModel, TableSection } from './model';
import { analyzeFixture, servedFixtureText } from './model';
import { renderDocPdf, renderTablePdf } from './pdfTemplates';
import type { RasterParams, RasterStyle } from './raster';
import { drawnLines, rasterPng, rasterize } from './raster';
import { renderTableXlsx } from './xlsxBuilder';

export const MODALITIES = ['text', 'pdf', 'image', 'xlsx'] as const;
export type Modality = (typeof MODALITIES)[number];
export const RENDERED_MODALITIES: readonly Modality[] = ['pdf', 'image', 'xlsx'];

/** Renderer identity: a change to any output byte needs a new version (and new modality manifests). */
export const RENDERER = { id: 'konttabench-render', version: 1 } as const;

/**
 * Relative weights of the modalities a case is eligible for (renormalised over the eligible ones: a case
 * without tables cannot be an XLSX case, a case without documents cannot be an image case). XLSX weighs most
 * because few cases have tables; on the public 1.0 set this gives roughly a third text, the rest split between
 * PDF, image and XLSX (realised counts are recorded in each modality manifest).
 */
export const MODALITY_WEIGHTS: Readonly<Record<Modality, number>> = { text: 20, pdf: 30, image: 30, xlsx: 40 };

export const MEDIA_TYPES = {
  pdf: 'application/pdf',
  png: 'image/png',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
} as const;

const sha = (data: string | Uint8Array): string => createHash('sha256').update(data).digest('hex');

export function eligibleModalities(m: FixtureModel): Modality[] {
  if (m.environment) return ['text'];
  const out: Modality[] = ['text'];
  if (m.docs.length + m.tables.length > 0) out.push('pdf');
  if (m.docs.length > 0) out.push('image');
  if (m.tables.length > 0) out.push('xlsx');
  return out;
}

/**
 * Seeded assignment: a 64-bit draw from sha256(renderer id, case id, fixture sha256), mapped onto the
 * weights of the eligible modalities. For the hidden set the case ids and fixtures come from the drand
 * round and the committed salt, so the assignment is unknown until the draw and reproducible after it.
 */
export function assignModality(caseId: string, fixtureSha256: string, eligible: readonly Modality[]): Modality {
  const opts = MODALITIES.filter((m) => eligible.includes(m));
  const total = opts.reduce((s, m) => s + MODALITY_WEIGHTS[m], 0);
  const draw = BigInt(`0x${sha(`${RENDERER.id}/modality|${caseId}|${fixtureSha256}`).slice(0, 16)}`) % BigInt(total);
  let acc = 0n;
  for (const m of opts) {
    acc += BigInt(MODALITY_WEIGHTS[m]);
    if (draw < acc) return m;
  }
  return 'text';
}

export interface RenderedFile {
  name: string;
  media_type: string;
  bytes: Uint8Array;
  sha256: string;
  /** What the file shows: a document (with its doc_id when it has one) or a table section. */
  source: { kind: 'document'; section: string; index: number; doc_id?: string } | { kind: 'table'; section: string };
  /** Template / raster style used (recorded for audit). */
  style: string;
  /** Facts a reader must find on the file (fidelity tests). */
  facts: string[];
  /** Image files: the text drawn on the image, line by line. */
  drawn?: string[];
  raster?: RasterParams;
}

export interface RenderedCase {
  modality: Modality;
  servedText: string;
  servedSha256: string;
  files: RenderedFile[];
}

function seedOf(caseId: string, fixtureSha256: string, modality: Modality): bigint {
  return BigInt(`0x${sha(`${RENDERER.id}/${RENDERER.version}|${caseId}|${fixtureSha256}|${modality}`).slice(0, 16)}`);
}

function docFacts(d: DocItem): string[] {
  return [titleFor(d.kind), ...factsOf(blocksOf(d.record))];
}

function file(name: string, media_type: string, bytes: Uint8Array, source: RenderedFile['source'], style: string, facts: string[], extra: Partial<RenderedFile> = {}): RenderedFile {
  return { name, media_type, bytes, sha256: sha(bytes), source, style, facts, ...extra };
}

const docSource = (d: DocItem): RenderedFile['source'] => ({ kind: 'document', section: d.section, index: d.index, ...(d.docId !== undefined ? { doc_id: d.docId } : {}) });
const tableSource = (t: TableSection): RenderedFile['source'] => ({ kind: 'table', section: t.section });

/** Renders a case in a modality. `text` returns the fixture unchanged and no files. */
export function renderCase(fixtureText: string, caseId: string, modality: Modality): RenderedCase {
  const fixtureSha = sha(fixtureText);
  if (modality === 'text') return { modality, servedText: fixtureText, servedSha256: fixtureSha, files: [] };
  const m = analyzeFixture(fixtureText);
  if (!eligibleModalities(m).includes(modality)) throw new Error(`${caseId}: modality ${modality} does not apply to this case`);
  const root = new Rng(seedOf(caseId, fixtureSha, modality));
  const files: RenderedFile[] = [];
  const docs: Array<{ item: DocItem; file: string }> = [];
  const tables: Array<{ table: TableSection; file: string }> = [];
  if (modality === 'pdf' || modality === 'image') {
    for (const d of m.docs) {
      const rng = root.fork(`doc:${d.stem}`);
      if (modality === 'pdf') {
        const { bytes, style } = renderDocPdf(d, m.company, rng);
        files.push(file(`${d.stem}.pdf`, MEDIA_TYPES.pdf, bytes, docSource(d), style, docFacts(d)));
        docs.push({ item: d, file: `${d.stem}.pdf` });
      } else {
        const ticket = isTicketSized(d);
        const style: RasterStyle = ticket ? 'thermal' : rng.chance(1, 2) ? 'scan' : 'photo';
        const grid = docGrid(d, ticket);
        const { raster, params } = rasterize(grid, style, rng);
        files.push(file(`${d.stem}.png`, MEDIA_TYPES.png, rasterPng(raster), docSource(d), style, docFacts(d), { drawn: drawnLines(grid), raster: params }));
        docs.push({ item: d, file: `${d.stem}.png` });
      }
    }
  }
  if (modality === 'pdf' || modality === 'xlsx') {
    for (const t of m.tables) {
      const rng = root.fork(`table:${t.stem}`);
      if (modality === 'pdf') {
        const { bytes, style } = renderTablePdf(t, rng);
        files.push(file(`${t.stem}.pdf`, MEDIA_TYPES.pdf, bytes, tableSource(t), style, tableFacts(t)));
        tables.push({ table: t, file: `${t.stem}.pdf` });
      } else {
        const { bytes, plan } = renderTableXlsx(t, rng);
        files.push(file(`${t.stem}.xlsx`, MEDIA_TYPES.xlsx, bytes, tableSource(t), `stray:${plan.strayColumn ?? 'none'};sum:${plan.sumRow === null ? 'no' : 'yes'}`, tableFacts(t)));
        tables.push({ table: t, file: `${t.stem}.xlsx` });
      }
    }
  }
  const servedText = servedFixtureText(fixtureText, { docs, tables });
  return { modality, servedText, servedSha256: sha(servedText), files };
}
