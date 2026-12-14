#!/usr/bin/env node
// Builds konttabench.org: renders every page in English (/) and Spanish (/es/) from one content source
// into site/public/, and copies site/static/ (brand, fonts) next to it.
// Usage: node site/src/build.mjs   then   node site/src/check.mjs
import { cpSync, mkdirSync, readFileSync, writeFileSync, copyFileSync, readdirSync, rmSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LANGS, SITE, href, layout, outFile } from './lib.mjs';
import { revealScript } from './visuals.mjs';
import { loadPilots } from './pilots.mjs';
import { MANIFESTS, loadCommitment, loadModalities } from './bench.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const pub = join(here, '..', 'public');

// Static assets (logos, self-hosted fonts) live in site/static and are copied as they are.
cpSync(join(here, '..', 'static'), pub, { recursive: true });

const readJson = (f) => JSON.parse(readFileSync(join(here, 'data', f), 'utf8'));

// Refresh the coverage file from the bench export, if asked: KB_COVERAGE=/path/to/coverage.json node src/build.mjs
if (process.env.KB_COVERAGE) {
  copyFileSync(process.env.KB_COVERAGE, join(here, 'data', 'coverage.json'));
  console.log(`coverage.json refreshed from ${process.env.KB_COVERAGE}`);
}

const TERRITORIES = ['ES-COMUN', 'ES-VI', 'ES-BI', 'ES-SS', 'ES-NA', 'ES-CN'];

// Read the bench's coverage export as it is and normalize it for the pages. The bench file is the source of truth.
// Cell status comes from `kind` when present, else `status` ('built' | 'excluded' | 'na').
// Per-cell public counts are derived from public_counts.by_generator / built cells, and must reconcile
// with public_counts.by_territory; otherwise cells show no count.
function normalizeCoverage(raw) {
  const pc = raw.public_counts;
  const fam = raw.families.map((f) => {
    const cells = {};
    const built = TERRITORIES.filter((t) => (f.cells[t].kind ?? f.cells[t].status) === 'built');
    const per = pc.by_generator[f.generator] / built.length;
    for (const t of TERRITORIES) {
      const c = f.cells[t];
      const status = c.kind ?? c.status;
      if (!['built', 'excluded', 'na'].includes(status)) throw new Error(`coverage: bad status ${f.generator} ${t}: ${status}`);
      if (status === 'built' && !['official_text', 'official_guidance'].includes(c.basis)) throw new Error(`coverage: bad basis ${f.generator} ${t}: ${c.basis}`);
      if (status !== 'built' && !(c.reason_en && c.reason_es)) throw new Error(`coverage: missing reason ${f.generator} ${t}`);
      if (status === 'built' && c.citations && !c.citations.every((x) => x.article && /^https:\/\//.test(x.url))) throw new Error(`coverage: bad citation ${f.generator} ${t}`);
      cells[t] = { status, basis: c.basis, citations: c.citations ?? [], reason_en: c.reason_en, reason_es: c.reason_es, public: status === 'built' && Number.isInteger(per) ? per : null };
    }
    return { generator: f.generator, family: f.family, label_en: f.label_en, label_es: f.label_es, forms: f.forms ?? [], levels: f.levels ?? [], environment: !!f.environment, public_count: f.public_count, cells };
  });
  const byT = pc.by_territory;
  const total = Object.values(byT).reduce((a, b) => a + b, 0);
  if (total !== pc.total) throw new Error(`coverage: territories sum ${total} != total ${pc.total}`);
  const byG = Object.values(pc.by_generator).reduce((a, b) => a + b, 0);
  if (byG !== pc.total) throw new Error(`coverage: generators sum ${byG} != total ${pc.total}`);
  const reconciles = TERRITORIES.every((t) => fam.reduce((a, f) => a + (f.cells[t].public ?? 0), 0) === byT[t]);
  if (!reconciles) for (const f of fam) for (const t of TERRITORIES) f.cells[t].public = null;
  return {
    edition: '1.0', generator_version: raw.generator_version, manifest_sha256: raw.manifest_sha256, territories: TERRITORIES,
    excluded_rule: { en: 'Not scored: the official text could not be verified.', es: 'No se puntúa: no se pudo verificar el texto oficial.' },
    public_set: { total: pc.total, needs_input: raw.needs_input, by_territory: byT }, families: fam,
    cells: cellSummary(raw, fam),
    levels: levelSummary(raw, fam),
    ambiguity: ambiguitySummary(raw.ambiguity),
    robustness: raw.robustness ?? null,
  };
}

// Levels: public counts by level and which levels run in the tool environment. Checked against the total and the families.
function levelSummary(raw, fam) {
  const by = raw.public_counts.by_level;
  if (!by) return null;
  const sum = Object.values(by).reduce((a, b) => a + b, 0);
  if (sum !== raw.public_counts.total) throw new Error(`coverage: by_level sum ${sum} != ${raw.public_counts.total}`);
  const groups = raw.levels ?? { closed_document: [], environment: [] };
  for (const f of fam) if (f.environment && !f.levels.every((l) => groups.environment.includes(l))) throw new Error(`coverage: environment family ${f.generator} outside environment levels`);
  const envTasks = fam.filter((f) => f.environment).reduce((a, f) => a + (f.public_count ?? 0), 0);
  const envByLevel = groups.environment.reduce((a, l) => a + (by[l] ?? 0), 0);
  if (envTasks && envTasks !== envByLevel) throw new Error(`coverage: environment families ${envTasks} != environment levels ${envByLevel}`);
  return { by_level: by, closed_document: groups.closed_document, environment: groups.environment, environment_families: fam.filter((f) => f.environment).length };
}

// Cell totals: taken from the export when present, and checked against the cells themselves.
function cellSummary(raw, fam) {
  const n = { built: 0, na: 0, excluded: 0 };
  for (const f of fam) for (const t of TERRITORIES) n[f.cells[t].status]++;
  if (raw.cells) for (const k of Object.keys(n)) if (raw.cells[k] !== n[k]) throw new Error(`coverage: cells.${k} ${raw.cells[k]} != ${n[k]} counted`);
  return n;
}
// Ambiguity: { total, distinct_sources, sources: [{ id, article, url, count }] } (older exports used
// public_cases on both levels; read either). Normalized to { total, distinct_sources, sources: [{ article, url, count }] }.
function ambiguitySummary(a) {
  if (!a) return null;
  const total = a.total ?? a.public_cases;
  const sources = a.sources.map((s) => ({ id: s.id, article: s.article, url: s.url, count: s.count ?? s.public_cases }));
  const sum = sources.reduce((x, s) => x + s.count, 0);
  if (sum !== total) throw new Error(`coverage: ambiguity sources sum ${sum} != ${total}`);
  if (sources.length !== a.distinct_sources) throw new Error(`coverage: ambiguity distinct_sources ${a.distinct_sources} != ${sources.length}`);
  for (const s of sources) if (!s.article || !/^https:\/\//.test(s.url) || !Number.isInteger(s.count)) throw new Error('coverage: bad ambiguity source');
  return { total, distinct_sources: a.distinct_sources, sources };
}

const data = {
  leaderboard: readJson('leaderboard.json'),
  council: readJson('council.json'),
  paper: readJson('paper.json'),
  pricing: readJson('pricing.json'),
  coverage: normalizeCoverage(readJson('coverage.json')),
  pilots: loadPilots(),
};
data.commitment = loadCommitment(data.coverage);
data.modalities = loadModalities(data.coverage, data.commitment);
// The paper, read from its LaTeX source: the /paper abstract and the journal edition both come from main.tex.
const { renderEdition } = await import('../../docs/paper/edition/build.mjs');
const edition = renderEdition({ mode: 'site' });
data.paperAbstract = edition.abstract;
// Counts the Spanish abstract repeats (planted difficulty kinds), from the paper's generated design.json.
data.paperDesign = JSON.parse(readFileSync(join(here, '..', '..', 'docs', 'paper', 'design.json'), 'utf8'));

const ORDER = ['thanks', 'home', 'leaderboard', 'how-it-works', 'methodology', 'participate', 'review', 'governance', 'lab-notes', 'paper',
  'jurisdictions', 'services', 'faq', 'about', 'terms', 'privacy'];
const pages = [];
for (const name of ORDER) pages.push((await import(`./pages/${name}.mjs`)).default);

// Remove previously generated pages (only files this build owns).
const owned = new Set(pages.flatMap((p) => LANGS.map((l) => outFile(p.slug, l))));
for (const f of owned) if (existsSync(join(pub, f))) rmSync(join(pub, f));

let count = 0;
for (const page of pages) {
  for (const lang of LANGS) {
    const L = (en, es) => (lang === 'es' ? es : en);
    const ctx = { lang, L, data, href: (s) => href(s, lang) };
    const html = layout({
      slug: page.slug,
      lang,
      noindex: !!page.noindex,
      title: L(page.title.en, page.title.es),
      description: L(page.description.en, page.description.es),
      body: page.render(ctx),
      scripts: (page.scripts ? page.scripts(ctx) : '') + revealScript,
    });
    const file = join(pub, outFile(page.slug, lang));
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, html);
    count++;
  }
}

// 404 page (bilingual, one file).
const nf = (await import('./pages/404.mjs')).default;
writeFileSync(join(pub, '404.html'), layout({ slug: '', lang: 'en', title: 'Page not found · KonttaBench',
  description: 'This page does not exist.', body: nf.render() }).replace(/<link rel="canonical"[^>]*>\n/, ''));

// Journal edition of the paper (English only): /paper/edition, rendered from the arXiv LaTeX source by
// docs/paper/edition/build.mjs. Its print PDF (/paper/konttabench-edition.pdf) is made by that script
// with --publish (it needs Chrome) and is committed in site/static/paper/ (copied into site/public/ by this build).
{
  const ed = edition;
  const html = layout({
    slug: 'paper/edition', lang: 'en', title: 'Paper, journal edition',
    description: 'The KonttaBench paper as a designed journal edition, with original figures drawn from the benchmark’s data files.',
    body: ed.article, scripts: '',
  }).replace('</head>', '<link rel="stylesheet" href="/css/edition.css">\n</head>')
    .replace(/<link rel="alternate" hreflang="es"[^>]*>\n/, '')
    .replace(/<a class="lang" [^>]*>[\s\S]*?<\/a>/, `<a class="lang" href="${href('paper', 'es')}" hreflang="es" lang="es" title="Leer en español"><span class="sr-only">Español: </span>ES</a>`);
  mkdirSync(join(pub, 'paper'), { recursive: true });
  mkdirSync(join(pub, 'css'), { recursive: true });
  writeFileSync(join(pub, 'paper', 'edition.html'), html);
  writeFileSync(join(pub, 'css', 'edition.css'), ed.css);
}

// Serverless form handler: source in src/api, deployed from public/api (Vercel picks up /api/*.js).
mkdirSync(join(pub, 'api'), { recursive: true });
for (const old of ['submit.js']) if (existsSync(join(pub, 'api', old))) rmSync(join(pub, 'api', old));
copyFileSync(join(here, 'api', 'submit.mjs'), join(pub, 'api', 'submit.mjs'));

// Static assets.
mkdirSync(join(pub, 'css'), { recursive: true });
copyFileSync(join(here, 'site.css'), join(pub, 'css', 'site.css'));
mkdirSync(join(pub, 'data'), { recursive: true });
for (const f of readdirSync(join(here, 'data'))) copyFileSync(join(here, 'data', f), join(pub, 'data', f));
// The edition 1.0 commitment, byte for byte as the bench published it.
copyFileSync(join(MANIFESTS, 'commitment.json'), join(pub, 'data', 'commitment.json'));
// Cost pilots: only the publishable columns (no pass rates), parsed from runs/*/RESULTADOS.md.
writeFileSync(join(pub, 'data', 'pilots.json'), JSON.stringify({ note: 'Cost and latency per level of the preregistered cost pilots. Pass rates are not published and models are not compared, as both preregistrations require.', pilots: data.pilots }, null, 2) + '\n');

// Sitemap with hreflang alternates.
const today = new Date().toISOString().slice(0, 10);
const urls = [...pages.filter((p) => !p.noindex).flatMap((p) => LANGS.map((l) => {
  const loc = (x) => SITE + (href(p.slug, x) === '/' ? '/' : href(p.slug, x));
  return `  <url><loc>${loc(l)}</loc><lastmod>${today}</lastmod>${LANGS.map((x) =>
    `<xhtml:link rel="alternate" hreflang="${x}" href="${loc(x)}"/>`).join('')}</url>`;
})),
  // The journal edition exists in English only.
  `  <url><loc>${SITE}/paper/edition</loc><lastmod>${today}</lastmod></url>`];
writeFileSync(join(pub, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${urls.join('\n')}
</urlset>
`);
writeFileSync(join(pub, 'robots.txt'), `User-agent: *\nDisallow: /interno/\nSitemap: ${SITE}/sitemap.xml\n`);

console.log(`built ${count} pages + 404 into ${pub}`);
