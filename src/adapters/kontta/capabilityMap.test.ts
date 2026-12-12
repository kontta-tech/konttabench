import { describe, expect, it } from 'vitest';
import { KONTTA_CAPABILITY_MAP, KONTTA_SCOPES_OF_CAPABILITY } from './capabilityMap';

describe('Kontta capability map', () => {
  it('maps native tools only onto capabilities the D1 cases know, and every target has a scope table entry', () => {
    const targets = new Set(Object.values(KONTTA_CAPABILITY_MAP));
    expect([...targets].sort()).toEqual(['estimate_tax', 'forecast_cashflow', 'get_cash_position', 'get_pnl']);
    for (const t of targets) expect(KONTTA_SCOPES_OF_CAPABILITY[t]?.length, t).toBeGreaterThan(0);
  });

  it('maps gasto_seguro to the cash forecast and leaves unknown tools under their own name', () => {
    expect(KONTTA_CAPABILITY_MAP.gasto_seguro).toBe('forecast_cashflow');
    expect(KONTTA_CAPABILITY_MAP.contabilizar_asiento).toBeUndefined();
  });

  it('CapabilityMap_ContextoTesoreria', () => {
    expect(KONTTA_CAPABILITY_MAP.contexto_tesoreria).toBe('get_cash_position');
  });
});
