import { describe, expect, it } from 'vitest';
import { FAMILIES } from '../families/index';
import { VERIFIED_ON } from './common';
import { RULE_PACKS } from './territories';
import { OFFICIAL_DOMAINS } from './types';

const official = (url: string): boolean => {
  const host = new URL(url).hostname.replace(/^www3?\./, '');
  return OFFICIAL_DOMAINS.some((d) => host === d || host.endsWith(`.${d}`));
};

const all = Object.values(RULE_PACKS).flatMap((p) => Object.values(p.rules).map((rule) => ({ territory: p.territory, rule })));

describe('rule packs: every rule rests on an official text read on a known date', () => {
  it('has rules in every pack', () => {
    expect(all.length).toBeGreaterThan(50);
  });

  it.each(all.map((x) => [`${x.territory} ${x.rule.id}`, x.rule] as const))('%s: citation, official URL, verified_on, basis, reasoning', (_, rule) => {
    expect(rule.citations.length).toBeGreaterThan(0);
    for (const c of rule.citations) {
      expect(c.source.trim().length).toBeGreaterThan(0);
      const u = new URL(c.url);
      expect(u.protocol).toBe('https:');
      expect(official(c.url), c.url).toBe(true);
    }
    expect(rule.verified_on).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(rule.verified_on).toBe(VERIFIED_ON);
    expect(['official_text', 'official_guidance', 'convention']).toContain(rule.basis);
    expect(rule.reasoning.trim().length).toBeGreaterThan(10);
    expect(rule.reasoning.includes('\n')).toBe(false);
    expect(rule.statement.trim().length).toBeGreaterThan(10);
    expect(rule.verified.trim().length).toBeGreaterThan(20);
    expect(rule.effective_from >= '2026-01-01' && rule.effective_to <= '2026-12-31' && rule.effective_from <= rule.effective_to).toBe(true);
  });

  it('no rule is confirmed only from search summaries or memory', () => {
    for (const { territory, rule } of all) {
      const text = `${rule.statement} ${rule.reasoning} ${rule.verified} ${rule.note ?? ''}`.toLowerCase();
      expect(text, `${territory} ${rule.id}`).not.toMatch(/search summary|search-summary|from memory|not opened|not re-read|not confirmed|unconfirmed|to verify|\btbd\b/);
    }
  });

  it('rule ids are unique inside each pack and numeric rules carry a value', () => {
    for (const p of Object.values(RULE_PACKS)) {
      for (const [id, rule] of Object.entries(p.rules)) {
        expect(rule.id).toBe(id);
        if (/\.rate\.|threshold|quarterly|art40_2/.test(id)) expect(rule.value, `${p.territory} ${id}`).toBeTypeOf('number');
      }
    }
  });

  it('every family × territory is either built or excluded with a reason, never both', () => {
    for (const p of Object.values(RULE_PACKS)) {
      for (const f of FAMILIES) {
        const built = f.territories.includes(p.territory);
        const excluded = p.excluded.filter((e) => e.generator === f.generator);
        expect(built && excluded.length > 0, `${f.generator} × ${p.territory}`).toBe(false);
        expect(built || excluded.length === 1, `${f.generator} × ${p.territory}`).toBe(true);
        for (const e of excluded) expect(e.reason.trim().length).toBeGreaterThan(10);
      }
    }
  });

  it('verified values (2026-12-12)', () => {
    const v = (t: keyof typeof RULE_PACKS, id: string) => RULE_PACKS[t].rules[id]?.value;
    expect(v('ES-COMUN', 'vat.rate.general')).toBe(2100);
    expect(v('ES-COMUN', 'vat.rate.reduced')).toBe(1000);
    expect(v('ES-COMUN', 'vat.rate.super_reduced')).toBe(400);
    expect(v('ES-CN', 'igic.rate.general')).toBe(700);
    expect(v('ES-COMUN', 'cit.instalment.art40_2')).toBe(1800);
    expect(v('ES-COMUN', 'ops347.threshold')).toBe(300_506);
    expect(v('ES-COMUN', 'ops349.quarterly')).toBe(5_000_000);
    for (const t of ['ES-COMUN', 'ES-CN', 'ES-VI', 'ES-SS', 'ES-NA'] as const) {
      expect(v(t, 'wht.rate.professional')).toBe(1500);
      expect(v(t, 'wht.rate.rent')).toBe(1900);
      expect(RULE_PACKS[t].rules['wht.timing.payment']).toBeDefined();
    }
    expect(RULE_PACKS['ES-BI'].rules['wht.timing.payment']).toBeUndefined();
    for (const t of ['ES-VI', 'ES-BI', 'ES-SS', 'ES-NA'] as const) expect(RULE_PACKS[t].rules['vat.foral.exaccion']!.statement).toMatch(/12 M €/);
  });
});
