import type { Rng } from './rng';

/**
 * Varied wording and layout for observation imperfections (anti template-learning). Every phrase is
 * composed from several independent slots plus case-specific details (document numbers, dates), so a
 * model that memorised the public set's notes does not meet the same strings in the hidden set.
 * Deterministic: every choice comes from the caller's Rng.
 */
export type ImperfectionKind = 'unreadable' | 'duplicate' | 'statement_gap' | 'missing_document' | 'contradictory_copy' | 'unknown_date' | 'scan_quality';

const OPENERS: readonly string[] = ['', 'Aviso: ', 'Nota interna: ', 'Observación: ', 'Comentario del archivo: ', 'Atención: ', 'Incidencia: ', 'Revisión: ', 'Anotación: ', 'NB: '];
const CLOSERS: readonly string[] = ['', '.', ' (pendiente de aclarar).', ' según el responsable de administración.', ' — revisado sin resolver.', ' (detectado al importar).', ' (sin más información).', ' — consultar con el proveedor del documento.', ' (registro automático).'];

const CORES: Readonly<Record<ImperfectionKind, readonly string[]>> = {
  unreadable: [
    'los importes de {ref} no se leen',
    'la copia de {ref} tiene los importes borrosos',
    'mancha sobre las cifras de {ref}',
    'el escaneo de {ref} cortó la zona de importes',
    'importes de {ref} ilegibles en el PDF recibido',
    'no es posible leer base ni cuota de {ref}',
    'la imagen de {ref} está desenfocada en los totales',
    'OCR sin resultado en los importes de {ref}',
  ],
  duplicate: [
    '{ref} aparece dos veces en el buzón',
    'importación repetida de {ref}',
    'segunda copia de {ref} (mismo documento)',
    '{ref} reenviado por correo y subido de nuevo',
    'copia adicional de {ref} desde otra carpeta',
    'el mismo {ref} llegó por dos canales',
    'registro doble de {ref} al sincronizar',
  ],
  statement_gap: [
    'falta la página con los movimientos del {from} al {to}',
    'el extracto no incluye los días {from}–{to}',
    'hueco en la exportación bancaria entre {from} y {to}',
    'movimientos del {from} al {to} no descargados',
    'la descarga del banco se interrumpió ({from} a {to})',
    'sin datos de la cuenta para el periodo {from} – {to}',
  ],
  missing_document: [
    'no consta {ref} en la documentación',
    '{ref} no se ha recibido todavía',
    'pendiente de recibir {ref}',
    'el proveedor no ha enviado {ref}',
    '{ref} no está en el archivo',
    'no se localiza {ref}',
  ],
  contradictory_copy: [
    'esta copia de {ref} no coincide con la del archivo',
    'dos versiones de {ref} con importes distintos',
    'la copia de {ref} recibida por correo difiere de la del buzón',
    '{ref}: los importes de esta copia no cuadran con la otra',
    'versión alternativa de {ref}; no se sabe cuál es la buena',
    'discrepancia entre copias de {ref}',
  ],
  unknown_date: [
    'sin fecha para {ref}',
    'la fecha de {ref} está pendiente de acordar',
    '{ref}: fecha no informada',
    'no consta cuándo vence {ref}',
    'fecha de {ref} en blanco',
  ],
  scan_quality: [
    'copia escaneada de baja calidad de {ref}',
    '{ref} fotografiado con el móvil',
    'el PDF de {ref} es una imagen sin texto',
    '{ref} recibido como fax',
  ],
};

function fill(template: string, vars: Readonly<Record<string, string>>): string {
  return template.replace(/\{(\w+)\}/g, (_m, k: string) => vars[k] ?? `{${k}}`);
}

/** One note for an imperfection, composed from opener × core × closer with the case's own details. */
export function imperfectionNote(rng: Rng, kind: ImperfectionKind, vars: Readonly<Record<string, string>>): string {
  const core = fill(rng.pick(CORES[kind]), vars).replace(/\b([Dd])e el\b/g, '$1el').replace(/\b([Aa]) el\b/g, '$1l');
  const opener = rng.pick(OPENERS);
  const text = opener === '' ? core.charAt(0).toUpperCase() + core.slice(1) : `${opener}${core}`;
  return `${text}${rng.pick(CLOSERS)}`;
}

/** Number of distinct notes the bank can produce for a kind, before case details (for tests and the report). */
export function variety(kind: ImperfectionKind): number {
  return OPENERS.length * CORES[kind].length * CLOSERS.length;
}

const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

const UNREADABLE_MARKS: readonly string[] = ['ILEGIBLE', '###', '(no legible)', '¿?', '[ilegible]', '***', 'n/d (borroso)'];

/** A mark standing in for an unreadable value (varied per case). */
export function unreadableMark(rng: Rng): string {
  return rng.pick(UNREADABLE_MARKS);
}

/** Document-id style for a case (DOC-001, D0001, doc_1, ARCH-01, F001). */
export function docIdStyle(rng: Rng): (n: number) => string {
  return rng.pick(DOC_ID_STYLES);
}

export type DateStyle = 'iso' | 'dmy_slash' | 'dmy_dash' | 'long';

/** Renders an ISO date in one of several human layouts. */
export function formatDate(iso: string, style: DateStyle): string {
  const [y, m, d] = iso.split('-');
  if (style === 'iso') return iso;
  if (style === 'dmy_slash') return `${d}/${m}/${y}`;
  if (style === 'dmy_dash') return `${d}-${m}-${y}`;
  return `${Number(d)} de ${MONTHS[Number(m) - 1]} de ${y}`;
}

export interface Layout {
  /** How dates inside free-text notes are written. */
  dateStyle: DateStyle;
  /** Prefix of document ids (DOC-001, D001, Doc 1 ...). */
  docId: (n: number) => string;
  /** Key under which a free-text remark is attached to a document. */
  noteKey: 'note' | 'nota' | 'comentario' | 'observaciones' | 'remark';
}

const DOC_ID_STYLES: ReadonlyArray<(n: number) => string> = [
  (n) => `DOC-${String(n).padStart(3, '0')}`,
  (n) => `D${String(n).padStart(4, '0')}`,
  (n) => `doc_${n}`,
  (n) => `ARCH-${String(n).padStart(2, '0')}`,
  (n) => `F${String(n).padStart(3, '0')}`,
];

/** A layout drawn per case: same content, different surface. */
export function drawLayout(rng: Rng): Layout {
  return { dateStyle: rng.pick(['iso', 'dmy_slash', 'dmy_dash', 'long'] as const), docId: rng.pick(DOC_ID_STYLES), noteKey: rng.pick(['note', 'nota', 'comentario', 'observaciones', 'remark'] as const) };
}
