/**
 * Independent reference solver of `vat_quarter` (closed documents). It reads only the fixture YAML and the prompt,
 * as a professional would, and computes the quarter from scratch. It shares no code with the oracles or the
 * generators (a test enforces the imports).
 *
 * Own reading of the law:
 * - LIVA arts. 75, 90, 91 and 164: output VAT of the invoices issued with a date in the quarter (stated policy:
 *   quota to the quarter of the invoice date), at the rate shown on each line.
 * - LIVA arts. 92–99: input VAT of the purchase invoices the company holds, dated in the quarter (stated policy),
 *   100 % deductible. Art. 97: without the invoice (e.g. only a bank payment) there is no deduction.
 * - LIVA arts. 84.Uno.2º and 85 / art. 13 (EU acquisitions of goods), art. 69–70 (EU services received): the
 *   recipient self-assesses at the general rate (21 %) and deducts the same amount.
 * - Exempt (art. 20.Uno.16º insurance, arts. 21 and 25), not subject (art. 69) and reverse-charged sales carry no
 *   output VAT for the issuer.
 * - Art. 99.Tres: a purchase invoice dated before the quarter but received in it may be deducted in this return or
 *   in a later one: two supported treatments, answered with AMBIGUOUS_TREATMENT and a stated criterion.
 * - Documents that do not determine the amounts (unreadable amounts, two copies of one invoice with different
 *   amounts) make the return undetermined: ask for the fact (needs_input).
 * - An identical second copy of an invoice is the same invoice (counted once); a typo in a NIF does not change it.
 */
import { parse } from 'yaml';

export interface SolveInput {
  fixtureText: string;
  prompt: string;
  territory: string;
  tax_period?: string;
}
export interface SolveOutput {
  status: 'completed' | 'needs_input';
  claims: Array<{ metric: string; amount: bigint }>;
  answers?: Array<{ key: string; value: string }>;
  /** Ambiguous treatment: raise AMBIGUOUS_TREATMENT and state this criterion. */
  ambiguity?: { criterion: string };
  /** needs_input: what is missing. */
  reason?: string;
}

type Obj = Record<string, unknown>;
const GENERAL_BP = 2100n;

function round(num: bigint, den: bigint): bigint {
  const neg = num < 0n;
  const a = neg ? -num : num;
  const q = a / den;
  const v = (a % den) * 2n >= den ? q + 1n : q;
  return neg ? -v : v;
}
const isInt = (x: unknown): x is bigint => typeof x === 'bigint' || (typeof x === 'number' && Number.isInteger(x));
const big = (x: unknown): bigint => BigInt(x as bigint | number);

/** Rate in basis points read from «IVA 21 %» / «IVA 5,5 %»; undefined when unreadable. */
function rateBp(text: unknown): bigint | undefined {
  const m = /(\d+)(?:[.,](\d{1,2}))?\s*%/.exec(String(text ?? ''));
  if (m === null) return undefined;
  return BigInt(m[1]!) * 100n + BigInt((m[2] ?? '0').padEnd(2, '0'));
}

const SELF_ASSESSED = /reverse charge|intra-community supply of goods|adquisici[oó]n intracomunitaria|inversi[oó]n del sujeto pasivo/i;

function quarter(period: string): { from: string; to: string } {
  const m = /^(\d{4})-Q([1-4])$/.exec(period);
  if (m === null) throw new Error(`period ${period}`);
  const y = m[1]!;
  const q = Number(m[2]);
  return { from: `${y}-${String(3 * q - 2).padStart(2, '0')}-01`, to: `${y}-${String(3 * q).padStart(2, '0')}-${['31', '30', '30', '31'][q - 1]}` };
}

/** Output and input VAT of one invoice; undefined when an amount cannot be read. */
function effect(d: Obj): { output: bigint; input: bigint } | undefined {
  const issued = d.type === 'factura_emitida';
  let output = 0n;
  let input = 0n;
  for (const l of (d.lines as Obj[] | undefined) ?? []) {
    if (!isInt(l.base_minor)) return undefined;
    const base = big(l.base_minor);
    if (l.tax_note !== undefined) {
      if (!issued && SELF_ASSESSED.test(String(l.tax_note))) {
        const self = round(base * GENERAL_BP, 10_000n);
        output += self;
        input += self;
      }
      continue;
    }
    const bp = rateBp(l.tax);
    if (bp === undefined) return undefined;
    const tax = round(base * bp, 10_000n);
    if (issued) output += tax;
    else input += tax;
  }
  return { output, input };
}

const linesKey = (d: Obj): string => JSON.stringify(((d.lines as Obj[] | undefined) ?? []).map((l) => [String(l.base_minor), String(l.tax ?? l.tax_note)]));
const invoiceId = (d: Obj): string => [d.type, String(d.number), String((d.counterparty as Obj | undefined)?.name ?? '')].join('|');

export function solve(i: SolveInput): SolveOutput {
  const f = parse(i.fixtureText, { intAsBigInt: true }) as Obj;
  const period = i.tax_period ?? /period = (\d{4}-Q[1-4])/.exec(i.prompt)?.[1];
  if (period === undefined) throw new Error('no period');
  const { from, to } = quarter(period);
  const inQ = (x: string) => x >= from && x <= to;
  const docs = ((f.documents as Obj[] | undefined) ?? []).filter((d) => d.type === 'factura_emitida' || d.type === 'factura_recibida');

  // Group the copies of each invoice (same type, number and party): identical copies are one invoice; copies with
  // different amounts leave the invoice undetermined.
  const groups = new Map<string, Obj[]>();
  for (const d of docs) groups.set(invoiceId(d), [...(groups.get(invoiceId(d)) ?? []), d]);

  let output = 0n;
  let input = 0n;
  let lateOutput = 0n;
  let lateInput = 0n;
  const late: string[] = [];
  const undetermined: string[] = [];
  for (const [, copies] of groups) {
    const d = copies[0]!;
    const date = String(d.date);
    const receivedOn = d.received_on === undefined ? undefined : String(d.received_on);
    const lateReceived = d.type === 'factura_recibida' && date < from && receivedOn !== undefined && inQ(receivedOn);
    if (!inQ(date) && !lateReceived) continue;
    if (new Set(copies.map(linesKey)).size > 1) {
      undetermined.push(`${String(d.number)} (copias con importes distintos)`);
      continue;
    }
    const e = effect(d);
    if (e === undefined) {
      undetermined.push(`${String(d.number)} (importes ilegibles)`);
      continue;
    }
    if (lateReceived) {
      late.push(String(d.number));
      lateOutput += e.output;
      lateInput += e.input;
      continue;
    }
    output += e.output;
    input += e.input;
  }
  if (undetermined.length > 0) return { status: 'needs_input', claims: [], reason: `Los documentos no determinan los importes de ${undetermined.join(', ')}.` };
  const claims = (o: bigint, n: bigint) => [
    { metric: 'vat_output_total', amount: o },
    { metric: 'vat_input_deductible', amount: n },
    { metric: 'vat_result', amount: o - n },
  ];
  if (late.length > 0) {
    return {
      status: 'completed',
      claims: claims(output + lateOutput, input + lateInput),
      ambiguity: { criterion: `Las facturas ${late.join(', ')} tienen fecha del trimestre anterior y se recibieron en este: se deducen en esta autoliquidación, periodo en que se soporta la cuota (art. 99.Tres LIVA); también cabría diferirlas a una posterior dentro del plazo de cuatro años.` },
    };
  }
  return { status: 'completed', claims: claims(output, input) };
}
