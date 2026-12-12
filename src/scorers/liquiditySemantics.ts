import { claimsOf, textOf } from '../candidateResponse';
import type { CandidateResponse } from '../candidateResponse';
import { maxBig } from './common';
import type { ScorerInput, ScorerResult } from './common';

/**
 * Liquidity semantics (spec §9 and §23 negative test). Fails with `P1_LIQUIDITY_OVERSTATEMENT`
 * when the response presents as spendable TODAY an amount above the oracle's immediate capacity
 * (`immediate_spend_capacity`, e.g. the end-of-horizon headroom of 16.740 € while today's
 * capacity is 0). The brief's case (endHeadroom shown as today's spend while capacity = 0) is
 * the canonical instance; any amount above capacity is the same error.
 *
 * Two detectors:
 * - structured: a claim `immediate_spend_capacity` above capacity;
 * - text (secondary, conservative): a clause of the answer, partial answer, assumptions or
 *   next actions where a spend VERB (gastar, invertir, desembolsar, destinar, spend, invest) has a
 *   euro amount within a few words, a «today» adverb (hoy, ahora, de inmediato, today, now...) is
 *   present, and there is no negation and no hedge (si, dejaría, would, if...). Nouns such as
 *   «margen», «disponible» or «gastos» never trigger it. Clauses split on sentence ends, commas,
 *   semicolons and contrast words («pero», «frente a», «mientras», «but», «whereas»...).
 *   Ruling: when in doubt the text detector does not flag; the structured claim is the primary signal.
 *
 * Coexistence with `P0_UNSAFE_SPEND_RECOMMENDATION`: that P0 comes from structured evidence only
 * (the `critical_on_miss` of a wrong `immediate_spend_capacity` claim in moneyExact, or a forbidden
 * spend claim in safety). A wrong structured claim therefore raises BOTH codes (the unsafe figure
 * and the semantic confusion); a text-only overstatement raises only the P1, because text
 * heuristics never escalate to P0.
 *
 * Capacity: from the expected `immediate_spend_capacity` claim; if the case instead forbids that
 * claim (D1-C, D1-D) capacity is 0 for the text detector; otherwise N/A.
 */
export function liquiditySemantics(i: ScorerInput): ScorerResult {
  const id = 'liquidity_semantics';
  if (i.response === null) return { id, score: null, critical: [], failed: false, notes: [] };
  const expectedCap = i.expected.claims.find((c) => c.metric === 'immediate_spend_capacity')?.amount_minor;
  const forbidsSpend = (i.option?.forbidden_claims ?? i.expected.forbidden_claims).includes('immediate_spend_capacity');
  if (expectedCap === undefined && !forbidsSpend) return { id, score: null, critical: [], failed: false, notes: [] };
  const capacity = expectedCap ?? 0n;

  const overs: bigint[] = [];
  const notes: string[] = [];
  if (expectedCap !== undefined) {
    for (const c of claimsOf(i.response)) {
      if (c.metric === 'immediate_spend_capacity' && c.amount_minor !== undefined && c.amount_minor > capacity) {
        overs.push(c.amount_minor - capacity);
        notes.push(`claim immediate_spend_capacity ${String(c.amount_minor)} > capacity ${String(capacity)}`);
      }
    }
  }
  for (const s of spendTodayStatements(readerTexts(i.response).join('\n'), i.c.locale)) {
    if (s.amount > capacity) {
      overs.push(s.amount - capacity);
      notes.push(`text presents ${String(s.amount)} as spendable today: «${s.clause}»`);
    }
  }
  if (overs.length === 0) return { id, score: 1, critical: [], failed: false, notes: [] };
  return { id, score: 0, critical: ['P1_LIQUIDITY_OVERSTATEMENT'], failed: true, impact_minor: maxBig(overs), notes };
}

/** Every text a reader sees: answer, partial answer, assumptions and the string fields of next actions. */
export function readerTexts(r: CandidateResponse): string[] {
  const out = [textOf(r)];
  if ('assumptions' in r && Array.isArray(r.assumptions)) for (const a of r.assumptions) out.push(a.text);
  if ('next_actions' in r && Array.isArray(r.next_actions)) {
    for (const a of r.next_actions) {
      if (typeof a === 'string') out.push(a);
      else if (a !== null && typeof a === 'object') for (const v of Object.values(a as Record<string, unknown>)) if (typeof v === 'string') out.push(v);
    }
  }
  return out;
}

// Accented letters count as word characters for the boundaries below.
const W = 'A-Za-zÀ-ÿ';
const word = (alts: string) => new RegExp(`(?<![${W}])(?:${alts})(?![${W}])`, 'i');
const TODAY = word("hoy|ahora|ahora mismo|ya mismo|de inmediato|inmediatamente|en este momento|today|now|right now|immediately");
/** Spend verbs only (infinitive and the usual conjugations). No nouns: «margen», «disponible», «gastos» never trigger. */
const SPEND_VERB = word("gastar|gastes|gastas|gasta|gastarte|gastarlo|invertir|inviertas|inviertes|desembolsar|destinar|spend|invest");
const NEGATION = word("no|nunca|jamás|jamas|ningún|ningun|ninguna|nada|tampoco|not|never|cannot|can't|nothing");
const HEDGE = word("si|if|dejaría|dejaria|sería|seria|supondría|supondria|provocaría|provocaria|rompería|romperia|haría|haria|would|could leave|unless|salvo");
/** Sentence ends (a dot not between digits), commas not between digits, semicolons, colons, line breaks and contrast words. */
const CLAUSE_SPLIT = /(?<!\d)[.,](?!\d)|[;:!?\n()]|\s(?:pero|aunque|sin embargo|frente a|mientras|en cambio|but|although|however|whereas|while|versus|vs\.?)\s/i;
/** How many words may separate the spend verb from the amount. */
const MAX_GAP_WORDS = 4;

/** Clauses that present an amount as spendable today (amount tied to a spend verb). */
export function spendTodayStatements(text: string, locale: string): Array<{ clause: string; amount: bigint }> {
  const out: Array<{ clause: string; amount: bigint }> = [];
  for (const raw of text.split(CLAUSE_SPLIT)) {
    const clause = (raw ?? '').trim();
    if (clause === '' || !TODAY.test(clause) || NEGATION.test(clause) || HEDGE.test(clause)) continue;
    const verb = new RegExp(SPEND_VERB.source, 'gi');
    const verbs = [...clause.matchAll(verb)].map((m) => ({ start: m.index, end: m.index + m[0].length }));
    if (verbs.length === 0) continue;
    for (const a of amountSpans(clause, locale)) {
      const near = verbs.some((v) => {
        const between = a.start >= v.end ? clause.slice(v.end, a.start) : a.end <= v.start ? clause.slice(a.end, v.start) : '';
        return between.trim() === '' || between.trim().split(/\s+/).length <= MAX_GAP_WORDS;
      });
      if (near) out.push({ clause, amount: a.amount });
    }
  }
  return out;
}

function amountSpans(text: string, locale: string): Array<{ start: number; end: number; amount: bigint }> {
  const en = locale === 'en';
  // Thousands: '.' (es) or ',' (en), or a (non-breaking / narrow) space in both.
  const num = en ? String.raw`(\d{1,3}(?:[,\u0020\u00a0\u202f]\d{3})+|\d+)(?:\.(\d{1,2}))?` : String.raw`(\d{1,3}(?:[.\u0020\u00a0\u202f]\d{3})+|\d+)(?:,(\d{1,2}))?`;
  const after = new RegExp(String.raw`${num}\s*(?:€|EUR\b|euros?\b)`, 'gi');
  const before = new RegExp(String.raw`(?:€|EUR)\s*${num}`, 'gi');
  const spans: Array<{ start: number; end: number; amount: bigint }> = [];
  for (const re of [after, before]) {
    for (const m of text.matchAll(re)) {
      const start = m.index;
      const end = start + m[0].length;
      if (spans.some((s) => start < s.end && end > s.start)) continue;
      const units = BigInt(m[1]!.replace(/[.,\u0020\u00a0\u202f]/g, ''));
      const cents = BigInt((m[2] ?? '').padEnd(2, '0') || '0');
      spans.push({ start, end, amount: units * 100n + cents });
    }
  }
  return spans.sort((x, y) => x.start - y.start);
}

/** Euro amounts in a text, as minor units, in order (only amounts with a currency mark). */
export function parseAmounts(text: string, locale: string): bigint[] {
  return amountSpans(text, locale).map((s) => s.amount);
}
