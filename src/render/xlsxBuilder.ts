/**
 * Spreadsheet export of a table section with the mess of a real export, all of it seeded and all of it
 * still unambiguous to a careful reader: a merged title row, the section's header fields, a stray empty
 * column, amounts sometimes stored as text («1.234,56» or «1.234,56 €»), dates mixed between real date
 * cells and text in day-first formats (16/04/2026, 16-4-2026), and a sum row clearly labelled as such.
 * No value is computed except that sum, which is exact (bigint) and covers only numeric amounts.
 */
import type { Rng } from '../sim/rng';
import { tableColumns, tableHeaderFields, tableTitle } from './content';
import type { Leaf } from './format';
import { excelSerial, formatDate, formatLeaf, formatMinor, isIsoDate, minorToDecimal, moneyUnit } from './format';
import type { TableSection } from './model';
import type { Cell, Sheet } from './xlsx';
import { colName, writeXlsx } from './xlsx';

export interface XlsxPlan {
  /** Row index (0-based) of the column-label row. */
  headerRow: number;
  /** Sheet column of each table column (the stray empty column shifts the ones after it). */
  columnAt: number[];
  strayColumn: number | null;
  sumRow: number | null;
}

function valueCell(key: string, v: Leaf, rng: Rng, foreign?: string): Cell {
  if (typeof v === 'bigint') {
    const unit = moneyUnit(key, foreign !== undefined ? { foreignCurrency: foreign } : {});
    if (unit === undefined) return { t: 'n', v: v.toString(), style: 'int' };
    if (unit !== '€') return { t: 's', v: `${formatMinor(v)} ${unit}` };
    const r = rng.int(1, 100);
    if (r <= 70) return { t: 'n', v: minorToDecimal(v), style: 'money' };
    if (r <= 88) return { t: 's', v: formatMinor(v) };
    return { t: 's', v: `${formatMinor(v)} €` };
  }
  if (typeof v === 'string' && isIsoDate(v)) {
    const r = rng.int(1, 100);
    if (r <= 60) return { t: 'n', v: String(excelSerial(v)), style: 'date' };
    if (r <= 85) return { t: 's', v: formatDate(v) };
    const [y, m, d] = v.split('-');
    return { t: 's', v: `${Number(d)}-${Number(m)}-${y}` };
  }
  return { t: 's', v: formatLeaf(key, v) };
}

export function buildTableSheet(t: TableSection, rng: Rng): { sheet: Sheet; plan: XlsxPlan } {
  const cols = tableColumns(t);
  const stray = cols.length >= 2 && rng.chance(7, 10) ? rng.int(1, cols.length - 1) : null;
  const columnAt = cols.map((_, j) => (stray !== null && j >= stray ? j + 1 : j));
  const width = cols.length + (stray !== null ? 1 : 0);
  const rows: Array<Array<Cell | undefined>> = [];
  const merges: string[] = [];
  rows.push([{ t: 's', v: tableTitle(t), style: 'title' }]);
  merges.push(`A1:${colName(Math.max(1, width - 1))}1`);
  for (const f of tableHeaderFields(t)) {
    const v = t.header.find(([k]) => k === f.key)![1];
    rows.push([{ t: 's', v: `${f.label}:`, style: 'bold' }, valueCell(f.key, v, rng)]);
  }
  rows.push([]);
  const headerRow = rows.length;
  const hdr: Array<Cell | undefined> = [];
  cols.forEach((c, j) => {
    hdr[columnAt[j]!] = { t: 's', v: c.label, style: 'bold' };
  });
  rows.push(hdr);
  const sums = cols.map(() => 0n as bigint | null);
  for (const r of t.rows) {
    const row: Array<Cell | undefined> = [];
    t.columns.forEach((k, j) => {
      const v = r[k];
      if (v === undefined) return;
      const cell = valueCell(k, v, rng, typeof r.currency === 'string' ? r.currency : undefined);
      row[columnAt[j]!] = cell;
      if (cols[j]!.money && moneyUnit(k) === '€') {
        if (typeof v === 'bigint' && sums[j] !== null) sums[j] = sums[j]! + v;
        else sums[j] = null;
      }
    });
    rows.push(row);
  }
  let sumRow: number | null = null;
  const summable = cols.map((c, j) => c.money && moneyUnit(c.key) === '€' && sums[j] !== null);
  if (summable.some(Boolean) && rng.chance(7, 10)) {
    rows.push([]);
    sumRow = rows.length;
    const row: Array<Cell | undefined> = [{ t: 's', v: 'Suma de las filas anteriores', style: 'bold' }];
    cols.forEach((_, j) => {
      if (summable[j] && columnAt[j]! > 0) row[columnAt[j]!] = { t: 'n', v: minorToDecimal(sums[j]!), style: 'money' };
    });
    rows.push(row);
  }
  const widths = Array.from({ length: width }, (_, i) => {
    const j = columnAt.indexOf(i);
    return j < 0 ? 3 : Math.min(60, Math.max(10, cols[j]!.label.length + 2, ...t.rows.map((r) => formatLeaf(t.columns[j]!, r[t.columns[j]!] ?? '').length + 2)));
  });
  const name = tableTitle(t).replace(/[\\/?*[\]:]/g, ' ').slice(0, 31);
  return { sheet: { name, rows, merges, widths }, plan: { headerRow, columnAt, strayColumn: stray, sumRow } };
}

export function renderTableXlsx(t: TableSection, rng: Rng): { bytes: Uint8Array; plan: XlsxPlan } {
  const { sheet, plan } = buildTableSheet(t, rng);
  return { bytes: writeXlsx([sheet]), plan };
}
