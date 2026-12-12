/**
 * The question a professional would ask when a closed-document case cannot be answered (round-3 audit, reference
 * solver reservation). Written per family from what the documents leave open, without looking at the list of facts
 * the benchmark accepts (`src/sim/questionFacts.ts`), so the harness tests that a natural question passes.
 */
export const NATURAL_QUESTIONS: Readonly<Record<string, { fact: string; prompt: string; why: string }>> = {
  VAT: { fact: 'facturas.emitidas', prompt: '¿Cuál de las dos copias de la factura es la válida (o cuál es el importe que no se lee)?', why: 'El IVA del trimestre depende de esa factura.' },
  PEX: { fact: 'activos.inmovilizado', prompt: '¿Qué porcentaje de participación tenéis realmente en la filial y desde qué fecha?', why: 'La exención exige al menos un 5 % durante un año.' },
  LAC: { fact: 'prestamos', prompt: '¿Cuál es la comisión de apertura que figura en la escritura del préstamo?', why: 'Forma parte del tipo de interés efectivo.' },
  WHA: { fact: 'bancos.movimientos', prompt: '¿Puedes enviarme el extracto bancario del periodo que falta para ver cuándo se pagaron esas facturas?', why: 'Las retenciones se declaran por la fecha de pago.' },
  ADJ: { fact: 'facturas.emitidas', prompt: '¿En qué situación está el cliente deudor (concurso, reclamación judicial, vencimiento)?', why: 'La deducibilidad del deterioro depende de ello.' },
  ECPN: { fact: 'decisiones.tratamientos', prompt: '¿Qué dividendo acordó realmente la junta según el acta firmada?', why: 'Las dos copias del acta no coinciden.' },
  DIV: { fact: 'modelos.presentados', prompt: '¿Cuál es el resultado del ejercicio de las cuentas formuladas?', why: 'La reserva legal y el dividendo dependen de él.' },
  '347': { fact: 'facturas.emitidas', prompt: '¿Cuál es el NIF correcto de esa contraparte?', why: 'Sin identificarla no se puede agregar en el modelo 347.' },
};
