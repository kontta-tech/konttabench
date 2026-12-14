#!/usr/bin/env node
// KonttaBench paper, journal edition. Reads the arXiv LaTeX source (main.tex and its generated inputs) and the
// bench's data files, and renders a designed HTML edition with original figures; optionally prints it to PDF.
//
// Usage (from the repository root):
//   node docs/paper/edition/build.mjs                 writes docs/paper/edition/index.html
//   node docs/paper/edition/build.mjs --pdf <file>    also prints it to <file> with headless Chrome
//   node docs/paper/edition/build.mjs --publish       also copies the PDF to site/static/paper/
// The konttabench.org build imports renderEdition() from this file for /paper/edition.
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, existsSync, statSync, unlinkSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { esc, group, stripComments, readMacros, makeInline, parseTable, readBib, bibText, authorList, shortAuthor } from './tex.mjs';
import { loadData, loadDesign, figIdea, figPipeline, figCoverage, figModalities, figCommit, figPilots, figGovernance, figLadder, figHardness, figCases } from './figures.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const paperDir = resolve(here, '..');
const repo = resolve(here, '..', '..', '..');
export const SITE_PATH = '/paper/edition';
export const PDF_NAME = 'konttabench-edition.pdf';

// Wording that the konttabench.org copy rules do not allow on the site, replaced in the edition only (the arXiv
// LaTeX keeps its wording). Each replacement keeps the meaning; the list is printed in the README.
const COPY_RULES = [[/\bpending invoices\b/g, 'unpaid invoices']];

export function renderEdition({ mode = 'standalone' } = {}) {
  const data = loadData(repo, paperDir);
  const macros = Object.assign({}, ...['coverage', 'commitment', 'pilots', 'design', 'power', 'prior'].map((f) => readMacros(join(paperDir, `${f}.tex`))));
  const extra = loadDesign(paperDir, macros);
  let tex = readFileSync(join(paperDir, 'main.tex'), 'utf8');
  for (const [re, to] of COPY_RULES) tex = tex.replace(re, to);
  // author block and \passk come from main.tex's own preamble
  for (const m of tex.matchAll(/\\newcommand\{\\(kbAuthor[A-Za-z]+)\}/g)) macros[m[1]] = group(tex, m.index + m[0].length)[0];
  const title = group(tex, tex.indexOf('\\title{') + 6)[0];
  const date = group(tex, tex.indexOf('\\date{') + 5)[0];
  const body = stripComments(tex.slice(tex.indexOf('\\begin{document}') + 16, tex.indexOf('\\end{document}')));
  const bib = readBib(join(paperDir, 'refs.bib'));
  const results = stripComments(readFileSync(join(paperDir, 'results.tex'), 'utf8')).trim();

  // ---------- pass 1: blocks ----------
  const lines = body.split('\n');
  const blocks = [];
  let buf = [];
  let cont = false;
  const flush = () => { const s = buf.join(' ').trim(); if (s) blocks.push({ type: 'p', src: s, cont }); buf = []; cont = false; };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) { flush(); continue; }
    let m;
    if ((m = /^\\(section\*?|subsection)\{/.exec(line))) {
      flush();
      const [t] = group(line, m[0].length - 1);
      blocks.push({ type: m[1] === 'subsection' ? 'sub' : 'sec', starred: m[1].endsWith('*'), src: t });
      continue;
    }
    if ((m = /^\\label\{([^}]*)\}$/.exec(line))) { flush(); [...blocks].reverse().find((b) => b.type === 'sec' || b.type === 'sub').label = m[1]; continue; }
    if ((m = /^\\begin\{(itemize|enumerate|equation|abstract|significance)\}/.exec(line))) {
      flush();
      const env = m[1];
      const inner = [];
      while (!lines[++i].trim().startsWith(`\\end{${env}}`)) inner.push(lines[i]);
      blocks.push({ type: env, src: inner.join('\n') });
      if (env === 'equation') cont = true;
      continue;
    }
    if ((m = /^\\(kb[A-Za-z]+Table)$/.exec(line))) { flush(); blocks.push({ type: 'table', macro: m[1] }); continue; }
    if ((m = /^\\(kb([A-Za-z]+)Figure)$/.exec(line))) { flush(); blocks.push({ type: 'figure', macro: m[1], key: m[2].toLowerCase() }); continue; }
    if (/^\\input\{results\.tex\}/.test(line)) { flush(); blocks.push({ type: 'p', src: results }); continue; }
    if (/^\\(maketitle|bibliographystyle|bibliography)\b/.test(line)) { flush(); continue; }
    buf.push(line);
  }
  flush();

  // ---------- numbering ----------
  // Figures are numbered in order of appearance once the page is assembled: until then they carry a placeholder.
  const FIG = (k) => `\u0012FIG:${k}\u0013`;
  const refs = {};
  let sn = 0, ssn = 0, tn = 0;
  for (const b of blocks) {
    if (b.type === 'sec' && !b.starred) { sn++; ssn = 0; b.num = String(sn); }
    if (b.type === 'sub') { ssn++; b.num = `${sn}.${ssn}`; }
    if ((b.type === 'sec' || b.type === 'sub') && b.label) refs[b.label] = { num: b.num, href: `#${b.label.replace(':', '-')}` };
    if (b.type === 'figure') {
      if (!macros[b.macro]) throw new Error(`edition: unknown figure macro ${b.macro}`);
      b.label = /\\label\{([^}]*)\}/.exec(macros[b.macro])[1];
      refs[b.label] = { num: FIG(b.key), href: `#fig-${b.key}` };
    }
    if (b.type === 'table') {
      tn++; b.num = tn;
      const label = /\\label\{([^}]*)\}/.exec(macros[b.macro])?.[1];
      b.label = label; refs[label] = { num: String(tn), href: `#${label.replace(':', '-')}` };
    }
  }

  // ---------- inline context ----------
  const order = [];
  const numOf = (k) => { if (!bib[k]) throw new Error(`edition: unknown citation ${k}`); if (!order.includes(k)) order.push(k); return order.indexOf(k) + 1; };
  const compress = (ns) => {
    const s = [...ns].sort((a, b) => a - b); const out = [];
    for (let i = 0; i < s.length; i++) { let j = i; while (j + 1 < s.length && s[j + 1] === s[j] + 1) j++; out.push(j - i >= 2 ? [s[i], s[j]] : [s[i]]); if (j - i < 2) for (let k = i + 1; k <= j; k++) out.push([s[k]]); i = j; }
    return out.map((r) => (r.length === 2 ? `<a href="#ref-${order[r[0] - 1]}">${r[0]}</a>–<a href="#ref-${order[r[1] - 1]}">${r[1]}</a>` : `<a href="#ref-${order[r[0] - 1]}">${r[0]}</a>`)).join(', ');
  };
  const notes = [];
  const ctx = {
    macros,
    cite: (keys, textual) => {
      const ns = keys.map(numOf);
      if (textual) return `${esc(shortAuthor(bib[keys[0]].author))} <span class="cite">(${compress(ns)})</span>`;
      return `<span class="cite">(${compress(ns)})</span>`;
    },
    ref: (label) => { const r = refs[label]; if (!r) throw new Error(`edition: unknown ref ${label}`); return r; },
    footnote: (html) => { notes.push(html); const n = notes.length; return `<sup class="fn"><a href="#fn${n}" id="fnref${n}" aria-label="Footnote ${n}">${n}</a></sup>`; },
  };
  const inline = makeInline(ctx);

  // ---------- render blocks ----------
  const fig = {
    idea: figIdea(), pipeline: figPipeline(data), coverage: figCoverage(data),
    modalities: figModalities(data), commit: figCommit(data), pilots: figPilots(data), governance: figGovernance(),
    ladder: figLadder(extra), hardness: figHardness(extra), cases: figCases(extra),
  };
  const d = data;
  const T_ = (label) => { const r = refs[label]; if (!r) throw new Error(`edition: unknown table ${label}`); return `Table ${r.num}`; };
  const F_ = (k) => `Fig. ${FIG(k)}`;
  // Captions of figures that exist only in this edition. Figures that come from main.tex use the paper's own caption.
  const caps = {
    idea: ['How a case works.', `A seeded simulator builds one company whose every amount is known; the system under evaluation sees only imperfect documents rendered from it. The oracle computes the expected answer from the hidden world and cited rules, never from the documents. The amounts are the example of §1: a stated VAT liability of 7,650 € against a correct 7,560 €; with no warning given, the attempt is a silent error, and its absolute misstatement is the money at risk.`],
    pipeline: ['From seed to score.', 'What the benchmark knows (top) and what the system under evaluation sees (bottom). Reference solvers are a second, independent implementation that works from the served fixture; a case ships only if it agrees with the oracle. Scoring is deterministic; the metrics are those of §6.'],
    coverage: ['Coverage of edition 1.0.', `Each column is a generator, grouped by task family of the specification’s taxonomy; each row a territory. Of ${d.cells.built + d.cells.na + d.cells.excluded} cells, ${d.cells.built} are built, ${d.cells.na} are not applicable and ${d.cells.excluded} is excluded (${T_('tab:exclusions')}). Right: built cells and public instances per territory. Data: <code class="path">coverage.json</code> (generator <code>${esc(d.cov.generator_version)}</code>).`],
    modalities: ['One case, four input modalities.', `Only the input changes: the case, its expected answer, the oracle and the scoring are identical in every modality (§5). Top: the same kind of document as served in each modality, drawn schematically, with the assignment weight of each. Bottom: the public 1.0 mix. Data: <code class="path">manifests/v1.0/public.modalities.json</code>.`],
    commit: ['Commit–reveal protocol of edition 1.0.', `Hashes are shown to their first 12 hexadecimal digits; the full values are in ${T_('tab:commitment')}. The time axis is to scale between the commitment and the beacon round; the reveal has no date until results are published. Data: <code class="path">manifests/v1.0/commitment.json</code>.`],
    pilots: ['Cost pilots for edition 1.0: cost, tokens and truncation only.', `(A) Replies cut at the output limit, one square per attempt (two models × 40 cases). (B) Provider-reported cost against the projection of each preregistration. (C) Cost by level in <code>${d.pilot.two.id}</code>, the pilot without truncation: the two model runs of ${T_('tab:pilotcost')} summed per level. Both preregistrations exclude pass rates and comparisons between models; none is shown. Data: <code class="path">runs/pilot-1.0-cost*/</code> via <code class="path">pilots.tex</code>.`],
    governance: ['Safeguards for a maintainer that competes.', 'Operational separation reduces the conflict stated in §9; it is not legal independence. The committee is drawn with open seats because it has not been constituted; until it is, the benchmark team decides under the published rules and logs each decision publicly.'],
  };
  const capFromTex = (macro) => {
    const body = macros[macro];
    const [c] = group(body, body.indexOf('\\caption{') + 8);
    const html = inline(c);
    const cut = html.indexOf('. ');
    return cut < 0 ? [html, ''] : [html.slice(0, cut + 1), html.slice(cut + 2)];
  };
  const figure = (k, cls = '', cap = caps[k]) => `<figure class="ed-fig ${cls}" id="fig-${k}" aria-labelledby="fig-${k}-c"><div class="fig-frame${k === 'coverage' ? ' fig-scroll' : ''}${k === 'cases' ? ' fig-html' : ''}">${fig[k]}</div><figcaption id="fig-${k}-c"><b>${F_(k)}.</b> <b>${cap[0]}</b> ${cap[1]}</figcaption></figure>`;
  const pull = (text, where) => `<aside class="ed-pull" aria-label="Pull quote"><p>${text}</p><span>${where}</span></aside>`;
  const note = (html) => `<aside class="ed-note">${html}</aside>`;
  const P = d.pilot;
  const place = {
    'sec:intro': [['Errors are silent.', pull('Nobody checks a number that looks plausible.', '§1, Introduction')], ['Tax law is local.', note(`<b>Six territories.</b> Common territory, Álava, Bizkaia, Gipuzkoa, Navarra and the Canary Islands, each with its own rule pack (§4, ${F_('coverage')}).`)]],
    'sec:sim': [[0, figure('pipeline', 'wide')], ['Hidden world.', note(`<b>${F_('pipeline')}</b> follows one case from the seed to the metrics.`)], ['Reference solvers.', pull('If a reference solver disagrees with an expected file, one of the two is wrong and the case cannot ship.', '§3, Reference solvers')]],
    'sec:tasks': [['Generator $\\times$ territory matrix.', figure('coverage', 'wide')], ['Generator $\\times$ territory matrix.', note(`<b>${d.cells.built}</b> built · <b>${d.cells.na}</b> not applicable · <b>${d.cells.excluded}</b> excluded, of ${d.cells.built + d.cells.na + d.cells.excluded} cells.`)], ['What makes the cases hard.', note(`<b>${macros.kbTrapKinds} kinds</b> of planted difficulty; ${macros.kbTrapCases} of ${macros.kbPublicTotal} public cases carry at least one.`)]],
    'sec:modalities': [[0, figure('modalities', 'wide')], ['Answers do not change.', pull('Only the input changes.', '§5, Answers do not change')], ['Assignment and the public mix.', note(`<b>Public mix.</b> Text ${d.counts.text} · PDF ${d.counts.pdf} · image ${d.counts.image} · spreadsheet ${d.counts.xlsx} (${F_('modalities')}).`)]],
    'sec:metrics': [['Silent errors.', pull('This is the metric we consider most serious.', '§6, on silent errors')]],
    'sec:power': [[0, note(`<b>${macros.kbPowerHiddenGapFifty} points</b>: the smallest gap that separates two entries near 50% on one hidden draw.`)]],
    'sec:edition': [['@enumerate', figure('commit', 'wide')], [0, note(`<b>drand round ${d.com.beacon.round}</b>, expected ${inline(macros.kbCommitRoundTime)}; ${d.com.hidden_set.instances} hidden instances.`)]],
    'sec:antigaming': [['Instances drawn from a public beacon.', pull('Before round <i>r</i> nobody, the benchmark team included, can know the hidden companies.', '§7, Anti-gaming')]],
    'sec:governance': [['The conflict, stated.', figure('governance', 'wide')], ['How Kontta competes.', note(`<b>${F_('governance')}</b> maps the separation between the benchmark team and Kontta’s product teams.`)]],
    'sec:costpilots': [['Output-cap truncation.', figure('pilots', 'wide')], ['Output-cap truncation.', note(`<b>${P.one.truncated} of ${P.one.attempts}</b> replies cut at ${P.one.limit.toLocaleString('en-GB')} tokens; <b>${P.two.truncated} of ${P.two.attempts}</b> at ${P.two.limit.toLocaleString('en-GB')}.`)], ['Cost and projection.', pull('An output cap set for short answers silently turns long reasoning into format failures.', '§11, Output-cap truncation')]],
    'sec:limitations': [['@first', note('<b>No case has been reviewed by a human expert.</b> Every expected answer is unreviewed and challengeable.')]],
  };

  const sections = [];
  let cur = null;
  let abstract = '';
  let significance = '';
  const sectionLabel = (b) => b.label ?? `sec-${b.src.toLowerCase().replace(/[^a-z]+/g, '-')}`;
  const renderP = (b) => {
    const pm = /^\\paragraph\{/.exec(b.src);
    let html, runin = null;
    if (pm) {
      const [h, end] = group(b.src, 10);
      runin = h;
      html = `<p class="ri${b.cont ? ' cont' : ''}"><span class="runin">${inline(h)}</span> ${inline(b.src.slice(end))}</p>`;
    } else html = `<p${b.cont ? ' class="cont"' : ''}>${inline(b.src)}</p>`;
    while (notes.length > (renderP.done ?? 0)) { renderP.done = (renderP.done ?? 0) + 1; const n = renderP.done; html += `<aside class="ed-note ed-fn" id="fn${n}"><sup>${n}</sup> ${notes[n - 1]} <a href="#fnref${n}" aria-label="Back to the text">↩</a></aside>`; }
    return { html, runin };
  };
  const list = (b) => {
    const items = b.src.split(/\\item\s*/).slice(1).map((s) => `<li>${inline(s.trim())}</li>`).join('');
    return b.type === 'itemize' ? `<ul>${items}</ul>` : `<ol>${items}</ol>`;
  };
  const tableHtml = (b) => {
    const t = parseTable(macros[b.macro], inline);
    const head = t.rows[0];
    const bodyRows = t.rows.slice(1);
    const cell = (c, tag) => `<${tag}${c.span > 1 ? ` colspan="${c.span}"` : ''} class="${c.align === 'r' ? 'n' : c.align === 'c' ? 'c' : ''}">${c.html}</${tag}>`;
    const wide = head.cells.length > 4 || b.macro === 'kbGeneratorTable';
    const isSub = (r) => r.cells.length === 1 && r.cells[0].span > 1 && bodyRows.indexOf(r) < bodyRows.length - 1 && b.macro === 'kbPilotCostTable';
    let prevG = bodyRows[0]?.group;
    const rows = bodyRows.map((r) => { const cls = [r.group !== prevG ? 'g' : '', isSub(r) ? 'sub' : ''].filter(Boolean).join(' '); prevG = r.group; return `<tr${cls ? ` class="${cls}"` : ''}>${r.cells.map((c) => cell(c, 'td')).join('')}</tr>`; }).join('');
    return `<figure class="ed-table ${wide ? 'wide' : ''} t-${b.macro.replace(/^kb|Table$/g, '').toLowerCase()}" id="${b.label.replace(':', '-')}"><figcaption><b>Table ${b.num}.</b> ${t.caption}</figcaption><div class="tscroll"><table><thead><tr>${head.cells.map((c) => cell(c, 'th')).join('')}</tr></thead><tbody>${rows}</tbody></table></div></figure>`;
  };
  const equation = () => `<div class="ed-eq" role="math" aria-label="pass to the k equals one over the size of T times the sum over t in T of c sub t choose k divided by n sub t choose k"><math display="block"><mrow><msup><mi>pass</mi><mi>k</mi></msup><mo>=</mo><mfrac><mn>1</mn><mrow><mo>|</mo><mi>T</mi><mo>|</mo></mrow></mfrac><munder><mo>∑</mo><mrow><mi>t</mi><mo>∈</mo><mi>T</mi></mrow></munder><mrow><mo>(</mo><mfrac linethickness="0"><msub><mi>c</mi><mi>t</mi></msub><mi>k</mi></mfrac><mo>)</mo></mrow><mo>/</mo><mrow><mo>(</mo><mfrac linethickness="0"><msub><mi>n</mi><mi>t</mi></msub><mi>k</mi></mfrac><mo>)</mo></mrow></mrow></math><span class="eq-n">(1)</span></div>`;

  for (const b of blocks) {
    if (b.type === 'abstract') { abstract = inline(b.src); continue; }
    if (b.type === 'sec') { cur = { label: sectionLabel(b), num: b.num, title: inline(b.src), starred: b.starred, parts: [] }; sections.push(cur); continue; }
    if (b.type === 'sub') { cur.parts.push({ html: `<h3 id="${b.label.replace(':', '-')}"><span class="no">${b.num}</span> ${inline(b.src)}</h3>`, key: `@sub:${b.label}` }); cur.sub = b.label; continue; }
    if (b.type === 'p') { const r = renderP(b); cur.parts.push({ html: r.html, runin: r.runin, sub: cur.sub }); continue; }
    if (b.type === 'itemize' || b.type === 'enumerate') { cur.parts.push({ html: list(b), key: `@${b.type}`, sub: cur.sub }); continue; }
    if (b.type === 'equation') { cur.parts.push({ html: equation(), key: '@equation' }); continue; }
    if (b.type === 'table') { cur.parts.push({ html: tableHtml(b), key: '@table' }); continue; }
    if (b.type === 'figure') { cur.parts.push({ html: figure(b.key, 'wide', capFromTex(b.macro)), key: `@fig:${b.key}` }); continue; }
    if (b.type === 'significance') { significance = inline(b.src); continue; }
  }
  // placements: after the paragraph whose run-in head matches, after part index n of the (sub)section, or after a block key
  for (const s of sections) {
    for (const scope of Object.keys(place)) {
      const isSub = scope !== s.label && s.parts.some((p) => p.key === `@sub:${scope}`);
      if (scope !== s.label && !isSub) continue;
      const pool = isSub ? s.parts.filter((p) => p.sub === scope) : s.parts;
      for (const [where, html] of place[scope]) {
        let target;
        if (typeof where === 'number') target = pool.filter((p) => !p.key)[where];
        else if (where === '@first') { (pool[0].before ??= []).push(html); continue; }
        else if (where.startsWith('@')) target = pool.find((p) => p.key === where);
        else target = pool.find((p) => p.runin === where);
        if (!target) throw new Error(`edition: placement "${where}" not found in ${scope}`);
        if (html.startsWith('<aside')) (target.before ??= []).push(html); else (target.after ??= []).push(html);
      }
    }
  }
  if (abstract === '') throw new Error('edition: no abstract');

  // ---------- references ----------
  const refItem = (k, n) => {
    const e = bib[k];
    const au = authorList(e.author);
    const auS = au.length > 1 ? `${au.filter((a) => a !== 'others').join(', ')}${au.includes('others') ? ', et al.' : ''}` : au[0];
    const venue = e.booktitle ? `<i>${esc(bibText(e.booktitle))}</i>` : e.journal ? `<i>${esc(bibText(e.journal))}</i>${e.volume ? ` ${esc(e.volume)}` : ''}` : '';
    const hp = e.howpublished ? bibText(e.howpublished) : '';
    const hpUrl = /https?:\/\/\S+/.exec(hp)?.[0] ?? '';
    const hpText = hp.replace(hpUrl, '').replace(/[,\s]+$/, '').trim();
    const url = e.url ? bibText(e.url) : hpUrl;
    const ax = e.eprint ? `arXiv:${esc(e.eprint)}` : '';
    const bits = [venue, hpText ? esc(hpText) : '', ax].filter(Boolean).join(', ');
    const t = bibText(e.title);
    const tEnd = /[?!.]$/.test(t) ? '' : '.';
    const noteS = e.note ? ` ${esc(bibText(e.note))}.` : '';
    return `<li id="ref-${k}" value="${n}">${esc(auS)}, ${esc(t)}${tEnd}${bits ? ` ${bits}` : ''} (${esc(e.year ?? 'n.d.')}).${noteS}${url ? ` <a class="url" href="${esc(url)}">${esc(url.replace(/^https?:\/\//, ''))}</a>` : ''}</li>`;
  };

  // ---------- page parts ----------
  const sentences = abstract.split(/(?<=\.)\s+(?=[A-Z])/);
  const pick = (start) => { const s = sentences.find((x) => x.startsWith(start)); if (!s) throw new Error(`edition: summary sentence "${start}" not in the abstract`); return s; };
  const introSrc = blocks.find((b) => b.type === 'p' && b.src.startsWith('AI systems are being offered')).src;
  const introPara = inline(introSrc.split(/(?<=\.)\s+(?=[A-Z])/).slice(0, 2).join(' '));
  const author = { name: inline(macros.kbAuthorName), aff: inline(macros.kbAuthorAffiliation), contact: inline(macros.kbAuthorContact) };
  const toc = sections.map((s) => `<li><a href="#${s.label.replace(':', '-')}">${s.num ? `<span class="no">${s.num}</span>` : ''}${s.title}</a></li>`).join('');
  const logo = readFileSync(join(repo, 'site', 'static', 'brand', 'logo-horizontal.svg'), 'utf8')
    .replace(/<\?xml[^>]*>/, '').replace(/ width="\d+" height="\d+"/, ' class="ed-logo"').replace('role="img" aria-labelledby="t"', 'role="img" aria-label="KonttaBench"').replace(/<title id="t">[^<]*<\/title>/, '');
  // The printed PDF links to the published copy: a relative link would be resolved to a local file:// path.
  const pdfHref = mode === 'site' ? `/paper/${PDF_NAME}` : mode === 'print' ? `https://konttabench.org/paper/${PDF_NAME}` : `./${PDF_NAME}`;
  const mast = `<header class="ed-mast"><span class="ed-mast-logo">${logo}</span><span class="ed-kind">Research article</span><span class="ed-issue">Edition 1.0 · ${esc(inline(date))}</span></header>`;
  const summary = `<section class="ed-summary" aria-labelledby="ed-title">
${mast}
<p class="ed-section">Research article summary</p>
<h1 id="ed-title">${inline(title)}</h1>
<p class="ed-deck">${pick('Accounting and tax work is a demanding')}</p>
<p class="ed-byline"><span class="au">${author.name}</span><span class="aff">${author.aff}</span><span class="ct">${author.contact}</span></p>
${figure('idea', 'ed-hero')}
<div class="ed-struct">
  <section><h2>Introduction</h2><p>${introPara}</p></section>
  <section><h2>Rationale</h2><p>${pick('Tasks come from a seeded company simulator')}</p></section>
  <section><h2>The benchmark</h2><p>${pick('Edition 1.0 has ')}</p></section>
  <section><h2>What is measured</h2><p>${pick('We report reliability')}</p></section>
  <section><h2>Results</h2><p>${pick('Edition 1.0 has not been run')}</p></section>
  <section><h2>Limits and disclosure</h2><p>${pick('No case has yet been reviewed')} ${pick('KonttaBench is funded and maintained')}</p></section>
</div>
<p class="ed-readmore">Every sentence in this summary is quoted from the article. Full article: <a href="https://konttabench.org${SITE_PATH}">konttabench.org${SITE_PATH}</a> · PDF: <a href="${pdfHref}">konttabench.org/paper/${PDF_NAME}</a></p>
</section>`;
  const front = `<section class="ed-front" aria-labelledby="ed-title-2">
<p class="ed-section">Research article</p>
<h2 class="ed-title-2" id="ed-title-2">${inline(title)}</h2>
<p class="ed-byline"><span class="au">${author.name}</span><span class="aff">${author.aff}</span><span class="ct">${author.contact}</span></p>
<div class="ed-abstract"><h2>Abstract</h2><p>${abstract}</p></div>
<div class="ed-significance"><h2>Significance</h2><p>${significance}</p></div>
</section>`;
  const bodyHtml = sections.map((s) => {
    const id = s.label.replace(':', '-');
    const parts = s.parts.map((p) => (p.before ? p.before.join('') : '') + p.html + (p.after ? p.after.join('') : '')).join('\n');
    return `<section class="ed-sec${s.starred ? ' ed-disclosure' : ''}" id="${id}" aria-labelledby="${id}-h"><h2 id="${id}-h">${s.num ? `<span class="no">${s.num}</span>` : ''}${s.title}</h2>
${parts}</section>`;
  }).join('\n');
  const refsHtml = `<section class="ed-refs" id="references" aria-labelledby="references-h"><h2 id="references-h">References</h2><ol>${order.map((k, i) => refItem(k, i + 1)).join('')}</ol></section>`;
  const colophon = `<footer class="ed-colophon"><p>Journal edition of the arXiv version of ${esc(inline(date))}, rendered from the same LaTeX source (<code class="path">docs/paper/main.tex</code>) and data files. Text, numbers, sections and references are those of the paper; the standfirst, the summary, pull quotes, margin notes, figures and captions were added for this edition. Figures are original; every number in them is read from the repository files named in their captions.</p><p>KonttaBench is maintained by Sustraiak Ventures, S.L.U. Code Apache-2.0; public tasks CC BY 4.0.</p></footer>`;

  const article = `<article class="ed" lang="en">
${summary}
<div class="ed-layout">
<nav class="ed-toc" aria-label="Sections"><p>Contents</p><ol>${toc}<li><a href="#references">References</a></li></ol><p class="ed-toc-pdf"><a href="${pdfHref}">Print edition (PDF)</a></p></nav>
<div class="ed-col">
${front}
<div class="ed-body">
${bodyHtml}
</div>
${refsHtml}
${colophon}
</div>
</div>
</article>`;
  // Number the figures in order of appearance and resolve every placeholder (captions, notes, cross-references).
  const figOrder = [...article.matchAll(/<figure class="ed-fig[^"]*" id="fig-([a-z]+)"/g)].map((m) => m[1]);
  if (new Set(figOrder).size !== figOrder.length) throw new Error('edition: a figure is placed twice');
  const numbered = article.replace(/\u0012FIG:([a-z]+)\u0013/g, (_, k) => {
    const n = figOrder.indexOf(k);
    if (n < 0) throw new Error(`edition: reference to figure ${k}, which is not placed`);
    return String(n + 1);
  });
  if (significance === '') throw new Error('edition: no significance statement');
  return { article: numbered, abstract, title: bibText(title), css: readFileSync(join(here, 'edition.css'), 'utf8') };
}

// Self-contained page: fonts inlined from site/static/fonts, CSS inlined.
export function standalonePage({ mode = 'standalone' } = {}) {
  const { article, title, css } = renderEdition({ mode });
  const pub = join(repo, 'site', 'static');
  const fonts = readFileSync(join(pub, 'css', 'fonts.css'), 'utf8').replace(/url\(\/fonts\/([^)]+)\)/g, (_, f) =>
    `url(data:font/woff2;base64,${readFileSync(join(pub, 'fonts', f)).toString('base64')})`);
  const favicon = readFileSync(join(pub, 'brand', 'favicon.svg')).toString('base64');
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} · KonttaBench</title>
<meta name="description" content="Journal edition of the KonttaBench paper, with original figures.">
<meta name="theme-color" content="#FAF8F4">
<link rel="icon" href="data:image/svg+xml;base64,${favicon}" type="image/svg+xml">
<style>${fonts}</style>
<style>${css}</style>
</head>
<body class="ed-standalone">
<a class="ed-skip" href="#ed-title">Skip to the article</a>
<main>
${article}
</main>
</body>
</html>
`;
}

function chrome() {
  const p = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  if (!existsSync(p)) throw new Error(`Chrome not found at ${p}; set CHROME`);
  return p;
}

// Headless Chrome sometimes keeps running after it has written the PDF, so wait for the file to settle, then stop it.
export async function printPdf(htmlFile, pdfFile) {
  const tmp = process.env.KB_EDITION_TMP ?? join(tmpdir(), 'kb-edition');
  mkdirSync(join(tmp, 'chrome-profile'), { recursive: true });
  mkdirSync(dirname(pdfFile), { recursive: true });
  if (existsSync(pdfFile)) unlinkSync(pdfFile);
  const child = spawn(chrome(), ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', `--user-data-dir=${join(tmp, 'chrome-profile')}`,
    '--no-pdf-header-footer', '--run-all-compositor-stages-before-draw', '--virtual-time-budget=10000', `--print-to-pdf=${pdfFile}`, pathToFileURL(htmlFile).href], { stdio: 'ignore' });
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  let last = -1, stable = 0;
  for (let t = 0; t < 240 && stable < 3; t++) {
    await sleep(500);
    const size = existsSync(pdfFile) ? statSync(pdfFile).size : -1;
    stable = size > 0 && size === last ? stable + 1 : 0;
    last = size;
    if (child.exitCode !== null && size > 0) break;
  }
  if (child.exitCode === null) child.kill('SIGTERM');
  if (!existsSync(pdfFile) || statSync(pdfFile).size === 0) throw new Error('edition: Chrome wrote no PDF');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const out = join(here, 'index.html');
  writeFileSync(out, standalonePage());
  console.log(`edition: wrote ${out}`);
  const i = process.argv.indexOf('--pdf');
  const publish = process.argv.includes('--publish');
  if (i >= 0 || publish) {
    const pdf = i >= 0 ? resolve(process.argv[i + 1]) : join(process.env.KB_EDITION_TMP ?? join(tmpdir(), 'kb-edition'), 'KonttaBench-paper-edition.pdf');
    const printHtml = join(process.env.KB_EDITION_TMP ?? join(tmpdir(), 'kb-edition'), 'print.html');
    mkdirSync(dirname(printHtml), { recursive: true });
    writeFileSync(printHtml, standalonePage({ mode: 'print' }));
    await printPdf(printHtml, pdf);
    console.log(`edition: printed ${pdf}`);
    if (publish) {
      const dest = join(repo, 'site', 'static', 'paper', PDF_NAME);
      mkdirSync(dirname(dest), { recursive: true });
      copyFileSync(pdf, dest);
      console.log(`edition: copied the PDF to ${dest}`);
    }
  }
}
