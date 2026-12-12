/**
 * Ordinary company paperwork that carries no VAT, withholding or booking effect for the period: e-mails, service
 * contracts, quotes (some with VAT shown, still not invoices), purchase orders, unvalued delivery notes, minutes,
 * circulars and maintenance reports. It looks like the relevant documents' neighbours, with no giveaway wording
 * (round-2 audit R6); ids are assigned by the caller with the same scheme as every other document.
 */
import { ymd } from '../sim/dates';
import { pctHalfUp } from '../sim/money';
import type { Rng } from '../sim/rng';
import type { WorkspaceDocument } from './workspace';

const TOPICS = ['renovación del dominio web', 'cambio de horario de verano', 'pedido de material de oficina', 'formación en prevención de riesgos', 'reunión de planificación comercial', 'mantenimiento del ascensor', 'feria sectorial de otoño', 'encuesta de satisfacción de clientes', 'protocolo de teletrabajo', 'inventario del almacén', 'actualización del antivirus', 'plan de vacaciones', 'cambio de proveedor de café', 'auditoría de calidad ISO', 'campaña de marketing en redes', 'revisión de la flota', 'calendario laboral', 'política de contraseñas'];
const PEOPLE = ['Ane', 'Iker', 'Lucía', 'Mateo', 'Nerea', 'Pablo', 'Saioa', 'Hugo', 'Aitana', 'Unai', 'Carmen', 'Jonay'];
const SUPPLIERS = ['Suministros Arana SL', 'Ofimática Lur SL', 'Mantenimientos Ebro SA', 'Gráficas Itsaso SL', 'Transportes Garoa SL', 'Limpiezas Mendi SL', 'Formación Abiadura SL', 'Climatización Haize SL'];
const KINDS = ['correo', 'contrato_de_servicio', 'presupuesto', 'pedido', 'albaran_de_entrega', 'acta_de_reunion', 'circular_interna', 'parte_de_mantenimiento'] as const;

/** `notAfter` (YYYY-MM-DD): no noise document is dated after the case's reference date (audit D8). */
export function noiseDocuments(rng: Rng, year: number, count: number, idPrefix: string, notAfter = `${year}-12-31`): WorkspaceDocument[] {
  const out: WorkspaceDocument[] = [];
  for (let i = 0; i < count; i++) {
    const kind = rng.pick(KINDS);
    const topic = rng.pick(TOPICS);
    let date = ymd(year, rng.int(1, 12), rng.int(1, 28));
    if (date > notAfter) date = ymd(year, rng.int(1, Math.max(1, Number(notAfter.slice(5, 7)))), rng.int(1, Math.min(28, Number(notAfter.slice(8, 10)))));
    if (date > notAfter) date = notAfter;
    const who = `${rng.pick(PEOPLE)} (${rng.pick(['administración', 'comercial', 'almacén', 'dirección', 'sistemas'])})`;
    const supplier = rng.pick(SUPPLIERS);
    const base = BigInt(rng.int(20_000, 900_000));
    let title: string;
    let body: Record<string, unknown>;
    if (kind === 'correo') {
      title = `Correo: ${topic}`;
      body = { from: who, subject: topic, text: rng.pick([`Os paso el resumen de ${topic}. Lo vemos en la reunión del lunes.`, `Recordad que queda pendiente ${topic}. Avisadme si necesitáis algo.`, `Adjunto la información sobre ${topic} que pidió dirección.`]) };
    } else if (kind === 'presupuesto') {
      title = `Presupuesto de ${supplier}: ${topic}`;
      body = { supplier, number: `P-${rng.int(1000, 9999)}`, subject: topic, status: rng.pick(['pendiente de aprobar', 'rechazado', 'caducado']), lines: [{ concept: topic, base_minor: base, tax: 'IVA 21 %', tax_minor: pctHalfUp(base, 2100) }], valid_until: date };
    } else if (kind === 'pedido') {
      title = `Pedido a ${supplier}`;
      body = { supplier, number: `PED-${rng.int(100, 999)}`, subject: topic, estimated_amount_minor: base, status: rng.pick(['enviado', 'pendiente de confirmar']) };
    } else if (kind === 'albaran_de_entrega') {
      title = `Albarán de ${supplier}`;
      body = { supplier, number: `ALB-${rng.int(1000, 9999)}`, goods: topic, units: rng.int(1, 40), valued: false };
    } else if (kind === 'contrato_de_servicio') {
      title = `Contrato de servicio: ${topic}`;
      body = { supplier, subject: topic, term: rng.pick(['anual, renovable', 'seis meses', 'indefinido con preaviso de un mes']), fee: 'según tarifa vigente; se factura aparte' };
    } else {
      title = `${kind.replace(/_/g, ' ').replace(/^./, (x) => x.toUpperCase())}: ${topic}`;
      body = { owner: who, subject: topic, status: rng.pick(['archivado', 'informativo', 'en curso']) };
    }
    out.push({ id: `${idPrefix}${String(i + 1).padStart(4, '0')}`, type: kind, title, date, body });
  }
  return out;
}
