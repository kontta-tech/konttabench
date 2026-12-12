/** Round-3 audit N7: deadlines move past weekends and public holidays; the 2026 calendar table agrees. */
import { describe, expect, it } from 'vitest';
import { isNonWorkingDay, lastFilingDay } from './holidays2026';
import { DEADLINES_2026 } from './wave8';

/** Nominal last day of each window (the norm's day count), before any move. */
const NOMINAL: Record<string, string> = {
  '303|2025-Q4': '2026-01-30', '303|2026-Q1': '2026-04-20', '303|2026-Q2': '2026-07-20', '303|2026-Q3': '2026-10-20',
  '111|2025-Q4': '2026-01-20', '111|2026-Q1': '2026-04-20', '111|2026-Q2': '2026-07-20', '111|2026-Q3': '2026-10-20',
  '202|2026-1P': '2026-04-20', '202|2026-2P': '2026-10-20', '202|2026-3P': '2026-12-20', '200|2025': '2026-07-25',
  '420|2026-Q1': '2026-04-20', '420|2026-Q2': '2026-07-20', '420|2026-Q3': '2026-10-20',
};

describe('2026 non-working days (BOE-A-2025-23702)', () => {
  it('weekends, national holidays and regional ones per community', () => {
    expect(isNonWorkingDay('2026-04-03')).toBe(true); // Viernes Santo, national
    expect(isNonWorkingDay('2026-04-02')).toBe(false); // Jueves Santo is regional
    expect(isNonWorkingDay('2026-04-02', 'madrid')).toBe(true);
    expect(isNonWorkingDay('2026-04-06', 'pais_vasco')).toBe(true);
    expect(isNonWorkingDay('2026-11-02', 'canarias')).toBe(true);
    expect(isNonWorkingDay('2026-11-02', 'pais_vasco')).toBe(false);
    expect(isNonWorkingDay('2026-12-06')).toBe(true); // Sunday
  });

  it('a deadline on a holiday moves to the next working day, past a following weekend too', () => {
    expect(lastFilingDay('2026-12-25')).toBe('2026-12-28'); // Friday holiday → Monday
    expect(lastFilingDay('2026-01-06')).toBe('2026-01-07');
    expect(lastFilingDay('2026-04-02', 'navarra')).toBe('2026-04-07'); // Thu, Fri, weekend, Easter Monday
    expect(lastFilingDay('2026-04-02')).toBe('2026-04-02');
    expect(lastFilingDay('2026-12-07', 'madrid')).toBe('2026-12-09'); // 7 regional, 8 national
  });

  it('reproduces every moved-window date of the 2026 calendar the oracles use (OSS 369 windows do not move)', () => {
    for (const [k, nominal] of Object.entries(NOMINAL)) expect(lastFilingDay(nominal, k.startsWith('420') ? 'canarias' : 'national'), k).toBe(DEADLINES_2026[k]);
    expect(Object.keys(DEADLINES_2026).filter((k) => NOMINAL[k] === undefined).every((k) => k.startsWith('369|'))).toBe(true);
  });
});
