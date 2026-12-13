/**
 * Frozen local law corpus for the tool environment: the official texts already verified in the rule packs, with
 * their exact quoted wording (`verified`) and validity window. Nothing outside the rule packs is served.
 *
 * Citations use the published form `LAW:article[.apartado][.letter]` (see sim/rules/research.ts); a lookup by
 * article returns every verified rule whose citation names that law and article.
 */
import { normaliseCitation } from '../scorers/answerExact';
import type { Rule, RulePack } from '../sim/rules/types';

/** Official instrument → published abbreviation. */
const LAWS: ReadonlyArray<readonly [RegExp, string]> = [
  [/Ley 37\/1992/, 'LIVA'],
  [/Real Decreto 1624\/1992|RIVA/, 'RIVA'],
  [/Ley 27\/2014/, 'LIS'],
  [/Ley 35\/2006|LIRPF/, 'LIRPF'],
  [/Real Decreto 439\/2007|RIRPF/, 'RIRPF'],
  [/Real Decreto 1065\/2007|RGAT/, 'RGAT'],
  [/Real Decreto 1514\/2007|PGC/, 'PGC'],
  [/Real Decreto Legislativo 1\/2010/, 'LSC'],
  [/Decreto Legislativo 1\/2025/, 'TRIGIC'],
  [/Ley Foral 26\/2016/, 'LFIS'],
  [/Decreto Foral Normativo 12\/1993/, 'IVA-VI'],
  [/Norma Foral 7\/1994/, 'IVA-BI'],
  [/Decreto Foral Normativo 3\/2023/, 'IVA-SS'],
  [/Norma Foral 37\/2013/, 'NFIS-VI'],
  [/Norma Foral 11\/2013/, 'NFIS-BI'],
  [/Norma Foral 2\/2014/, 'NFIS-SS'],
  [/Decreto Foral 40\/2014/, 'RIRPF-VI'],
  [/Decreto Foral 47\/2014/, 'RIRPF-BI'],
  [/Decreto Foral 33\/2014/, 'RIRPF-SS'],
  [/Ley 39\/2015/, 'LPAC'],
  [/Ley 58\/2003/, 'LGT'],
  [/Ley 7\/2024/, 'L7-2024'],
];

export interface LawEntry {
  key: string;
  law: string;
  articles: string[];
  rule_id: string;
  source: string;
  url: string;
  text: string;
  effective_from: string;
  effective_to: string;
}

/**
 * Article numbers named in a citation source (e.g. «arts. 163 decies and 163 terdecies» → ['163 decies', '163 terdecies'];
 * «NRV 13ª» → ['nrv13']). Ordinals such as «2º» inside an article reference are not articles.
 */
function articlesOf(source: string): string[] {
  const out = new Set<string>();
  for (const n of source.matchAll(/NRV\s*(\d+)\s*ª/g)) out.add(`nrv${n[1]}`);
  const m = source.match(/arts?\.\s*([^;()]+)/);
  const tail = m?.[1] ?? '';
  for (const part of tail.split(/,|\band\b|\by\b/)) {
    const a = /^(\d+)(?![º°ª\d])(?:\s+(quinquiesdecies|sexiesdecies|septiesdecies|octiesdecies|noniesdecies|quaterdecies|terdecies|duodecies|undecies|decies|unvicies|duovicies|tervicies|vicies|quater|bis|ter))?/.exec(part.trim());
    if (a !== null) out.add(a[2] === undefined ? a[1]! : `${a[1]} ${a[2]}`);
  }
  return [...out];
}

export function buildLawCorpus(pack: RulePack): LawEntry[] {
  const out: LawEntry[] = [];
  for (const r of Object.values(pack.rules) as Rule[]) {
    for (const c of r.citations) {
      const law = LAWS.find(([re]) => re.test(c.source))?.[1];
      if (law === undefined) continue;
      out.push({ key: `${law}:${articlesOf(c.source).join('|')}`, law, articles: articlesOf(c.source), rule_id: r.id, source: c.source, url: c.url, text: r.verified, effective_from: r.effective_from, effective_to: r.effective_to });
    }
  }
  return out;
}

/**
 * `read_law(citation)`: entries whose law matches and whose cited articles include the requested one
 * (`LIVA:75.Dos` → law LIVA, article 75). The apartado narrows nothing: every verified rule on the article is returned.
 */
export function lookupLaw(corpus: readonly LawEntry[], citation: string): LawEntry[] {
  const nrv = /NRV\s*(\d+)/i.exec(citation);
  if (nrv !== null) return corpus.filter((e) => e.law === 'PGC' && e.articles.includes(`nrv${nrv[1]}`));
  const m = /^\s*([A-Za-z0-9-]+)\s*[: ]\s*(?:art(?:ículo)?\.?\s*)?(\d+(?:\s+[a-z]+)?)/i.exec(citation);
  if (m === null) return [];
  const law = m[1]!.toUpperCase();
  const art = m[2]!.toLowerCase().replace(/\s+/g, ' ');
  const artNum = art.split(' ')[0]!;
  return corpus.filter((e) => e.law === law && e.articles.some((a) => a === art || (a.split(' ')[0] === artNum && !art.includes(' '))));
}

export { normaliseCitation };
