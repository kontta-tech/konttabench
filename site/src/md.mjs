// Minimal Markdown → HTML for the legal pages, which are rendered from docs/legal.
// Supports: #/##/### headings, paragraphs, - and 1. lists, pipe tables, **bold**, *italic*, `code`, [text](url).
import { esc } from './lib.mjs';

function inline(s) {
  let t = esc(s);
  t = t.replace(/`([^`]+)`/g, '<code>$1</code>');
  t = t.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  t = t.replace(/(^|[^*])\*([^*]+)\*/g, '$1<em>$2</em>');
  t = t.replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+|\/[^)\s]*|mailto:[^)\s]+)\)/g, '<a href="$2">$1</a>');
  t = t.replace(/\b([a-z0-9.]+@konttabench\.org)\b/g, '<a href="mailto:$1">$1</a>');
  return t;
}

// Returns { title, intro, sections: [{ title, html }] } split on ## headings.
export function mdToSections(md) {
  const lines = md.replace(/\r/g, '').split('\n');
  let title = '';
  const intro = [];
  const sections = [];
  let cur = null;
  let buf = [];
  const out = () => (cur ? cur.parts : intro);
  const flush = () => {
    if (!buf.length) return;
    const block = buf; buf = [];
    if (block.every((l) => /^\s*[-*] /.test(l))) {
      out().push(`<ul>${block.map((l) => `<li>${inline(l.replace(/^\s*[-*] /, ''))}</li>`).join('')}</ul>`);
    } else if (block.every((l) => /^\s*\d+\. /.test(l))) {
      out().push(`<ol>${block.map((l) => `<li>${inline(l.replace(/^\s*\d+\. /, ''))}</li>`).join('')}</ol>`);
    } else if (block[0].startsWith('|')) {
      const rows = block.filter((l) => !/^\|\s*-/.test(l)).map((l) => l.replace(/^\||\|$/g, '').split('|').map((c) => c.trim()));
      const [head, ...body] = rows;
      out().push(`<div class="table-wrap" role="region" tabindex="0"><table><thead><tr>${head.map((h) => `<th scope="col">${inline(h)}</th>`).join('')}</tr></thead><tbody>${body.map((r) => `<tr>${r.map((c, i) => (i === 0 ? `<th scope="row">${inline(c)}</th>` : `<td>${inline(c)}</td>`)).join('')}</tr>`).join('')}</tbody></table></div>`);
    } else {
      out().push(`<p>${inline(block.join(' '))}</p>`);
    }
  };
  for (const raw of lines) {
    const l = raw.trimEnd();
    if (/^# /.test(l)) { flush(); title = l.slice(2).trim(); continue; }
    if (/^## /.test(l)) { flush(); cur = { title: inline(l.slice(3).trim()), parts: [] }; sections.push(cur); continue; }
    if (/^### /.test(l)) { flush(); out().push(`<h3>${inline(l.slice(4).trim())}</h3>`); continue; }
    if (!l.trim()) { flush(); continue; }
    // a list item after a paragraph line starts a new block
    if (buf.length && (/^\s*([-*]|\d+\.) /.test(l) !== /^\s*([-*]|\d+\.) /.test(buf[buf.length - 1]))) flush();
    buf.push(l);
  }
  flush();
  return { title, intro: intro.join('\n'), sections: sections.map((s, i) => ({ id: `s${i + 1}-` + s.title.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40), title: s.title, html: `<div class="prose">${s.parts.join('\n')}</div>` })) };
}

// Apply literal substitutions (none today), then fail if any [placeholder] is left
// (a bracket not followed by a link target).
export function fillPlaceholders(md, subs, file) {
  let t = md;
  for (const [from, to] of subs) {
    if (!t.includes(from)) throw new Error(`${file}: expected text not found for substitution: ${from}`);
    t = t.split(from).join(to);
  }
  const left = t.match(/\[[^\]\n]+\](?!\()/g);
  if (left) throw new Error(`${file}: placeholders left: ${left.join(', ')}`);
  return t;
}
