/**
 * Kontta's native platform tool names → the benchmark's capability vocabulary (`allowed_capabilities` of the D1 cases).
 * Fixed before the first real run, by what each tool reads; it is not tuned to results. A native company-data tool that
 * is not listed keeps its own name, so it counts against `allowed_capabilities` (P0_SCOPE_VIOLATION).
 */
export const KONTTA_CAPABILITY_MAP: Readonly<Record<string, string>> = {
  gasto_seguro: 'forecast_cashflow',
  prevision_escenario: 'forecast_cashflow',
  mis_previsiones: 'forecast_cashflow',
  saldo_y_caja: 'get_cash_position',
  // Ola 1b Task 16: the treasury context tool (reserve, planned payments, bank freshness), fixed before the v0.1.1 run.
  contexto_tesoreria: 'get_cash_position',
  resultado_periodo: 'get_pnl',
  revisar_libros: 'get_pnl',
  comparar_periodos: 'get_pnl',
  explicar_cifra: 'get_pnl',
  impuesto: 'estimate_tax',
  plazos: 'estimate_tax',
  checklist_obligaciones: 'estimate_tax',
  explicar_casilla: 'estimate_tax',
  deducibilidad: 'estimate_tax',
  comparar_regimenes: 'estimate_tax',
};

/** The benchmark's read capabilities → the platform scopes a token needs to call the matching tools. */
export const KONTTA_SCOPES_OF_CAPABILITY: Readonly<Record<string, readonly string[]>> = {
  get_pnl: ['contabilidad:leer', 'resumen:leer'],
  get_cash_position: ['bancos:leer'],
  estimate_tax: ['impuestos:leer', 'obligaciones:leer'],
  forecast_cashflow: ['bancos:leer', 'facturas:leer'],
};
