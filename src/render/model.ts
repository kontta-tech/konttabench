/**
 * Splits a case fixture into what the renderer can turn into files:
 *  - documents: items of a top-level list whose items carry a `type` (invoices, delivery notes, contracts…);
 *  - tables: a top-level list of flat records (registers, ageing lists, payroll summaries), or an object
 *    holding exactly one such list next to scalar fields (bank statement, loan schedule).
 * Everything else (company, policy, taxpayer, scalar figures, environment summary) always stays as text.
 */
import { parse, parseDocument } from 'yaml';
import type { Leaf } from './format';

export type Node = Leaf | Node[] | { [k: string]: Node };
export type Rec = { [k: string]: Node };

export interface DocItem {
  section: string;
  index: number;
  docId?: string;
  kind: string;
  record: Rec;
  /** File stem (no extension), unique in the case. */
  stem: string;
}

export interface TableSection {
  section: string;
  /** Key of the list inside an object section (`movements` in `bank_statement`); undefined for a top-level list. */
  inner?: string;
  header: Array<[string, Leaf]>;
  columns: string[];
  rows: Array<Record<string, Leaf>>;
  stem: string;
}

export interface FixtureModel {
  fixture: Rec;
  company?: { name?: string; tax_id?: string };
  docs: DocItem[];
  tables: TableSection[];
  /** Environment cases (Agent/System tracks) keep their documents behind tools: text only. */
  environment: boolean;
}

const TEXT_ONLY = new Set(['fixture_id', 'canary', 'currency', 'as_of', 'company', 'policy', 'taxpayer', 'workspace']);

export function isLeaf(v: unknown): v is Leaf {
  return typeof v === 'bigint' || typeof v === 'string' || typeof v === 'boolean' || typeof v === 'number';
}
export function isRec(v: unknown): v is Rec {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}
function isFlat(v: unknown): v is Record<string, Leaf> {
  return isRec(v) && Object.values(v).every(isLeaf);
}

function sanitize(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '') || 'doc';
}

function columnsOf(rows: ReadonlyArray<Record<string, Leaf>>): string[] {
  const cols: string[] = [];
  for (const r of rows) for (const k of Object.keys(r)) if (!cols.includes(k)) cols.push(k);
  return cols;
}

export function parseFixture(fixtureText: string): Rec {
  const f = parse(fixtureText, { intAsBigInt: true }) as unknown;
  if (!isRec(f)) throw new Error('fixture is not a mapping');
  return f;
}

export function analyzeFixture(fixtureText: string): FixtureModel {
  const fixture = parseFixture(fixtureText);
  const docs: DocItem[] = [];
  const tables: TableSection[] = [];
  for (const [k, v] of Object.entries(fixture)) {
    if (TEXT_ONLY.has(k)) continue;
    if (Array.isArray(v) && v.length > 0 && v.every(isRec)) {
      const items = v as Rec[];
      if (items.every((x) => typeof x.type === 'string')) {
        items.forEach((record, index) => {
          const docId = typeof record.doc_id === 'string' ? record.doc_id : undefined;
          docs.push({ section: k, index, ...(docId !== undefined ? { docId } : {}), kind: record.type as string, record, stem: '' });
        });
      } else if (items.every(isFlat)) {
        const rows = items as Array<Record<string, Leaf>>;
        tables.push({ section: k, header: [], columns: columnsOf(rows), rows, stem: sanitize(k) });
      }
      continue;
    }
    if (isRec(v)) {
      const lists = Object.entries(v).filter(([, x]) => Array.isArray(x) && x.length > 0 && x.every(isFlat));
      const leaves = Object.entries(v).filter(([, x]) => isLeaf(x)) as Array<[string, Leaf]>;
      if (lists.length === 1 && lists.length + leaves.length === Object.keys(v).length) {
        const [inner, list] = lists[0]!;
        const rows = list as Array<Record<string, Leaf>>;
        tables.push({ section: k, inner, header: leaves, columns: columnsOf(rows), rows, stem: sanitize(k) });
      }
    }
  }
  docs.forEach((d, i) => {
    d.stem = `${String(i + 1).padStart(2, '0')}-${sanitize(d.docId ?? d.kind)}`;
  });
  const company = isRec(fixture.company) ? { name: typeof fixture.company.name === 'string' ? fixture.company.name : undefined, tax_id: typeof fixture.company.tax_id === 'string' ? fixture.company.tax_id : undefined } : undefined;
  return { fixture, ...(company !== undefined ? { company } : {}), docs, tables, environment: 'workspace' in fixture };
}

/**
 * The fixture text the candidate gets with a rendered modality: each rendered document becomes
 * `{doc_id, adjunto: <file>}` and each rendered table `{adjunto: <file>}`; every other line is unchanged.
 */
export function servedFixtureText(fixtureText: string, replaced: { docs: ReadonlyArray<{ item: DocItem; file: string }>; tables: ReadonlyArray<{ table: TableSection; file: string }> }): string {
  const doc = parseDocument(fixtureText, { intAsBigInt: true });
  for (const { item, file } of replaced.docs) {
    doc.setIn([item.section, item.index], doc.createNode(item.docId !== undefined ? { doc_id: item.docId, adjunto: file } : { adjunto: file }));
  }
  for (const { table, file } of replaced.tables) doc.set(table.section, doc.createNode({ adjunto: file }));
  return doc.toString({ lineWidth: 0 });
}
