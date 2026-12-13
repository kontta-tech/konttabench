// Shared layout and helpers for the konttabench.org static build.
export const SITE = 'https://konttabench.org';
export const LANGS = ['en', 'es'];

export const esc = (s) =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// URL of a page in a language. slug '' is the home page.
export function href(slug, lang) {
  if (lang === 'es') return slug ? `/es/${slug}` : '/es';
  return slug ? `/${slug}` : '/';
}

// Output file for a page in a language (served with cleanUrls).
export function outFile(slug, lang) {
  const base = lang === 'es' ? 'es/' : '';
  return `${base}${slug || 'index'}.html`;
}

// Number formatting per language.
export function fmt(n, lang, digits = 0) {
  return new Intl.NumberFormat(lang === 'es' ? 'es-ES' : 'en-GB', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(n);
}
export const pct = (n, lang, d = 1) => `${fmt(n, lang, d)}${lang === 'es' ? ' %' : '%'}`;
export const eur = (n, lang, d = 3) => (lang === 'es' ? `${fmt(n, lang, d)} €` : `€${fmt(n, lang, d)}`);

export const MARK = (fill = '#211F1B', dot = '#7AB89A') =>
  `<svg viewBox="16 16 92 92" aria-hidden="true" focusable="false"><g fill="none" stroke="${fill}" stroke-width="8"><rect x="20" y="20" width="33" height="33" rx="8"/><rect x="67" y="20" width="33" height="33" rx="8"/><rect x="20" y="67" width="33" height="33" rx="8"/></g><circle cx="83.5" cy="83.5" r="20.5" fill="${dot}"/></svg>`;

const NAV = [
  ['leaderboard', 'Leaderboard', 'Leaderboard'],
  ['methodology', 'Methodology', 'Metodología'],
  ['how-it-works', 'How it works', 'Cómo funciona'],
  ['participate', 'Participate', 'Participar'],
  ['governance', 'Governance', 'Gobernanza'],
  ['lab-notes', 'Lab notes', 'Notas de laboratorio'],
  ['paper', 'Paper', 'Artículo'],
];

const FOOT = [
  ['Benchmark', 'Benchmark', [
    ['leaderboard', 'Leaderboard', 'Leaderboard'],
    ['methodology', 'Methodology', 'Metodología'],
    ['how-it-works', 'How it works', 'Cómo funciona'],
    ['jurisdictions', 'Jurisdictions', 'Jurisdicciones'],
    ['lab-notes', 'Lab notes', 'Notas de laboratorio'],
    ['paper', 'Paper', 'Artículo'],
  ]],
  ['Take part', 'Participar', [
    ['participate', 'Participate', 'Participar'],
    ['review', 'Expert review', 'Revisión experta'],
    ['services', 'Services', 'Servicios'],
    ['faq', 'FAQ', 'Preguntas frecuentes'],
  ]],
  ['Organization', 'Organización', [
    ['about', 'About', 'Quiénes somos'],
    ['governance', 'Governance', 'Gobernanza'],
    ['terms', 'Participation terms', 'Condiciones de participación'],
    ['privacy', 'Privacy', 'Privacidad'],
  ]],
];

export function layout({ slug, lang, title, description, body, scripts = '', noindex = false }) {
  const L = (en, es) => (lang === 'es' ? es : en);
  const other = lang === 'es' ? 'en' : 'es';
  const fullTitle = slug ? `${title} · KonttaBench` : title;
  const canonical = SITE + (href(slug, lang) === '/' ? '/' : href(slug, lang));
  const alt = (l) => SITE + (href(slug, l) === '/' ? '/' : href(slug, l));
  const nav = NAV.map(([s, en, es]) =>
    `<li><a href="${href(s, lang)}"${s === slug ? ' aria-current="page"' : ''}>${L(en, es)}</a></li>`).join('');
  const foot = FOOT.map(([hen, hes, items]) => `<nav aria-label="${esc(L(hen, hes))}"><h2>${L(hen, hes)}</h2><ul>${
    items.map(([s, en, es]) => `<li><a href="${href(s, lang)}">${L(en, es)}</a></li>`).join('')}</ul></nav>`).join('');
  return `<!DOCTYPE html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(fullTitle)}</title>
<meta name="description" content="${esc(description)}">${noindex ? '\n<meta name="robots" content="noindex">' : ''}
<link rel="canonical" href="${canonical}">
<link rel="alternate" hreflang="en" href="${alt('en')}">
<link rel="alternate" hreflang="es" href="${alt('es')}">
<link rel="alternate" hreflang="x-default" href="${alt('en')}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="KonttaBench">
<meta property="og:title" content="${esc(fullTitle)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${canonical}">
<meta property="og:image" content="${SITE}/brand/og.png">
<meta property="og:locale" content="${L('en_GB', 'es_ES')}">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#FAF8F4">
<link rel="icon" href="/brand/favicon.svg" type="image/svg+xml">
<link rel="icon" href="/brand/favicon-32.png" sizes="32x32" type="image/png">
<link rel="apple-touch-icon" href="/brand/icon-180.png">
<link rel="preload" href="/fonts/v18-YA9Vr02F12Xkf5whdwKf11l0p76Mi93T_dE.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/fonts/v12-ieVn2YZDLWuGJpnzaiwFXS9tYtpd59CxCis4.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/css/fonts.css">
<link rel="stylesheet" href="/css/site.css">
</head>
<body>
<a class="skip" href="#main">${L('Skip to content', 'Saltar al contenido')}</a>
<header class="site-head">
  <div class="wrap">
    <a class="brand" href="${href('', lang)}" aria-label="${L('KonttaBench, home', 'KonttaBench, inicio')}">${MARK()}<span>KonttaBench</span></a>
    <nav class="nav" aria-label="${L('Main', 'Principal')}"><ul>${nav}</ul></nav>
    <a class="lang" href="${href(slug, other)}" hreflang="${other}" lang="${other}" title="${other === 'es' ? 'Leer en español' : 'Read in English'}"><span class="sr-only">${other === 'es' ? 'Español' : 'English'}: </span>${other === 'es' ? 'ES' : 'EN'}</a>
  </div>
</header>
<main id="main">
${body}
</main>
<footer class="site-foot">
  <div class="wrap">
    <div class="foot-top">
      <div class="foot-brand">
        <a class="brand" href="${href('', lang)}">${MARK('#F4F1EA')}<span>KonttaBench</span></a>
        <p>${L('An open benchmark for AI systems doing accounting and tax work for real companies.', 'Un benchmark abierto de sistemas de IA que hacen la contabilidad y los impuestos de empresas reales.')}</p>
        <p class="made">${L('Created and funded by Kontta', 'Creado y financiado por Kontta')} → <a href="https://kontta.tech" rel="noopener">kontta.tech</a></p>
        <p>${L('Contact', 'Contacto')}: <a href="mailto:hello@konttabench.org">hello@konttabench.org</a><br>${L('Submissions', 'Envíos')}: <a href="mailto:submissions@konttabench.org">submissions@konttabench.org</a></p>
      </div>
      ${foot}
    </div>
    <div class="foot-bottom">
      <p>${L('Code: Apache-2.0. Public tasks: CC BY 4.0. Hidden tasks are never distributed.', 'Código: Apache-2.0. Tareas públicas: CC BY 4.0. Las tareas ocultas no se distribuyen nunca.')}</p>
      <p>${L('Sustraiak Ventures, S.L.U. (brand Kontta), NIF B26605352, Alameda de Mazarredo 25, 1.º, 48009 Bilbao (Bizkaia), Spain.', 'Sustraiak Ventures, S.L.U. (marca Kontta), NIF B26605352, Alameda de Mazarredo 25, 1.º, 48009 Bilbao (Bizkaia), España.')}</p>
      <p><a href="${href('terms', lang)}">${L('Terms', 'Condiciones')}</a> · <a href="${href('privacy', lang)}">${L('Privacy', 'Privacidad')}</a> · ${L('No cookies, no trackers.', 'Sin cookies ni rastreadores.')}</p>
    </div>
  </div>
</footer>
${scripts}
</body>
</html>
`;
}

// Page header block.
export function pageHead({ eyebrow, title, lede, actions = '' }) {
  return `<header class="page-head"><div class="wrap">
  ${eyebrow ? `<p class="eyebrow">${eyebrow}</p>` : ''}
  <h1>${title}</h1>
  ${lede ? `<p class="lede">${lede}</p>` : ''}
  ${actions ? `<div class="actions">${actions}</div>` : ''}
</div></header>`;
}

// A long page with a sticky section index. sections: [{id, title, html}]
export function docPage({ sections, indexLabel, numbered = true }) {
  const toc = `<nav class="toc" aria-label="${esc(indexLabel)}"><p>${indexLabel}</p><ol>${
    sections.map((s) => `<li><a href="#${s.id}">${s.title}</a></li>`).join('')}</ol></nav>`;
  const body = sections.map((s, i) => `<section class="doc-section" id="${s.id}" aria-labelledby="${s.id}-h">
  <h2 id="${s.id}-h">${numbered ? `<span class="sec-no" aria-hidden="true">${String(i + 1).padStart(2, '0')}</span>` : ''}${s.title}</h2>
  ${s.html}
</section>`).join('\n');
  return `<div class="section"><div class="wrap split"><aside class="side">${toc}</aside><div>${body}</div></div></div>`;
}

export const arrow = '<span class="arr" aria-hidden="true">→</span>';
