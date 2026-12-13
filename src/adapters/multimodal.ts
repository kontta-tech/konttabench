/**
 * Multimodal user message for the OpenAI-compatible chat API that OpenRouter exposes. Without attachments
 * the message is the plain string it always was (text runs keep their exact bytes). With attachments it is
 * a list of content parts: the text, then each file preceded by a one-line label carrying its name and doc_id.
 *
 *  - PNG images go as `image_url` parts (base64 data URL).
 *  - PDFs go as `file` parts (base64 data URL, OpenRouter's documented PDF input) by default; `pdf: 'text'`
 *    is the documented fallback for models without file input: the PDF's text layer, read from the same bytes.
 *  - XLSX has no content-part type in the API: the workbook is sent as a text view of its cells as shown
 *    (empty cells, merged ranges and text-stored numbers kept), read from the same bytes. Agent and System
 *    participants get the real .xlsx through `konttabench export`.
 */
import { inflateRawSync } from 'node:zlib';
import { extractPdfText } from '../render/pdf';
import { readXlsx, xlsxToText } from '../render/xlsx';
import type { Attachment } from '../types';

export type ContentPart = { type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } } | { type: 'file'; file: { filename: string; file_data: string } };

export interface AttachmentOptions {
  /** How PDFs are sent: as a file part (default) or as their extracted text layer. */
  pdf?: 'file' | 'text';
}

export const ATTACHMENT_NOTE =
  'Algunos documentos se entregan como archivos adjuntos (PDF, imagen o hoja de cálculo). En el YAML aparecen como «adjunto: <nombre del archivo>» y su contenido va a continuación, cada uno precedido de su nombre.';

const dataUrl = (media: string, bytes: Uint8Array): string => `data:${media};base64,${Buffer.from(bytes).toString('base64')}`;

export function attachmentParts(atts: readonly Attachment[], o: AttachmentOptions = {}): ContentPart[] {
  const parts: ContentPart[] = [];
  for (const a of atts) {
    const label = `Adjunto ${a.name}${a.doc_id !== undefined ? ` (doc_id ${a.doc_id})` : ''}`;
    if (a.media_type === 'image/png') {
      parts.push({ type: 'text', text: `${label}:` }, { type: 'image_url', image_url: { url: dataUrl(a.media_type, a.bytes) } });
    } else if (a.media_type === 'application/pdf') {
      if ((o.pdf ?? 'file') === 'file') parts.push({ type: 'text', text: `${label}:` }, { type: 'file', file: { filename: a.name, file_data: dataUrl(a.media_type, a.bytes) } });
      else parts.push({ type: 'text', text: `${label} (capa de texto del PDF):\n${extractPdfText(a.bytes)}` });
    } else if (a.media_type.includes('spreadsheetml')) {
      parts.push({ type: 'text', text: `${label} (hoja de cálculo, celdas tal como se muestran; columnas separadas por « | »):\n${xlsxToText(readXlsx(a.bytes, (d) => new Uint8Array(inflateRawSync(d))))}` });
    } else {
      throw new Error(`attachment ${a.name}: unsupported media type ${a.media_type}`);
    }
  }
  return parts;
}

/** The user message: the plain string without attachments, content parts with them. */
export function userContent(text: string, atts: readonly Attachment[] | undefined, o: AttachmentOptions = {}): string | ContentPart[] {
  if (atts === undefined || atts.length === 0) return text;
  return [{ type: 'text', text: `${text}\n\n${ATTACHMENT_NOTE}` }, ...attachmentParts(atts, o)];
}

/** Rough size of a message for budget estimates: text length; an image counts as 6,000 characters, a PDF page too. */
export function contentChars(c: string | ContentPart[] | null): number {
  if (c === null) return 0;
  if (typeof c === 'string') return c.length;
  return c.reduce((s, p) => {
    if (p.type === 'text') return s + p.text.length;
    if (p.type === 'image_url') return s + 6_000;
    const pages = (Buffer.from(p.file.file_data.split(',')[1] ?? '', 'base64').toString('latin1').match(/\/Type \/Page /g) ?? []).length;
    return s + 6_000 * Math.max(1, pages);
  }, 0);
}
