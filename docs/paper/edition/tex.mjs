// LaTeX-subset reader for the KonttaBench paper. It reads main.tex and the generated inputs exactly as arXiv does
// and turns them into structured HTML for the journal edition, so the edition never drifts from the paper's text.
// It knows only the constructs main.tex uses; anything it does not know makes it stop (no silent loss of text).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// Read a balanced {...} group starting at s[i] === '{'. Returns [content, indexAfter].
export function group(s, i) {
  if (s[i] !== '{') throw new Error(`tex: expected { at ${i}: ${s.slice(i, i + 40)}`);
  let depth = 0;
  for (let j = i; j < s.length; j++) {
    const c = s[j];
    if (c === '\\') { j++; continue; }
    if (c === '{') depth++;
    else if (c === '}') { depth--; if (depth === 0) return [s.slice(i + 1, j), j + 1]; }
  }
  throw new Error('tex: unbalanced group');
}

export function stripComments(s) {
  return s.split('\n').map((l) => {
    for (let i = 0; i < l.length; i++) {
      if (l[i] === '\\') { i++; continue; }
      if (l[i] === '%') return l.slice(0, i);
    }
    return l;
  }).join('\n');
}

// \newcommand{\name}{body} definitions of a file.
export function readMacros(file) {
  const s = stripComments(readFileSync(file, 'utf8'));
  const out = {};
  const re = /\\newcommand\{\\([A-Za-z]+)\}/g;
  let m;
  while ((m = re.exec(s))) {
    const [body, end] = group(s, m.index + m[0].length);
    out[m[1]] = body;
    re.lastIndex = end;
  }
  return out;
}

const ACCENTS = { "'": { A: 'Á', E: 'É', I: 'Í', O: 'Ó', U: 'Ú', a: 'á', e: 'é', i: 'í', o: 'ó', u: 'ú' }, '"': { o: 'ö', u: 'ü', U: 'Ü', O: 'Ö', a: 'ä' }, '~': { n: 'ñ', N: 'Ñ' } };
const accent = (s) => s.replace(/\{?\\(['"~])\{?([A-Za-z])\}?\}?/g, (_, a, l) => ACCENTS[a]?.[l] ?? l);

// ---------- math ----------
// Inline math in this paper is small: letters, sub/superscripts, a few symbols and \passk.
function mathTok(m) {
  let s = m.trim();
  s = s.replace(/\\passk\{([^}]*)\}/g, (_, k) => `\u0001pass\u0002${/^\d+$/.test(k) ? k : `<i>${k}</i>`}\u0003`);
  s = s.replace(/\\(?:mathrm|text)\{([^}]*)\}/g, (_, t) => `\u0004${t}\u0005`);
  s = s.replace(/\\textit\{([^}]*)\}/g, (_, t) => `\u0006${t}\u0007`);
  s = s.replace(/\\cdot/g, ' · ').replace(/\\tau/g, '\u0008').replace(/\\times/g, ' × ').replace(/\\ge/g, ' ≥ ').replace(/\\\|/g, '‖').replace(/\\,/g, ' ');
  s = s.replace(/_\{([^}]*)\}/g, '\u000e$1\u000f').replace(/_([A-Za-z0-9])/g, '\u000e$1\u000f');
  s = s.replace(/\^\{([^}]*)\}/g, '\u0015$1\u0016').replace(/\^([A-Za-z0-9])/g, '\u0015$1\u0016').replace(/\\approx/g, ' ≈ ');
  s = s.replace(/\s*=\s*/g, ' = ');
  s = s.replace(/(^|[^\u0001\u0004\u0006A-Za-z])-/g, '$1−');
  // italic single letters outside upright runs
  let out = '';
  let upright = 0;
  for (const ch of s) {
    if (ch === '\u0001' || ch === '\u0004' || ch === '\u0006') { upright++; out += ch; continue; }
    if (ch === '\u0003' || ch === '\u0005' || ch === '\u0007') { upright--; out += ch; continue; }
    if (/[A-Za-z]/.test(ch) && !upright) out += `<i>${ch}</i>`;
    else out += ch;
  }
  out = out.replace(/\u0001pass\u0002(.*?)\u0003/g, 'pass<sup>$1</sup>')
    .replace(/<i>(.)<\/i>(?=<i>)/g, '<i>$1</i>')
    .replace(/\u0004(.*?)\u0005/g, '$1').replace(/\u0006(.*?)\u0007/g, (_, t) => `<i>${t}</i>`)
    .replace(/\u0008/g, '<i>τ</i>').replace(/\u000e(.*?)\u000f/g, (_, t) => `<sub>${t.replace(/,/g, ',')}</sub>`)
    .replace(/\u0015(.*?)\u0016/g, (_, t) => `<sup>${t}</sup>`)
    .replace(/<\/i><i>/g, '');
  if (/\\[A-Za-z]/.test(out)) throw new Error(`tex: unhandled math in ${m}`);
  return `<span class="m">${out}</span>`;
}

// ---------- inline ----------
export function makeInline(ctx) {
  // ctx: { macros, cite(keys, textual) -> html, ref(label) -> {num, href}, footnote(html) -> html }
  return function inline(src) {
    const stash = [];
    const put = (html) => `\u0010${stash.push(html) - 1}\u0011`;
    let s = src;
    // macros (repeat for nested definitions); table macros are handled at block level
    for (let n = 0; n < 5; n++) {
      s = s.replace(/\\(kb[A-Za-z]+)(\{\})?/g, (all, name) => {
        if (!(name in ctx.macros)) throw new Error(`tex: unknown macro \\${name}`);
        return ctx.macros[name];
      });
    }
    // \href{u}{text}
    let i;
    while ((i = s.indexOf('\\href{')) >= 0) {
      const [u, e1] = group(s, i + 5);
      const [t, e2] = group(s, e1);
      s = s.slice(0, i) + put(`<a href="${esc(u)}">${inline(t)}</a>`) + s.slice(e2);
    }
    while ((i = s.indexOf('\\footnote{')) >= 0) {
      const [b, end] = group(s, i + 9);
      s = s.slice(0, i) + put(ctx.footnote(inline(b))) + s.slice(end);
    }
    s = s.replace(/\$([^$]+)\$/g, (_, m) => put(mathTok(m)));
    // verbatim-ish groups first so their dashes and underscores stay as written
    const verb = (name, fn) => {
      let i;
      while ((i = s.indexOf(`\\${name}{`)) >= 0) {
        const [body, end] = group(s, i + name.length + 1);
        s = s.slice(0, i) + put(fn(body)) + s.slice(end);
      }
    };
    verb('texttt', (b) => `<code>${esc(b.replace(/\\_/g, '_').replace(/\{\}/g, ''))}</code>`);
    verb('url', (b) => (/^https?:/.test(b)
      ? `<a class="url" href="${esc(b)}">${esc(b.replace(/^https?:\/\//, ''))}</a>`
      : `<code class="path">${esc(b)}</code>`));
    s = s.replace(/\\cite([pt])\{([^}]*)\}/g, (_, k, keys) => put(ctx.cite(keys.split(',').map((x) => x.trim()), k === 't')));
    s = s.replace(/(\\S)?(Tables?|Sections?|Figures?)?(~|\s)?\\ref\{([^}]*)\}/g, (_, sec, word, sp, label) => {
      const r = ctx.ref(label);
      const lead = sec ? '§' : word ? `${word} ` : (sp ? (sp === '~' ? ' ' : ' ') : '');
      return put(`<a class="xref" href="${r.href}">${esc(lead)}${esc(r.num)}</a>`);
    });
    s = esc(s);
    s = accent(s);
    // simple formatting commands, innermost first
    for (let n = 0; n < 6; n++) {
      s = s.replace(/\\(emph|textbf|textsc|textit|textsuperscript)\{([^{}]*)\}/g, (_, c, b) => {
        if (c === 'emph' || c === 'textit') return `<em>${b}</em>`;
        if (c === 'textbf') return `<strong>${b}</strong>`;
        if (c === 'textsc') return `<span class="sc">${b}</span>`;
        return `<sup>${b}</sup>`;
      });
    }
    s = s.replace(/\\euro(\{\})?/g, '€').replace(/\\eur(?![a-z])(\{\})?/g, ' €')
      .replace(/\{,\}/g, ',').replace(/\\,/g, ' ').replace(/\\_/g, '_').replace(/\\%/g, '%').replace(/\\&amp;/g, '&amp;')
      .replace(/\\newline/g, '<br>').replace(/\.\\ /g, '. ').replace(/\\\\/g, '<br>')
      .replace(/---/g, '—').replace(/--/g, '–').replace(/``/g, '“').replace(/''/g, '”').replace(/`/g, '‘').replace(/'/g, '’')
      .replace(/~/g, ' ');
    s = s.replace(/[{}]/g, '');
    const left = s.match(/\\[A-Za-z]+/);
    if (left) throw new Error(`tex: unhandled command ${left[0]} in: ${src.slice(0, 120)}`);
    s = s.replace(/\u0010(\d+)\u0011/g, (_, n) => stash[+n]);
    // stashed items may contain stashes (href text)
    s = s.replace(/\u0010(\d+)\u0011/g, (_, n) => stash[+n]);
    return s.replace(/[ \t\n\r]+/g, ' ').trim();
  };
}

// ---------- tables ----------
// A generated table macro: \begin{table}...\begin{tabular[x]}{spec}rows\end{tabular[x]}\caption{}\label{}\end{table}
export function parseTable(body, inline) {
  const cap = (() => { const i = body.indexOf('\\caption{'); return i < 0 ? '' : group(body, i + 8)[0]; })();
  const label = /\\label\{([^}]*)\}/.exec(body)?.[1];
  const tb = /\\begin\{(tabularx?)\}(\{\\textwidth\})?/.exec(body);
  const [spec, afterSpec] = group(body, tb.index + tb[0].length);
  const end = body.indexOf(`\\end{${tb[1]}}`);
  const rowsSrc = body.slice(afterSpec, end);
  const align = spec.replace(/@\{\}/g, '').replace(/>\{[^}]*\}/g, '').replace(/p\{[^}]*\}/g, 'l').replace(/[^lrcX]/g, '').split('');
  const rows = [];
  let group_ = 0;
  for (let raw of rowsSrc.split(/\\\\/)) {
    raw = raw.trim();
    if (!raw) continue;
    let rule = false;
    raw = raw.replace(/\\(toprule|bottomrule)/g, '').trim();
    if (/^\\midrule/.test(raw)) { rule = true; raw = raw.replace(/^\\midrule/, '').trim(); }
    if (!raw) { if (rule) group_++; continue; }
    if (rule) group_++;
    const cells = raw.split(/(?<!\\)&/).map((c) => c.trim());
    rows.push({ group: group_, cells: cells.map((c, ci) => {
      if (c.startsWith('\\multicolumn{')) {
        const [n, e1] = group(c, 12);
        const [, e2] = group(c, e1);
        const [content] = group(c, e2);
        return { span: +n, html: inline(content), align: 'l' };
      }
      return { span: 1, html: inline(c), align: align[ci] ?? 'l' };
    }) });
  }
  return { label, caption: inline(cap), rows, align };
}

// ---------- bibliography ----------
export function readBib(file) {
  const s = stripComments(readFileSync(file, 'utf8'));
  const out = {};
  const re = /@(\w+)\{([^,]+),/g;
  let m;
  while ((m = re.exec(s))) {
    const start = s.indexOf('{', m.index);
    const [body] = group(s, start);
    const fields = {};
    const fr = /(\w+)\s*=\s*/g;
    let f;
    const rest = body.slice(body.indexOf(',') + 1);
    while ((f = fr.exec(rest))) {
      const at = f.index + f[0].length;
      let val, end;
      if (rest[at] === '{') [val, end] = group(rest, at);
      else { const mm = /^[^,\n]*/.exec(rest.slice(at)); val = mm[0].trim(); end = at + mm[0].length; }
      fields[f[1].toLowerCase()] = val;
      fr.lastIndex = end;
    }
    out[m[2].trim()] = { type: m[1].toLowerCase(), key: m[2].trim(), ...fields };
    re.lastIndex = start + body.length;
  }
  return out;
}

export function bibText(s) {
  let t = accent(s).replace(/\$\\tau\$/g, 'τ').replace(/\\url\{([^}]*)\}/g, '$1').replace(/--/g, '–');
  t = t.replace(/[{}]/g, '');
  if (/\\[A-Za-z]/.test(t)) throw new Error(`bib: unhandled command in ${s}`);
  return t;
}

export function authorList(raw) {
  const names = bibText(raw).split(/\s+and\s+/).map((n) => n.trim());
  return names.map((n) => {
    if (n === 'others') return 'others';
    if (!n.includes(',')) return n; // organisation
    const [last, first] = n.split(',').map((x) => x.trim());
    const initials = first.split(/[\s-]+/).filter(Boolean).map((p) => (/^[A-Z]\.$/.test(p) ? p : `${p[0]}.`)).join(' ');
    return `${initials} ${last}`;
  });
}

export function shortAuthor(raw) {
  const t = bibText(raw).split(/\s+and\s+/).map((n) => n.trim());
  const sur = (n) => (n.includes(',') ? n.split(',')[0].trim() : n);
  if (t.length === 1) return sur(t[0]);
  if (t.length === 2 && t[1] !== 'others') return `${sur(t[0])} and ${sur(t[1])}`;
  return `${sur(t[0])} et al.`;
}

export const PAPER_DIR = (here) => join(here, '..');
