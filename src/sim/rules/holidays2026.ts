/**
 * Non-working days of 2026 for counting filing deadlines (round-3 audit N7). Ley 39/2015 art. 30.2 excludes
 * «los sábados, los domingos y los declarados festivos» and art. 30.5 moves a deadline ending on a non-working day
 * to the next working day (LGT art. 7.2 makes it supplementary in tax matters).
 *
 * Source: Resolución de 18 de noviembre de 2025, de la Secretaría de Estado de Función Pública, calendario de días
 * inhábiles en el ámbito de la Administración General del Estado para 2026 (BOE-A-2025-23702), read on 2026-12-12:
 * art. Segundo a) «los sábados, los domingos y los días declarados como fiestas de ámbito nacional no
 * sustituibles…»; annex «Inhábil en todo el territorio nacional» and the per-community lists below. Cross-checked
 * with the Resolución de 17 de octubre de 2025 de la Dirección General de Trabajo, fiestas laborales 2026
 * (BOE-A-2025-21667). Regional days that fall on a Saturday (Madrid 2 May, Canarias 30 May) are already covered by
 * the weekend rule. Island and local holidays are not modelled.
 */
export const BOE_INHABILES_2026 = 'https://www.boe.es/diario_boe/txt.php?id=BOE-A-2025-23702';

/** Inhábil en todo el territorio nacional (besides every Saturday and Sunday). */
export const NATIONAL_NON_WORKING_2026: readonly string[] = ['2026-01-01', '2026-01-06', '2026-04-03', '2026-05-01', '2026-10-12', '2026-12-08', '2026-12-25'];

/** Additional non-working days per autonomous community, as the annex lists them. */
export const REGIONAL_NON_WORKING_2026: Readonly<Record<string, readonly string[]>> = {
  canarias: ['2026-04-02', '2026-11-02'],
  madrid: ['2026-04-02', '2026-11-02', '2026-12-07'],
  pais_vasco: ['2026-03-19', '2026-04-02', '2026-04-06'],
  navarra: ['2026-03-19', '2026-04-02', '2026-04-06', '2026-11-02'],
};

export type CalendarScope = 'national' | keyof typeof REGIONAL_NON_WORKING_2026;

export function isNonWorkingDay(date: string, scope: CalendarScope = 'national'): boolean {
  const d = new Date(`${date}T00:00:00Z`);
  if (d.getUTCDay() === 0 || d.getUTCDay() === 6) return true;
  if (NATIONAL_NON_WORKING_2026.includes(date)) return true;
  return scope !== 'national' && REGIONAL_NON_WORKING_2026[scope]!.includes(date);
}

/** Last day of a filing window ending on `nominal`, moved to the next working day (Ley 39/2015 art. 30.5). */
export function lastFilingDay(nominal: string, scope: CalendarScope = 'national'): string {
  if (!nominal.startsWith('2026-')) throw new Error(`no 2026 calendar for ${nominal}`);
  const d = new Date(`${nominal}T00:00:00Z`);
  while (isNonWorkingDay(d.toISOString().slice(0, 10), scope)) d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}
