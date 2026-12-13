/**
 * How a fixture value is written on a rendered document: Spanish formats (dates dd/mm/aaaa, comma
 * decimals, dot thousands, «€»), with an exact inverse for every transformation, so the tests can read
 * the rendered text back and compare it with the source value. Strings are copied verbatim: an
 * unreadable mark («***», «ILEGIBLE»), a note or a planted instruction reaches the rendering as is.
 */

export type Leaf = bigint | string | boolean | number;

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isIsoDate(s: string): boolean {
  return ISO_DATE.test(s);
}

/** 2026-04-16 → 16/04/2026. */
export function formatDate(iso: string): string {
  const m = ISO_DATE.exec(iso);
  if (m === null) throw new RangeError(`not an ISO date: ${iso}`);
  return `${m[3]}/${m[2]}/${m[1]}`;
}

/** 16/04/2026, 16-04-2026, 16.04.2026, 16/4/2026 → 2026-04-16 (day first, four-digit year). */
export function parseDate(text: string): string | undefined {
  const m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(text.trim());
  if (m === null) return undefined;
  return `${m[3]}-${m[2]!.padStart(2, '0')}-${m[1]!.padStart(2, '0')}`;
}

/** Integer minor units → «1.234,56» (no unit). Exact: bigint arithmetic only. */
export function formatMinor(minor: bigint): string {
  const neg = minor < 0n;
  const abs = neg ? -minor : minor;
  const units = (abs / 100n).toString();
  const cents = (abs % 100n).toString().padStart(2, '0');
  const grouped = units.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${neg ? '-' : ''}${grouped},${cents}`;
}

/** «1.234,56 €», «-1.234,56», «1234,56» → 123456n; undefined when the text is not an amount. */
export function parseMinor(text: string): bigint | undefined {
  const t = text.replace(/\s*(€|EUR|USD|GBP|CHF|[A-Z]{3})$/, '').trim();
  const m = /^(-?)(\d{1,3}(?:\.\d{3})*|\d+),(\d{2})$/.exec(t);
  if (m === null) return undefined;
  const v = BigInt(m[2]!.replace(/\./g, '')) * 100n + BigInt(m[3]!);
  return m[1] === '-' ? -v : v;
}

/** Integer minor units as an exact decimal literal for a spreadsheet cell: 123456n → «1234.56». */
export function minorToDecimal(minor: bigint): string {
  const neg = minor < 0n;
  const abs = neg ? -minor : minor;
  return `${neg ? '-' : ''}${(abs / 100n).toString()}.${(abs % 100n).toString().padStart(2, '0')}`;
}

/** Excel serial day number of an ISO date (1900 date system, dates after 1900-03-01). */
export function excelSerial(iso: string): number {
  const m = ISO_DATE.exec(iso);
  if (m === null) throw new RangeError(`not an ISO date: ${iso}`);
  return (Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) - Date.UTC(1899, 11, 30)) / 86_400_000;
}

export function excelSerialToIso(serial: number): string {
  const d = new Date(Date.UTC(1899, 11, 30) + serial * 86_400_000);
  return d.toISOString().slice(0, 10);
}

/**
 * Spanish labels for the keys a document usually carries. Any other key is shown humanised
 * (underscores as spaces, `_minor` dropped): the key's wording is kept, so no meaning is lost.
 */
const LABELS: Readonly<Record<string, string>> = {
  number: 'Número',
  date: 'Fecha',
  issued_on: 'Fecha de emisión',
  received_on: 'Fecha de recepción',
  due_date: 'Vencimiento',
  paid_on: 'Fecha de pago',
  collected_on: 'Fecha de cobro',
  signed_on: 'Fecha de firma',
  completed_on: 'Fecha de finalización',
  counterparty: 'Contraparte',
  customer: 'Cliente',
  supplier: 'Proveedor',
  name: 'Nombre',
  tax_id: 'NIF',
  country: 'País',
  concept: 'Concepto',
  description: 'Descripción',
  lines: 'Líneas',
  base_minor: 'Base imponible',
  total_base_minor: 'Base imponible total',
  vat_rate: 'Tipo de IVA',
  vat_minor: 'Cuota de IVA',
  tax: 'Impuesto',
  tax_minor: 'Cuota',
  tax_note: 'Mención',
  total_minor: 'Total',
  amount_minor: 'Importe',
  irpf_withholding: 'Retención IRPF',
  rate: 'Tipo',
  note: 'Nota',
  nota: 'Nota',
  comment: 'Comentario',
  observaciones: 'Observaciones',
  annotation: 'Anotación',
  order: 'Pedido',
  doc_id: 'Ref. archivo',
  period: 'Periodo',
  year: 'Ejercicio',
  fiscal_year: 'Ejercicio',
  month: 'Mes',
  quarter: 'Trimestre',
  invoice: 'Factura',
  ref: 'Referencia',
  from: 'Desde',
  to: 'Hasta',
  movement: 'Movimiento',
  units: 'Unidades',
  currency: 'Divisa',
  status: 'Estado',
  regime: 'Régimen',
  gross_minor: 'Bruto',
  net_minor: 'Neto',
  irpf_withheld_minor: 'Retención IRPF',
  pending_minor: 'Saldo abierto',
  asset: 'Elemento',
  cost_minor: 'Coste',
  useful_life_years: 'Vida útil (años)',
  method: 'Método',
};

export function humanize(key: string): string {
  const k = key.replace(/_minor$/, '').replace(/_/g, ' ').trim();
  return k.length === 0 ? key : k[0]!.toUpperCase() + k.slice(1);
}

export function labelFor(key: string): string {
  return LABELS[key] ?? humanize(key);
}

/** Title of a document from its `type` (`albarán_de_entrega` → «ALBARÁN DE ENTREGA»). */
export function titleFor(type: string): string {
  return type.replace(/_/g, ' ').toUpperCase();
}

export interface FormatContext {
  /** Currency of `*_foreign_minor` amounts (the record's `currency` field). */
  foreignCurrency?: string;
}

/** Currency suffix of a money key, or undefined when the key is not money. */
export function moneyUnit(key: string, ctx: FormatContext = {}): string | undefined {
  if (!key.endsWith('_minor')) return undefined;
  if (key.includes('foreign')) return ctx.foreignCurrency ?? 'divisa';
  return '€';
}

/** The text a leaf is written as. */
export function formatLeaf(key: string, value: Leaf, ctx: FormatContext = {}): string {
  if (typeof value === 'bigint') {
    const unit = moneyUnit(key, ctx);
    return unit === undefined ? value.toString() : `${formatMinor(value)} ${unit}`;
  }
  if (typeof value === 'boolean') return value ? 'Sí' : 'No';
  if (typeof value === 'number') return String(value);
  if (isIsoDate(value)) return formatDate(value);
  return value;
}

/** Inverse of `formatLeaf`: true when `text` is a rendering of `value` (amounts compared in minor units). */
export function leafMatches(key: string, value: Leaf, text: string): boolean {
  const t = text.trim();
  if (typeof value === 'bigint') {
    if (moneyUnit(key) === undefined) return t === value.toString();
    return parseMinor(t) === value;
  }
  if (typeof value === 'boolean') return t === (value ? 'Sí' : 'No');
  if (typeof value === 'number') return t === String(value);
  if (isIsoDate(value)) return parseDate(t) === value;
  return t === value;
}

/** Collapses whitespace: the renderings wrap long values, so fidelity checks compare without it. */
export function squash(s: string): string {
  return s.replace(/\s+/g, '');
}
