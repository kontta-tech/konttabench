/**
 * Full article texts for `read_law`, extracted from the BOE consolidated PDFs (text layer, pdftotext -layout) and
 * frozen in `lawTexts.json` by `scripts/law-texts.mjs`. Only laws whose consolidated PDF was read are covered;
 * the rest keep the quoted wording of the rule packs.
 */
import data from './lawTexts.json';

export interface LawTextSource {
  law: string;
  boe: string;
  last_modified: string;
  url: string;
}
export interface LawTexts {
  sources: LawTextSource[];
  /** `LAW|article` (e.g. `LIVA|75`, `PGC|nrv13`) → full text as printed. */
  articles: Record<string, string>;
}
export const LAW_TEXTS = data as LawTexts;

const NOISE = /^(\s*BOLETÍN OFICIAL DEL ESTADO|\s*LEGISLACIÓN CONSOLIDADA|\s*Página \d+)/;

/** Text of one article (`163 terdecies`) or PGC valuation norm (`nrv13`) from a consolidated text. */
export function extractArticle(text: string, article: string): string | undefined {
  const lines = text.split('\n');
  let start = -1;
  let endRe: RegExp;
  if (article.startsWith('nrv')) {
    const n = Number(article.slice(3));
    const head = new RegExp(`^${n}\\.ª [A-ZÁÉÍÓÚ]`);
    // The valuation norms are the second part; skip the index (dotted leaders) and the first part.
    start = lines.findIndex((l, i) => i > 1500 && head.test(l) && !l.includes('. . .'));
    endRe = new RegExp(`^(${n + 1}\\.ª [A-ZÁÉÍÓÚ]|TERCERA PARTE|Tercera parte)`);
  } else {
    const esc = article.replace(/ /g, '\\s+');
    const head = new RegExp(`^\\s*Artículo ${esc}\\.(\\s|$)`);
    start = lines.findIndex((l) => head.test(l) && !l.includes('. . .'));
    endRe = /^\s*(Artículo \d+|CAPÍTULO|TÍTULO|Sección \d|Disposición (adicional|transitoria|derogatoria|final))/;
  }
  if (start < 0) return undefined;
  const out: string[] = [];
  for (let i = start; i < lines.length; i++) {
    const l = lines[i]!;
    if (i > start && endRe.test(l)) break;
    if (NOISE.test(l)) continue;
    out.push(l.replace(/\s+$/, ''));
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

/** Full text of `LAW:article` (`LIVA:75.Dos` → `LIVA|75`; `PGC:NRV 13ª` → `PGC|nrv13`), with its consolidated source. */
export function fullArticle(citation: string): { key: string; text: string; source: LawTextSource } | undefined {
  const nrv = /^\s*PGC\s*[: ]\s*NRV\s*(\d+)/i.exec(citation);
  const m = nrv !== null ? undefined : /^\s*([A-Za-z]+)\s*[: ]\s*(?:art(?:ículo)?\.?\s*)?(\d+(?:\s+[a-z]+)?)/i.exec(citation);
  const law = nrv !== null ? 'PGC' : m?.[1]?.toUpperCase();
  const art = nrv !== null ? `nrv${nrv[1]}` : m?.[2]?.toLowerCase().replace(/\s+/g, ' ');
  if (law === undefined || art === undefined) return undefined;
  const key = `${law}|${art}`;
  const text = LAW_TEXTS.articles[key] ?? LAW_TEXTS.articles[`${law}|${art.split(' ')[0]}`];
  const source = LAW_TEXTS.sources.find((s) => s.law === law);
  return text === undefined || source === undefined ? undefined : { key: LAW_TEXTS.articles[key] !== undefined ? key : `${law}|${art.split(' ')[0]}`, text, source };
}
