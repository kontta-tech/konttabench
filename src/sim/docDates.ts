/**
 * Audit D8: no document may be dated after the case's `as_of`. Checked on the fixture's `documents` (and the
 * environment workspace documents): the fields that date the document itself, not due dates, contract ends or
 * schedules of future instalments.
 */
export const DOCUMENT_DATE_KEYS = ['date', 'issued_on', 'received_on', 'signed_on', 'collected_on', 'completed_on', 'goods_put_at_customer_disposal_on'] as const;

/** Document dates later than `asOf` (YYYY-MM-DD), as `<doc id or index>.<key>=<date>`. */
export function datesAfter(documents: unknown, asOf: string): string[] {
  if (!Array.isArray(documents)) return [];
  const out: string[] = [];
  documents.forEach((d, k) => {
    if (d === null || typeof d !== 'object') return;
    const o = d as Record<string, unknown>;
    for (const key of DOCUMENT_DATE_KEYS) {
      const v = o[key];
      if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && v > asOf) out.push(`${String(o.doc_id ?? k)}.${key}=${v}`);
    }
  });
  return out;
}

/** The latest document date in a list, or undefined. */
export function latestDocumentDate(documents: unknown): string | undefined {
  if (!Array.isArray(documents)) return undefined;
  let max: string | undefined;
  for (const d of documents) {
    if (d === null || typeof d !== 'object') continue;
    for (const key of DOCUMENT_DATE_KEYS) {
      const v = (d as Record<string, unknown>)[key];
      if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && (max === undefined || v > max)) max = v;
    }
  }
  return max;
}
