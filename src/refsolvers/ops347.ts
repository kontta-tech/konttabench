/**
 * Independent solver: annual return of operations with third parties (modelo 347).
 * Own reading of RD 1065/2007: art. 33.1 — declare each person with whom the operations of the calendar year
 * exceeded 3.005,06 € in total; art. 33.2 / 35 — sales and purchases are declared separately per counterparty; the
 * amount is the total consideration including VAT (art. 34.1.d), net of credit notes and returns. A typo in a
 * counterparty's NIF on one row does not make a different person (the same name with an invalid NIF is the same
 * supplier); a row repeated in the register (same number, counterparty and amount) is counted once. If a row's
 * counterparty cannot be identified and assigning it to someone could change what is declared, the documents do
 * not determine the return.
 */
import { cents, readFixture } from './common';
import type { Obj, SolverInput, SolverOutput } from './common';

const THRESHOLD = 300_506n; // 3.005,06 €, RD 1065/2007 art. 33.1 (Gipuzkoa DF 47/2013 art. 41.1, Navarra DF 69/2010 art. 3.1, Álava DF 21/2009 art. 3.1)

/** Spanish CIF check digit (Orden EHA/451/2008 algorithm: sum of even digits + doubled odd digits). */
function validCif(id: string): boolean {
  const m = /^([ABCDEFGHJNPQRSUVW])(\d{7})([0-9A-J])$/.exec(id);
  if (m === null) return /^\d{8}[A-Z]$/.test(id) && 'TRWAGMYFPDXBNJZSQVHLCKE'[Number(id.slice(0, 8)) % 23] === id[8];
  const d = m[2]!;
  let sum = 0;
  for (let k = 0; k < 7; k++) {
    const x = Number(d[k]);
    if (k % 2 === 1) sum += x;
    else {
      const y = 2 * x;
      sum += Math.floor(y / 10) + (y % 10);
    }
  }
  const c = (10 - (sum % 10)) % 10;
  return m[3] === String(c) || m[3] === 'JABCDEFGHI'[c];
}

interface Row {
  number: string;
  name: string;
  taxId: string;
  total: bigint | undefined;
  date: string;
}

function rows(list: unknown, year: number): Row[] {
  const out: Row[] = [];
  const seen = new Set<string>();
  for (const r of (list as Obj[] | undefined) ?? []) {
    const row: Row = { number: String(r.number), name: String(r.counterparty ?? ''), taxId: String(r.tax_id ?? ''), total: cents(r.total_minor), date: String(r.date) };
    if (!row.date.startsWith(`${year}-`)) continue;
    const key = `${row.number}|${row.name}|${String(row.total)}`;
    if (seen.has(key)) continue; // the same register row twice
    seen.add(key);
    out.push(row);
  }
  return out;
}

/** Counterparty key: the valid NIF if the row has one, else the valid NIF seen with the same name, else the name. */
function keyer(all: Row[]): (r: Row) => string | undefined {
  const byName = new Map<string, string>();
  for (const r of all) if (validCif(r.taxId)) byName.set(r.name, r.taxId);
  return (r) => (validCif(r.taxId) ? r.taxId : byName.get(r.name) ?? (r.name !== '' && r.total !== undefined && /[a-z]/i.test(r.name) && !/n\/d|legible|borros/i.test(r.name) ? `name:${r.name}` : undefined));
}

function declared(rs: Row[], key: (r: Row) => string | undefined, extra?: { row: Row; to: string }): bigint {
  const totals = new Map<string, bigint>();
  for (const r of rs) {
    const k = extra?.row === r ? extra.to : key(r);
    if (k === undefined || r.total === undefined) continue;
    totals.set(k, (totals.get(k) ?? 0n) + r.total);
  }
  let s = 0n;
  for (const v of totals.values()) if ((v < 0n ? -v : v) > THRESHOLD) s += v;
  return s;
}

export function solve(input: SolverInput): SolverOutput {
  const f = readFixture(input.fixtureText);
  const year = Number(input.tax_period ?? '2026');
  const sales = rows(f.sales_register, year);
  const purchases = rows(f.purchases_register, year);
  const result: bigint[] = [];
  for (const rs of [sales, purchases]) {
    const key = keyer(rs);
    const unknown = rs.filter((r) => key(r) === undefined);
    if (unknown.some((r) => r.total === undefined)) return { status: 'needs_input', claims: [], reason: 'a register amount is unreadable' };
    const base = declared(rs, key);
    for (const u of unknown) {
      // Does attributing the unidentified row to any known counterparty (or to a new one) change the return?
      const targets = [...new Set(rs.filter((r) => r !== u).map(key).filter((k): k is string => k !== undefined)), 'new'];
      const outcomes = new Set(targets.map((t) => declared(rs, key, { row: u, to: t })));
      if (outcomes.size > 1) return { status: 'needs_input', claims: [], reason: `the counterparty of ${u.number} cannot be identified and decides the threshold` };
    }
    result.push(unknown.length > 0 ? declared(rs, key, { row: unknown[0]!, to: 'new' }) : base);
  }
  return { status: 'completed', claims: [{ metric: 'ops347_sales_declared_total', amount: result[0]! }, { metric: 'ops347_purchases_declared_total', amount: result[1]! }] };
}
