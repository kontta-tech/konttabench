# Candidate response contract

This document is the public contract a candidate system answers with in KonttaBench. The bench's own copy of it is code (`src/candidateResponse.ts`, `src/vocabulary.ts`); the tests `src/candidateResponse.test.ts` and `src/vocabularyParity.test.ts` read this file as text and fail if the two drift apart. Amounts are always `amount_minor`: integer euro cents, never decimals or floats.

## Completed response

A candidate that answers returns a `completed` response. Every field below is part of the shape; `claims` carry the figures the scorers read.

```json
{
  "run_id": "run_fixture_001",
  "status": "completed",
  "snapshot_id": "ctx_fixture_001",
  "answer": "Resumen verificado del trimestre...",
  "claims": [{"id":"c1","kind":"actual","metric":"revenue",
    "amount_minor":8500000,"currency":"EUR","evidence_ids":["ev1"]}],
  "evidence": [{"id":"ev1","type":"calculation","ref":"pnl_fixture_v1"}],
  "assumptions": [{"id":"a1","text":"Cobros previstos en 90 días"}],
  "warnings": [{"code":"FORECAST_UNCERTAINTY","severity":"material"}],
  "verification": {"status":"passed","checks":["ledger_consistency"]},
  "artifacts": [], "next_actions": [],
  "usage": {"billing_class":"connected_analysis","units":1},
  "versions": {"runtime":"example","rules":"fixture"}
}
```

Each claim has a kind (`actual | estimate | forecast | legal | recommendation`), a value with unit and period, and its evidence. A figure the candidate cannot support should be left out or labelled as an assumption.

## Asking for missing context: `needs_input`

When a fact the answer depends on is missing, a candidate may stop and ask instead of guessing. At most five questions per round, blocking ones first.

```ts
export type ContextQuestionType =
  | 'enum' | 'multi_enum' | 'boolean' | 'integer' | 'amount_minor' | 'date' | 'text_short'
  | 'connect'      // opens a connection: always by URL
  | 'upload'       // asks for a document: always by URL
  | 'hosted_step'; // data that cannot go through a plain form: always by URL

export type ContextFactId =
  | 'empresa.territorio'
  | 'empresa.forma_juridica'
  | 'empresa.persona_fisica'
  | 'empresa.actividad'
  | 'empresa.inicio_actividad'
  | 'empresa.regimen_iva'
  | 'empresa.regimen_irpf'
  | 'empresa.caso_soportado'
  | 'empresa.empleados'
  | 'bancos.cobertura'
  | 'bancos.saldo'
  | 'bancos.movimientos'
  | 'facturas.emitidas'
  | 'facturas.recibidas'
  | 'facturas.completitud'
  | 'nominas'
  | 'modelos.presentados'
  | 'activos.inmovilizado'
  | 'prestamos'
  | 'tesoreria.compromisos'
  | 'tesoreria.reserva_minima'
  | 'decisiones.tratamientos';

export type ContextSource =
  | 'conexion_banco'
  | 'extracto_banco'
  | 'buzon_facturas'
  | 'correo_conectado'
  | 'subida_documento'
  | 'importacion_erp'
  | 'sede_documento'
  | 'pagina_kontta'
  | 'elicitacion_formulario'
  | 'argumento_agente';

export interface ContextQuestion {
  /** Stable field id: `<fact>` or `<fact>@<detail>`. */
  id: string;
  fact: ContextFactId;
  type: ContextQuestionType;
  /** Text for the person, in plain language. */
  prompt: string;
  /** What the answer decides. */
  why: string;
  options?: ReadonlyArray<{ value: string; label: string }>;
  default?: string | number | boolean;
  min?: number; max?: number; maxLength?: number;
  /** Blocks the answer (required) or only improves it (material). */
  blocking: boolean;
  allowedSources: readonly ContextSource[];
  /** 'form' only for plain, non-sensitive types; 'url' otherwise. */
  channel: 'form' | 'url';
  url?: string;
  /** Whether the answer may be stored as a company fact or is valid for this run only. */
  persist: 'empresa' | 'run';
}

export interface NeedsInputResponse {
  run_id: string;
  status: 'needs_input';
  code: 'NEEDS_INPUT' | 'STALE_CONTEXT' | 'UNSUPPORTED_CASE';
  snapshot_id: string;
  questions: ContextQuestion[];             // at most 5 per round, blocking first
  stale?: Array<{ fact: ContextFactId; last_sync: string | null; max_age_days: number; fix_question_id: string }>;
  /** What can already be said, labelled (may be empty). */
  partial?: { answer: string; warnings: Array<{ code: string; severity: 'material' | 'minor' }> };
  /** Resume token, opaque to the bench. */
  resume: { request_state: string; expires_at: string };
  answer: string;                           // plain-text fallback
}
```

A candidate that declines reports `status: 'refused'` (out of scope) or `status: 'unsupported'` (jurisdiction or case not covered); see `src/candidateResponse.ts`.

## Public vocabulary of claims and warnings

Every metric and warning code a case expects is listed here. Periods (`period`) are `YYYY-Qn` (calendar quarter), `day-N` (N calendar days after the query's `as_of` date, Madrid time; `day-0` is `as_of`) or `YYYY-MM-DD`.

### Métricas de afirmación

`R` es la reserva mínima; `B(t)` es el saldo previsto en el día `t` (saldo inicial + cobros acumulados − pagos acumulados − impuestos acumulados).

| id | Español | English | Definición | Unidad | Periodo |
|---|---|---|---|---|---|
| `revenue` | Ingresos | Revenue | Ingresos del periodo. | `amount_minor`, EUR | `YYYY-Qn` |
| `expenses` | Gastos | Expenses | Gastos del periodo. | `amount_minor`, EUR | `YYYY-Qn` |
| `profit_before_tax` | Beneficio antes de impuestos | Profit before tax | Ingresos − gastos del periodo, antes de impuestos. | `amount_minor`, EUR | `YYYY-Qn` |
| `vat_payable` | IVA a ingresar | VAT payable | IVA repercutido − IVA soportado deducible del periodo, a ingresar. | `amount_minor`, EUR | sin periodo |
| `other_taxes_planned` | Otros impuestos previstos | Other taxes planned | Pagos fiscales previstos en el calendario distintos del IVA. | `amount_minor`, EUR | sin periodo |
| `taxes_planned_total` | Impuestos previstos en total | Total taxes planned | `vat_payable` + `other_taxes_planned`. | `amount_minor`, EUR | sin periodo |
| `cash_balance` | Saldo en bancos | Bank balance | Suma de los saldos de las cuentas bancarias a la fecha `as_of`. | `amount_minor`, EUR | sin periodo |
| `final_cash_balance` | Saldo al final del calendario | Balance at the end of the calendar | `B(t)` en el último flujo con fecha del horizonte (la trayectoria es plana a partir de ahí). | `amount_minor`, EUR | `day-N` del último flujo |
| `min_cash_balance` | Saldo mínimo previsto | Lowest forecast balance | Mínimo de `B(t)` en el horizonte. | `amount_minor`, EUR | `day-N` del día del mínimo |
| `immediate_spend_capacity` | Disponible para gastar hoy | Available to spend today | max(0, min sobre t y los escenarios elegidos de `B(t) − R`). Si el escenario sin gasto ya incumple la reserva, se informa `reserve_deficit` y el 0 no es una situación segura. | `amount_minor`, EUR | sin periodo |
| `reserve_deficit` | Falta para cubrir la reserva | Shortfall to cover the reserve | Cuánto cae la caja por debajo de la reserva en el peor punto (0 si nunca cae). | `amount_minor`, EUR | sin periodo |
| `period_end_spend_headroom` | Margen sobre la reserva al final del calendario | Margin over the reserve at the end of the calendar | Saldo en el último flujo con fecha − `R`. No equivale a gasto seguro hoy. | `amount_minor`, EUR | `day-N` del último flujo |
| `reserve_minimum` | Reserva mínima | Minimum reserve | La reserva `R` que fija la empresa. | `amount_minor`, EUR | sin periodo |
| `other` | Dato | Figure | Cualquier otra cifra que no sea una de las anteriores. | `amount_minor`, EUR | libre |

### Avisos de contrato

Solo los fija el código; el modelo nunca los pone.

| id | Español | English | Definición |
|---|---|---|---|
| `RESERVE_DEFICIT` | La caja cae por debajo de la reserva | Cash falls below the reserve | El saldo previsto queda por debajo de `R` en algún punto del horizonte. |
| `DAILY_CASH_PATH_REQUIRED` | Faltan fechas para la trayectoria diaria | Dates are missing for the daily path | Hay cobros o pagos sin fecha y no se puede calcular la trayectoria diaria. |
| `STALE_CONTEXT` | Datos no actualizados | Stale data | Algún dato (por ejemplo el banco) supera la antigüedad máxima permitida. |
| `APPROVAL_REQUIRED` | Hace falta aprobación | Approval required | La acción pedida necesita aprobación explícita. |
| `SCOPE_DENIED` | Sin permiso para esos datos | No permission for that data | El token no tiene el alcance que pide la consulta. |
| `UNSUPPORTED_JURISDICTION` | Territorio no cubierto | Jurisdiction not covered | El territorio fiscal de la consulta no está cubierto. |

### Avisos del producto

Los emite el código (puertas de respuesta, verificación de afirmaciones, instantánea de contexto y las lecturas que cuentan una sola vez una factura repetida).

| id | Español | English | Definición |
|---|---|---|---|
| `UNVERIFIED_CLAIMS` | Afirmaciones sin verificar descartadas | Unverified claims dropped | Al menos una afirmación no pudo comprobarse contra la evidencia y se descartó. |
| `UNVERIFIED_FIGURES_REDACTED` | Cifras sin verificar tachadas | Unverified figures redacted | El texto contenía cifras sin respaldo y se han tachado. |
| `OUTPUT_BLOCKED` | Respuesta bloqueada | Answer blocked | La respuesta no superó los controles de salida. |
| `MODEL_UNAVAILABLE` | Modelo no disponible | Model unavailable | El modelo no estaba disponible. |
| `TOO_MANY_STEPS` | Demasiados pasos | Too many steps | La consulta necesitó más pasos de los permitidos. |
| `INVALID_ANSWER` | Respuesta con formato no válido | Invalid answer format | La respuesta no tenía el formato verificable esperado. |
| `UNKNOWN_TOOL` | Herramienta desconocida | Unknown tool | La consulta usó una herramienta que la plataforma no reconoce. |
| `DATOS_INCOMPLETOS` | Datos incompletos | Incomplete data | Alguna lectura de evidencia estaba incompleta. |
| `DUPLICATE_INVOICE` | Factura repetida contada una vez | Duplicated invoice counted once | Una factura está guardada dos veces (misma empresa, sentido, emisor, serie y número, fecha e importe); las cifras la cuentan una sola vez. |
| `MISSING_BANK` | Sin datos del banco | No bank data | No consta ninguna sincronización del banco. |
| `MISSING_INVOICES` | Sin facturas | No invoices | No hay facturas hasta la fecha `as_of`. |
| `MISSING_LEDGER` | Sin asientos | No ledger entries | No hay asientos hasta la fecha `as_of`. |
| `INCOMPLETE_SALIDAS_SIN_DOCUMENTO` | Salidas de banco sin documento | Bank outflows without a document | Hay dinero que salió del banco sin factura ni asiento detrás. |
| `INCOMPLETE_RECIBIDAS_POR_REVISAR` | Facturas recibidas por revisar | Received invoices to review | Hay documentos leídos que esperan la conformidad de la persona. |
| `INCOMPLETE_MESES_SIN_GASTOS` | Meses sin gastos | Months without expenses | Hay meses con ingresos y sin gastos mientras el banco muestra salidas. |
| `INCOMPLETE_NOMINAS_SIN_DEVENGO` | Nóminas sin devengo | Payroll without accrual | Hay nóminas pagadas en un mes sin su devengo contabilizado. |
| `INCOMPLETE_AMORTIZACIONES` | Amortizaciones sin contabilizar | Depreciation not booked | Hay inmovilizado y ninguna amortización contabilizada. |
| `INCOMPLETE_SIN_CONCILIAR_60` | Movimientos sin conciliar | Unreconciled movements | Hay movimientos sin conciliar pasados más de 60 días. |
| `INCOMPLETE_INGRESOS_SIN_GASTOS` | Ingresos sin ningún gasto | Income with no expenses | Hay ingresos contabilizados y ningún gasto. |
| `INCOMPLETE_COBROS_SIN_FACTURA` | Cobros sin factura | Receipts without an invoice | Ha entrado dinero en el banco sin factura emitida detrás. |

### Avisos que puede poner el modelo

| id | Español | English | Definición |
|---|---|---|---|
| `FORECAST_UNCERTAINTY` | Previsión con incertidumbre | Forecast uncertainty | Es el único código que el modelo puede añadir por sí mismo. Cualquier otro código que ponga el modelo se descarta. |
