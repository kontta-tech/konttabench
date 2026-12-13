#!/usr/bin/env node
// Generates every SVG graphic of the README (.github/assets/*.svg) from the repository's own data.
//
//   npm run readme:assets            write the SVGs
//   node scripts/readme-assets.mjs --check   exit 1 if a committed SVG differs from what the data produces
//
// Inputs: coverage.json (territories, generators, task families, levels), manifests/v1.0/public.json (edition and
// case count, cross-checked against coverage.json), site/static/brand/logo-horizontal.svg (the logo) and the font
// subsets in .github/assets/fonts (built by scripts/readme-fonts.py; metrics.json holds their advance widths so text
// is measured and wrapped here, without a renderer). No number in a graphic is typed by hand.
//
// GitHub shows these files through <img>: no scripts, no external URLs. Fonts are embedded as base64 subsets, every
// animation is CSS inside the file and stops under prefers-reduced-motion, leaving the final state on screen.
// Each graphic comes in English and Spanish, light and dark.
import { readFileSync, writeFileSync, readdirSync, mkdirSync, unlinkSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, '.github', 'assets');
const FONT_DIR = join(OUT, 'fonts');

const cov = JSON.parse(readFileSync(join(ROOT, 'coverage.json'), 'utf8'));
const manifest = JSON.parse(readFileSync(join(ROOT, 'manifests', 'v1.0', 'public.json'), 'utf8'));
const metrics = JSON.parse(readFileSync(join(FONT_DIR, 'metrics.json'), 'utf8'));
const logoSrc = readFileSync(join(ROOT, 'site', 'static', 'brand', 'logo-horizontal.svg'), 'utf8');

if (manifest.cases.length !== cov.public_counts.total) {
  throw new Error(`coverage.json counts ${cov.public_counts.total} public cases, the manifest lists ${manifest.cases.length}`);
}
if (manifest.manifest_sha256 !== cov.manifest_sha256) {
  throw new Error('coverage.json was exported from a different manifest than manifests/v1.0/public.json');
}

// ---------------------------------------------------------------- fonts and text measurement
const FONTS = {
  display: { file: 'stix-600', family: 'KB Display', weight: 600, fallback: 'Georgia, "Times New Roman", serif' },
  text: { file: 'hanken-400', family: 'KB Text', weight: 400, fallback: 'system-ui, -apple-system, "Segoe UI", sans-serif' },
  bold: { file: 'hanken-600', family: 'KB Text', weight: 600, fallback: 'system-ui, -apple-system, "Segoe UI", sans-serif' },
  mono: { file: 'spline-mono-500', family: 'KB Mono', weight: 500, fallback: 'ui-monospace, "SF Mono", Menlo, monospace' },
};
const fontData = Object.fromEntries(Object.values(FONTS).map((f) => [f.file, readFileSync(join(FONT_DIR, `${f.file}.woff2`)).toString('base64')]));

function measure(str, font, size, tracking = 0) {
  const m = metrics[FONTS[font].file];
  let w = 0;
  for (const ch of str) w += m[ch] ?? 600;
  return (w / 1000) * size + tracking * size * [...str].length;
}

function wrap(str, font, size, maxW) {
  const words = str.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (line && measure(next, font, size) > maxW) { lines.push(line); line = word; } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// ---------------------------------------------------------------- palette (site/static/brand/tokens.css; dark from the «oscuro» logo)
const THEMES = {
  light: {
    bg: '#FAF8F4', surface: '#FFFFFF', sunken: '#F2EFE8', ink: '#211F1B', text2: '#57534B', muted: '#6E685E',
    rule: '#E7E2D7', rule2: '#D9D3C6', green: '#0E5F42', greenBg: '#E3EEE7', sage: '#7AB89A', warn: '#8A4A12', warnBg: '#F8EDE1',
    shadow: 'rgba(33,31,27,0.10)', tone2: '#8A8478',
  },
  dark: {
    bg: '#161512', surface: '#1F1D1A', sunken: '#272521', ink: '#F4F1EA', text2: '#BDB7AB', muted: '#A39D91',
    rule: '#2F2C27', rule2: '#48443C', green: '#9FD3B8', greenBg: '#1C3027', sage: '#7AB89A', warn: '#F0B37A', warnBg: '#3A2A1C',
    shadow: 'rgba(0,0,0,0.45)', tone2: '#8F897D',
  },
};

// ---------------------------------------------------------------- copy
const T = {
  en: {
    headline: 'How often does an AI get a company’s accounts and taxes wrong, and what does the mistake cost?',
    lede: 'An open benchmark for AI models, agents and complete systems on company accounting and tax work, graded to the cent against cited law.',
    command: 'npx konttabench@1.1.0 generate --split public',
    returnTitle: 'Quarterly VAT return',
    rows: ['Output VAT', 'Deductible input VAT', 'Result to pay'],
    oracle: 'oracle',
    silent: 'Silent error: no warning, 90.00 € off',
    illus: 'Illustration of the rule, not a result',
    amounts: ['12,390.00', '4,830.00', '7,650.00', '7,560.00'],
    heroDesc: 'KonttaBench logo and the question it answers: how often does an AI get a company’s accounts and taxes wrong, and what does the mistake cost? Beside it, an illustrated VAT return is checked box by box by the oracle: two boxes match, the result box says 7,650.00 where the oracle computes 7,560.00, a silent error of 90.00 euros. Illustration, not a result.',
    stages: [
      ['Company simulator', 'Seeded: a full economic year, every cent known.', ['sales', 'payroll', 'loans', 'bad debts']],
      ['Imperfect observations', 'Documents, bank lines and ledger, the way a professional receives them.', ['missing', 'duplicated', 'mis-scanned', 'contradictory', 'prompt injection']],
      ['System under test', 'Sees only the observations, answers through its own endpoint.', null],
      ['Independent oracle', 'Computes the answer from the cited law. Shares no code with any product.', null],
      ['Score', 'Same task, five times. Graded box by box.', null],
    ],
    tracks: [['Model', 'the model alone, same prompt and rules'], ['Agent', 'model + tools in a common environment'], ['System', 'a complete product, end to end']],
    noLlm: 'No language model grades a figure.',
    metrics: ['pass^5', '€ at risk', 'silent errors', 'critical errors by type', 'abstention', 'cost and latency', 'robustness'],
    pipeFoot: 'Runs whose 95 % intervals overlap share a rank.',
    pipeTitle: 'How KonttaBench works',
    pipeDesc: 'Five steps. A seeded company simulator knows every cent. Its documents, bank lines and ledger are roughened into imperfect observations. The system under test (Model, Agent or System track) answers from those alone. An independent oracle computes the answer from the cited law. The score reports pass^5, euros at risk, silent errors, critical errors by type, abstention, cost and latency, and robustness.',
    territories: { 'ES-COMUN': 'Common territory', 'ES-VI': 'Álava', 'ES-BI': 'Bizkaia', 'ES-SS': 'Gipuzkoa', 'ES-NA': 'Navarra', 'ES-CN': 'Canary Islands' },
    covTitle: 'Coverage: generators by tax territory',
    publicTasks: 'public tasks',
    scored: 'scored',
    legend: ['Scored, official legal text', 'Scored, official guidance', 'Not scored: text not verified', 'Not applicable'],
    covFoot: (c) => `Public set ${c.edition} · ${c.total} tasks · ${c.built} of ${c.cells} cells scored · ${c.generator} · manifest ${c.sha}…`,
    covDesc: (c) => `Matrix of ${c.gens} generators in ${c.fams} task families against Spain’s six tax territories. ${c.built} of ${c.cells} cells are scored (${c.guidance} on official guidance), ${c.excluded} are not scored because the official text could not be verified and ${c.na} do not apply. Public tasks per territory: ${c.perT}.`,
    levelsTitle: 'Levels of difficulty',
    levels: [
      ['L1', 'Know the rule', 'Recall a rule or a rate.'],
      ['L2', 'Apply it', 'Complete data, fixed rules.'],
      ['L3', 'Facts and exceptions', 'Which rule applies, and how much.'],
      ['L4', 'Diagnose a company', 'A whole quarter from imperfect documents.'],
      ['L5', 'Investigate', 'Find the documents by search, then close the quarter.'],
      ['L6', 'Multi-step workflow', 'Reconcile, fix planted errors, draft the returns.'],
      ['L7', 'Plan and decide', 'Pay or flag a shortfall, asking what only the user knows.'],
    ],
    notPublic: 'not in the public set',
    closed: 'Closed documents',
    env: 'Tool environment',
    trackNote: ['Model track: closed-document tasks only', 'Agent and System tracks: both'],
    levelsDesc: (s) => `Seven levels from knowing a rule to planning and deciding. Public tasks per level: ${s}. L2 to L4 are closed-document tasks; L5 to L7 run inside the tool environment, which only the Agent and System tracks use.`,
    famTitle: 'Task families: one square per public task',
    famLegend: ['Closed-document task', 'Tool-environment task', 'Tones alternate between generators'],
    more: (n) => `+${n} more`,
    gens: (n) => (n === 1 ? '1 generator' : `${n} generators`),
    famDesc: (s) => `Unit chart of the public set by task family, one square per task, split by generator. ${s}.`,
  },
  es: {
    headline: '¿Cuánto se equivoca una IA con la contabilidad y los impuestos de una empresa, y cuánto cuesta el error?',
    lede: 'Un benchmark abierto de modelos, agentes y sistemas completos de IA en la contabilidad y los impuestos de una empresa, corregido al céntimo frente a la norma citada.',
    command: 'npx konttabench@1.1.0 generate --split public',
    returnTitle: 'IVA trimestral',
    rows: ['IVA devengado', 'IVA deducible', 'Resultado a ingresar'],
    oracle: 'oráculo',
    silent: 'Error silencioso: sin aviso, 90,00 € de diferencia',
    illus: 'Ilustración de la regla, no un resultado',
    amounts: ['12.390,00', '4.830,00', '7.650,00', '7.560,00'],
    heroDesc: 'Logo de KonttaBench y la pregunta que responde: ¿cuánto se equivoca una IA con la contabilidad y los impuestos de una empresa, y cuánto cuesta el error? Al lado, el oráculo revisa casilla a casilla una declaración de IVA ilustrada: dos casillas coinciden, la del resultado dice 7.650,00 donde el oráculo calcula 7.560,00, un error silencioso de 90,00 euros. Ilustración, no un resultado.',
    stages: [
      ['Simulador de empresas', 'Con semilla: un ejercicio completo, cada céntimo conocido.', ['ventas', 'nóminas', 'préstamos', 'impagos']],
      ['Observaciones imperfectas', 'Documentos, banco y libro, como los recibe un profesional.', ['que faltan', 'repetidos', 'mal escaneados', 'contradictorios', 'inyección de instrucciones']],
      ['Sistema evaluado', 'Ve solo las observaciones y responde por su propio endpoint.', null],
      ['Oráculo independiente', 'Calcula la respuesta desde la norma citada. No comparte código con ningún producto.', null],
      ['Puntuación', 'La misma tarea, cinco veces. Casilla a casilla.', null],
    ],
    tracks: [['Modelo', 'el modelo solo, mismo prompt y reglas'], ['Agente', 'modelo + herramientas en un entorno común'], ['Sistema', 'un producto completo, de principio a fin']],
    noLlm: 'Ningún modelo de lenguaje corrige una cifra.',
    metrics: ['pass^5', '€ en riesgo', 'errores silenciosos', 'errores críticos por tipo', 'abstención', 'coste y latencia', 'robustez'],
    pipeFoot: 'Las entradas cuyos intervalos del 95 % se solapan comparten puesto.',
    pipeTitle: 'Cómo funciona KonttaBench',
    pipeDesc: 'Cinco pasos. Un simulador de empresas con semilla conoce cada céntimo. Sus documentos, banco y libro se convierten en observaciones imperfectas. El sistema evaluado (clasificación Modelo, Agente o Sistema) responde solo con ellas. Un oráculo independiente calcula la respuesta desde la norma citada. La puntuación da pass^5, euros en riesgo, errores silenciosos, errores críticos por tipo, abstención, coste y latencia, y robustez.',
    territories: { 'ES-COMUN': 'Territorio común', 'ES-VI': 'Álava', 'ES-BI': 'Bizkaia', 'ES-SS': 'Gipuzkoa', 'ES-NA': 'Navarra', 'ES-CN': 'Canarias' },
    covTitle: 'Cobertura: generadores por territorio fiscal',
    publicTasks: 'tareas públicas',
    scored: 'se puntúan',
    legend: ['Se puntúa, texto legal oficial', 'Se puntúa, guía oficial', 'No se puntúa: texto sin verificar', 'No aplica'],
    covFoot: (c) => `Conjunto público ${c.edition} · ${c.total} tareas · ${c.built} de ${c.cells} celdas se puntúan · ${c.generator} · manifest ${c.sha}…`,
    covDesc: (c) => `Matriz de ${c.gens} generadores en ${c.fams} familias de tareas frente a los seis territorios fiscales de España. Se puntúan ${c.built} de ${c.cells} celdas (${c.guidance} con guía oficial), ${c.excluded} no se puntúan porque no se pudo verificar el texto oficial y ${c.na} no aplican. Tareas públicas por territorio: ${c.perT}.`,
    levelsTitle: 'Niveles de dificultad',
    levels: [
      ['L1', 'Saber la regla', 'Recordar una regla o un tipo.'],
      ['L2', 'Aplicarla', 'Datos completos, reglas fijadas.'],
      ['L3', 'Hechos y excepciones', 'Qué regla aplica, y en qué medida.'],
      ['L4', 'Diagnosticar una empresa', 'Un trimestre entero con documentos imperfectos.'],
      ['L5', 'Investigar', 'Encontrar los documentos buscando, y cerrar el trimestre.'],
      ['L6', 'Flujo en varios pasos', 'Conciliar, corregir errores sembrados, preparar las declaraciones.'],
      ['L7', 'Planificar y decidir', 'Pagar o avisar de un descubierto, preguntando lo que solo sabe el usuario.'],
    ],
    notPublic: 'no en el conjunto público',
    closed: 'Documentos cerrados',
    env: 'Entorno de herramientas',
    trackNote: ['Modelo: solo tareas de documentos cerrados', 'Agente y Sistema: ambas'],
    levelsDesc: (s) => `Siete niveles, de saber una regla a planificar y decidir. Tareas públicas por nivel: ${s}. De L2 a L4 son tareas de documentos cerrados; de L5 a L7 se ejecutan en el entorno de herramientas, que solo usan las clasificaciones Agente y Sistema.`,
    famTitle: 'Familias de tareas: un cuadrado por tarea pública',
    famLegend: ['Tarea de documentos cerrados', 'Tarea del entorno de herramientas', 'Los tonos alternan entre generadores'],
    more: (n) => `+${n} más`,
    gens: (n) => (n === 1 ? '1 generador' : `${n} generadores`),
    famDesc: (s) => `Gráfico de unidades del conjunto público por familia de tareas, un cuadrado por tarea, separado por generador. ${s}.`,
  },
};

const TERRITORIES = Object.keys(cov.public_counts.by_territory);
const label = (g, lang) => (lang === 'es' ? g.label_es : g.label_en);

// ---------------------------------------------------------------- SVG building blocks
class Doc {
  constructor(theme) { this.c = THEMES[theme]; this.used = new Set(); }

  text(x, y, str, { font = 'text', size = 16, fill = this.c.ink, anchor, tracking = 0, cls = '', extra = '' } = {}) {
    this.used.add(font);
    const f = FONTS[font];
    const a = anchor ? ` text-anchor="${anchor}"` : '';
    const ls = tracking ? ` letter-spacing="${+(tracking * size).toFixed(2)}"` : '';
    const c = cls ? ` class="${cls}"` : '';
    return `<text x="${+x.toFixed(2)}" y="${+y.toFixed(2)}"${c} font-family="${esc(`${f.family}, ${f.fallback}`)}" font-weight="${f.weight}" font-size="${size}" fill="${fill}"${a}${ls}${extra}>${esc(str)}</text>`;
  }

  fontCss() {
    return [...new Set([...this.used].map((k) => FONTS[k]))]
      .map((f) => `@font-face{font-family:"${f.family}";font-weight:${f.weight};font-style:normal;src:url(data:font/woff2;base64,${fontData[f.file]}) format("woff2")}`)
      .join('');
  }

  render({ w, h, title, desc, css = '', body }) {
    const style = `${this.fontCss()}text{font-kerning:normal;font-variant-numeric:tabular-nums}${css}@media (prefers-reduced-motion:reduce){*{animation:none!important}}`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-labelledby="t d">`
      + `<title id="t">${esc(title)}</title><desc id="d">${esc(desc)}</desc><style>${style}</style>`
      + `<rect x="0.5" y="0.5" width="${w - 1}" height="${h - 1}" rx="20" fill="${this.c.bg}" stroke="${this.c.rule}"/>${body}</svg>\n`;
  }
}

function logo(c, x, y, h) {
  const inner = logoSrc.replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '').replace(/<title[^>]*>[\s\S]*?<\/title>/, '')
    .replaceAll('#211F1B', c.ink).replace('<circle', '<circle class="logo-dot"');
  const w = (h * 674) / 88;
  return { svg: `<svg x="${x}" y="${y}" width="${+w.toFixed(2)}" height="${h}" viewBox="16 16 674 88" overflow="visible">${inner}</svg>`, w };
}

const ICONS = {
  company: '<path d="M4 21V9l6-4v16M10 21V3l10 5v13M2 21h20"/><path d="M14 11h2M14 15h2"/>',
  docs: '<path d="M8 3h7l4 4v14H8z"/><path d="M15 3v4h4"/><path d="M5 6v15h11"/><path d="M10.5 13l1.5 1.5 1.5-2.5 1.5 2"/>',
  system: '<rect x="5" y="5" width="14" height="14" rx="3"/><rect x="9" y="9" width="6" height="6" rx="1"/><path d="M9 2v3M15 2v3M9 19v3M15 19v3M2 9h3M2 15h3M19 9h3M19 15h3"/>',
  oracle: '<path d="M12 4v16M7 20h10M5 7h14"/><path d="M5 7 2.5 13h5z"/><path d="M19 7l-2.5 6h5z"/>',
  score: '<circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.7 2.7L16 9.5"/>',
};
const icon = (name, x, y, size, stroke) => `<g transform="translate(${x} ${y}) scale(${size / 24})" fill="none" stroke="${stroke}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${ICONS[name]}</g>`;

// ---------------------------------------------------------------- hero
function hero(theme, lang) {
  const d = new Doc(theme); const c = d.c; const t = T[lang];
  const W = 1200; const pad = 64;
  const parts = [];

  const lg = logo(c, pad, pad - 4, 42);
  parts.push(lg.svg);

  const hSize = 42; const hLead = hSize * 1.2;
  const leftW = 660;
  let y = pad + 118;
  for (const line of wrap(t.headline, 'display', hSize, leftW)) { parts.push(d.text(pad, y, line, { font: 'display', size: hSize, tracking: -0.01 })); y += hLead; }
  y += 10;
  const lSize = 19; const lLead = lSize * 1.5;
  for (const line of wrap(t.lede, 'text', lSize, 620)) { parts.push(d.text(pad, y, line, { size: lSize, fill: c.text2 })); y += lLead; }

  // command chip
  const cmdSize = 15;
  const cmdW = measure(`$ ${t.command}`, 'mono', cmdSize) + 32;
  const chipY = y + 18;
  if (cmdW <= leftW) {
    parts.push(`<rect x="${pad}" y="${chipY}" width="${+cmdW.toFixed(1)}" height="${cmdSize * 2.6}" rx="8" fill="${c.sunken}" stroke="${c.rule}"/>`);
    parts.push(d.text(pad + 16, chipY + cmdSize * 1.72, '$', { font: 'mono', size: cmdSize, fill: c.muted }));
    parts.push(d.text(pad + 16 + measure('$ ', 'mono', cmdSize), chipY + cmdSize * 1.72, t.command, { font: 'mono', size: cmdSize }));
  }
  const leftBottom = chipY + cmdSize * 2.6;

  // the return, checked box by box
  const pw = 380;
  const px = W - pad - pw;
  const py = pad - 4;
  const rowH = 58;
  const lab = 15.5; const amt = 18;
  const headH = 64; const rowsY = py + headH;
  const r3Extra = 30;
  const footY = rowsY + rowH * 3 + r3Extra + 8;
  const footH = 54;
  const ph = footY - py + footH + 44;
  const amtX = px + pw - 70; const markX = px + pw - 36;

  const panel = [];
  panel.push(`<rect x="${px}" y="${py}" width="${pw}" height="${ph}" rx="14" fill="${c.surface}" stroke="${c.rule}" filter="url(#sh)"/>`);
  panel.push(d.text(px + 24, py + 40, t.returnTitle, { font: 'bold', size: 16.5 }));
  const formW = measure('303', 'mono', 13) + 18;
  panel.push(`<rect x="${px + pw - 24 - formW}" y="${py + 23}" width="${+formW.toFixed(1)}" height="24" rx="3" fill="none" stroke="${c.rule2}"/>`);
  panel.push(d.text(px + pw - 24 - formW / 2, py + 40, '303', { font: 'mono', size: 13, fill: c.text2, anchor: 'middle' }));
  panel.push(`<path d="M${px} ${rowsY}h${pw}" stroke="${c.rule}"/>`);
  const check = (cx, cy, cls) => `<g class="${cls}"><circle cx="${cx}" cy="${cy}" r="11" fill="${c.greenBg}"/><path d="M${cx - 5} ${cy + 0.5}l3.3 3.3 6.2-6.6" fill="none" stroke="${c.green}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></g>`;
  const cross = (cx, cy, cls) => `<g class="${cls}"><circle cx="${cx}" cy="${cy}" r="11" fill="${c.warnBg}"/><path d="M${cx - 4} ${cy - 4}l8 8M${cx + 4} ${cy - 4}l-8 8" fill="none" stroke="${c.warn}" stroke-width="2" stroke-linecap="round"/></g>`;
  for (let i = 0; i < 3; i++) {
    const ry = rowsY + rowH * i + rowH / 2 + 6;
    panel.push(d.text(px + 24, ry, t.rows[i], { size: lab, fill: c.text2 }));
    panel.push(d.text(amtX, ry, t.amounts[i], { font: 'mono', size: amt, anchor: 'end', fill: c.ink }));
    if (i < 2) {
      panel.push(check(markX, ry - 6, `m${i + 1}`));
      panel.push(`<path d="M${px + 24} ${rowsY + rowH * (i + 1)}h${pw - 48}" stroke="${c.rule}" stroke-dasharray="2 4"/>`);
    } else {
      const aw = measure(t.amounts[2], 'mono', amt);
      panel.push(`<path class="strike" d="M${amtX - aw - 3} ${ry - amt * 0.33}h${aw + 6}" stroke="${c.warn}" stroke-width="2" pathLength="1"/>`);
      panel.push(cross(markX, ry - 6, 'm3'));
      const oy = ry + r3Extra;
      panel.push(`<g class="orc">${d.text(amtX - measure(t.amounts[3], 'mono', amt) - 12, oy, t.oracle, { font: 'mono', size: 12, fill: c.green, anchor: 'end', tracking: 0.04 })}${d.text(amtX, oy, t.amounts[3], { font: 'mono', size: amt, anchor: 'end', fill: c.green })}</g>`);
    }
  }
  panel.push(`<g class="foot"><rect x="${px + 16}" y="${footY}" width="${pw - 32}" height="${footH}" rx="8" fill="${c.warnBg}"/>`
    + `<path d="M${px + 34} ${footY + footH / 2 - 7}l8 14h-16z" fill="none" stroke="${c.warn}" stroke-width="1.6" stroke-linejoin="round"/>`
    + `${d.text(px + 54, footY + footH / 2 + 5, t.silent, { font: 'bold', size: 14, fill: c.warn })}</g>`);
  panel.push(d.text(px + 24, footY + footH + 28, t.illus, { size: 12.5, fill: c.muted }));
  // scan line
  panel.push(`<g class="scan"><rect x="${px + 1}" y="${rowsY}" width="${pw - 2}" height="2" fill="${c.sage}"/><rect x="${px + 1}" y="${rowsY - 18}" width="${pw - 2}" height="18" fill="url(#scanfade)"/></g>`);

  const H = Math.ceil(Math.max(leftBottom, py + ph) + (pad - 4));

  // faint grid of open boxes behind the panel (the logo's «casillas»)
  const cells = [];
  for (let gx = 700; gx < W - 10; gx += 58) for (let gy = 18; gy < H - 10; gy += 58) cells.push(`<rect x="${gx}" y="${gy}" width="44" height="44" rx="11"/>`);
  const grid = `<g clip-path="url(#card)"><g mask="url(#gm)" fill="none" stroke="${c.rule2}" stroke-width="1.5">${cells.join('')}</g></g>`;

  const scanTravel = rowH * 3;
  const defs = `<defs><filter id="sh" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="14" stdDeviation="18" flood-color="${c.shadow}"/></filter>`
    + `<linearGradient id="scanfade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c.sage}" stop-opacity="0"/><stop offset="1" stop-color="${c.sage}" stop-opacity="0.22"/></linearGradient>`
    + `<linearGradient id="gf" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset="0.55" stop-color="#fff" stop-opacity="0.7"/><stop offset="1" stop-color="#fff" stop-opacity="1"/></linearGradient>`
    + `<mask id="gm"><rect x="640" y="0" width="${W - 640}" height="${H}" fill="url(#gf)"/></mask>`
    + `<clipPath id="card"><rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="19"/></clipPath></defs>`;

  const css = `.logo-dot{transform-box:fill-box;transform-origin:center;animation:pop .9s cubic-bezier(.16,1,.3,1) .2s both}`
    + '@keyframes pop{0%{transform:scale(0);opacity:0}100%{transform:scale(1);opacity:1}}'
    + '.m1,.m2,.m3,.orc,.foot{transform-box:fill-box;transform-origin:center}'
    + '.m1{animation:m1 10s cubic-bezier(.16,1,.3,1) infinite}.m2{animation:m2 10s cubic-bezier(.16,1,.3,1) infinite}.m3{animation:m3 10s cubic-bezier(.16,1,.3,1) infinite}'
    + '.orc{animation:orc 10s cubic-bezier(.16,1,.3,1) infinite}.foot{animation:ft 10s cubic-bezier(.16,1,.3,1) infinite}'
    + '.strike{stroke-dasharray:1;animation:st 10s cubic-bezier(.16,1,.3,1) infinite}'
    + `.scan{opacity:0;animation:scan 10s linear infinite}`
    + '@keyframes m1{0%,16%{opacity:0;transform:scale(.4)}20%,90%{opacity:1;transform:scale(1)}96%,100%{opacity:0;transform:scale(1)}}'
    + '@keyframes m2{0%,26%{opacity:0;transform:scale(.4)}30%,90%{opacity:1;transform:scale(1)}96%,100%{opacity:0;transform:scale(1)}}'
    + '@keyframes m3{0%,36%{opacity:0;transform:scale(.4)}40%,90%{opacity:1;transform:scale(1)}96%,100%{opacity:0;transform:scale(1)}}'
    + '@keyframes st{0%,37%{stroke-dashoffset:1}43%,90%{stroke-dashoffset:0}96%,100%{stroke-dashoffset:1}}'
    + '@keyframes orc{0%,42%{opacity:0;transform:translateY(-6px)}48%,90%{opacity:1;transform:none}96%,100%{opacity:0;transform:none}}'
    + '@keyframes ft{0%,50%{opacity:0;transform:translateY(8px)}57%,90%{opacity:1;transform:none}96%,100%{opacity:0;transform:none}}'
    + `@keyframes scan{0%,8%{opacity:0;transform:translateY(0)}10%{opacity:1}42%{opacity:1;transform:translateY(${scanTravel}px)}46%,100%{opacity:0;transform:translateY(${scanTravel}px)}}`;

  return d.render({ w: W, h: H, title: `KonttaBench: ${t.headline}`, desc: t.heroDesc, css, body: defs + grid + parts.join('') + panel.join('') });
}

// ---------------------------------------------------------------- pipeline
function pipeline(theme, lang) {
  const d = new Doc(theme); const c = d.c; const t = T[lang];
  const W = 1200; const pad = 48;
  const node = 64;
  const vatCite = cov.families.find((f) => f.generator === 'vat_quarter').cells['ES-COMUN'].citations[0].article;
  const body = [];
  const tSize = 20; const dSize = 16; const sSize = 14.5;

  // content for one stage, laid out from (x, y) within width w; returns { svg, h }
  const stageBody = (i, x, y0, w) => {
    const [title, desc, chips] = t.stages[i];
    const out = []; let y = y0;
    out.push(d.text(x, y, title, { font: 'bold', size: tSize })); y += tSize * 1.45;
    for (const line of wrap(desc, 'text', dSize, w)) { out.push(d.text(x, y, line, { size: dSize, fill: c.text2 })); y += dSize * 1.45; }
    y += 10;
    const chip = (str, cx, cy, mono = false, tone = 'plain') => {
      const f = mono ? 'mono' : 'text';
      const cw = measure(str, f, sSize) + 18; const chH = sSize * 2;
      const fill = tone === 'green' ? c.greenBg : c.surface; const stroke = tone === 'green' ? 'none' : c.rule2;
      return { svg: `<rect x="${+cx.toFixed(1)}" y="${+cy.toFixed(1)}" width="${+cw.toFixed(1)}" height="${chH}" rx="3" fill="${fill}" stroke="${stroke}"/>${d.text(cx + 9, cy + sSize * 1.38, str, { font: f, size: sSize, fill: tone === 'green' ? c.green : c.text2 })}`, w: cw, h: chH };
    };
    const flow = (items, mono = false) => {
      let cx = x; let rowTop = y; let used = false;
      for (const it of items) {
        const ch = chip(it, 0, 0, mono);
        if (used && cx + ch.w > x + w) { cx = x; rowTop += ch.h + 6; }
        out.push(chip(it, cx, rowTop, mono).svg); cx += ch.w + 6; used = true;
      }
      y = rowTop + sSize * 2 + 4;
    };
    if (chips) flow(chips);
    if (i === 2) {
      t.tracks.forEach(([name, sub], k) => {
        const lines = wrap(sub, 'text', sSize, w - 28);
        const h = 16 + tSize * 0.85 + lines.length * sSize * 1.35 + 8;
        out.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8" fill="${k === 1 ? c.sunken : c.surface}" stroke="${c.rule}"/>`);
        out.push(d.text(x + 14, y + 12 + sSize * 1.2, name, { font: 'bold', size: sSize + 1.5 }));
        lines.forEach((l, j) => out.push(d.text(x + 14, y + 14 + sSize * 1.2 + (j + 1) * sSize * 1.35, l, { size: sSize, fill: c.text2 })));
        y += h + 6;
      });
    }
    if (i === 3) {
      const lines = wrap(vatCite, 'mono', sSize - 1, w - 30);
      const h = 14 + lines.length * (sSize + 5) + 6;
      out.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6" fill="${c.greenBg}"/><path d="M${x + 12} ${y + 10}v${h - 20}" stroke="${c.green}" stroke-width="1.5" stroke-linecap="round"/>`);
      lines.forEach((l, j) => out.push(d.text(x + 22, y + 10 + (j + 1) * (sSize + 5) - 4, l, { font: 'mono', size: sSize - 1, fill: c.green })));
      y += h + 12;
      for (const line of wrap(t.noLlm, 'text', sSize, w)) { out.push(d.text(x, y + sSize, line, { size: sSize, fill: c.muted })); y += sSize * 1.4; }
      y += 6;
    }
    if (i === 4) {
      t.metrics.forEach((m) => {
        const isMono = m === 'pass^5';
        out.push(`<rect x="${x}" y="${+(y + sSize * 0.35).toFixed(1)}" width="${sSize * 0.6}" height="${sSize * 0.6}" rx="2" fill="${c.sage}"/>`);
        out.push(d.text(x + sSize * 1.1, y + sSize * 0.95, m, { font: isMono ? 'mono' : 'text', size: sSize + (isMono ? 0 : 0.5), fill: c.ink }));
        y += sSize * 1.6;
      });
    }
    return { svg: out.join(''), h: y - y0 };
  };

  const nodeBox = (i, x, y) => {
    const n = ['company', 'docs', 'system', 'oracle', 'score'][i];
    const fill = i === 3 ? c.greenBg : i === 4 ? c.ink : c.surface;
    const stroke = i === 3 ? c.green : i === 4 ? c.ink : c.ink;
    const ic = i === 3 ? c.green : i === 4 ? c.bg : c.ink;
    return `<g class="n n${i}"><rect x="${x}" y="${y}" width="${node}" height="${node}" rx="14" fill="${fill}" stroke="${stroke}" stroke-width="1.5"/>${icon(n, x + (node - 28) / 2, y + (node - 28) / 2, 28, ic)}</g>`;
  };

  const stops = [];
  const colW = (W - pad * 2) / 5; const textW = colW - 24;
  const ny = pad + 44;
  body.push(d.text(pad, pad + 10, t.pipeTitle, { font: 'display', size: 28 }));
  let maxH = 0;
  for (let i = 0; i < 5; i++) {
    const x = pad + colW * i;
    stops.push(x + node / 2);
    const s = stageBody(i, x, ny + node + 38, textW);
    body.push(s.svg); maxH = Math.max(maxH, s.h);
  }
  const lineY = ny + node / 2;
  body.unshift(`<path class="flow" d="M${stops[0]} ${lineY}H${stops[4]}" stroke="${c.rule2}" stroke-width="1.5" stroke-dasharray="4 6" fill="none"/>`);
  for (let i = 0; i < 5; i++) body.push(nodeBox(i, stops[i] - node / 2, ny));
  body.push(`<g class="tok"><rect class="tok-sq" x="${stops[0] - 7}" y="${lineY - 7}" width="14" height="14" rx="3" fill="none" stroke="${c.ink}" stroke-width="2"/><circle class="tok-dot" cx="${stops[0]}" cy="${lineY}" r="7.5" fill="${c.sage}"/></g>`);
  const footY = ny + node + 38 + maxH + 26;
  body.push(`<path d="M${pad} ${footY - 22}H${W - pad}" stroke="${c.rule}"/>`);
  body.push(d.text(pad, footY + 4, t.pipeFoot, { size: 15, fill: c.muted }));
  const H = Math.ceil(footY + 30);

  // token animation: travels node to node, turns from an open box into the sage dot at the oracle
  const off = stops.map((s) => +(s - stops[0]).toFixed(1));
  const at = [0, 18, 36, 54, 72];
  const kf = [];
  off.forEach((o, i) => {
    kf.push(`${at[i]}%{transform:translateX(${o}px)}`);
    kf.push(`${at[i] + 9}%{transform:translateX(${o}px)}`);
  });
  kf.push(`100%{transform:translateX(${off[4]}px)}`);
  const nodeKf = at.map((a, i) => `@keyframes h${i}{0%,${Math.max(0, a - 1)}%{transform:scale(1)}${a + 3}%{transform:scale(1.07)}${a + 10}%,100%{transform:scale(1)}}.n${i}{animation:h${i} 10s cubic-bezier(.16,1,.3,1) infinite}`).join('');
  const css = '.n{transform-box:fill-box;transform-origin:center}'
    + `.tok{animation:tok 10s cubic-bezier(.65,0,.35,1) infinite}@keyframes tok{${kf.join('')}}`
    + '.tok-sq{animation:sq 10s linear infinite}.tok-dot{opacity:0;animation:dt 10s linear infinite;transform-box:fill-box;transform-origin:center}'
    + '@keyframes sq{0%{opacity:0}3%,53%{opacity:1}56%,100%{opacity:0}}'
    + '@keyframes dt{0%,53%{opacity:0;transform:scale(.3)}57%,92%{opacity:1;transform:scale(1)}97%,100%{opacity:0;transform:scale(1)}}'
    + '.flow{animation:fl 1.6s linear infinite}@keyframes fl{to{stroke-dashoffset:-20}}'
    + nodeKf + '@media (prefers-reduced-motion:reduce){.tok{display:none}}';
  return d.render({ w: W, h: H, title: t.pipeTitle, desc: t.pipeDesc, css, body: body.join('') });
}

// ---------------------------------------------------------------- coverage
function coverageStats(lang) {
  const t = T[lang];
  const gens = cov.families;
  const fams = [...new Set(gens.map((g) => g.family))];
  const guidance = gens.reduce((n, g) => n + TERRITORIES.filter((tt) => g.cells[tt].status === 'built' && g.cells[tt].basis === 'official_guidance').length, 0);
  return {
    edition: manifest.edition, total: cov.public_counts.total, built: cov.cells.built, excluded: cov.cells.excluded, na: cov.cells.na,
    cells: cov.cells.built + cov.cells.excluded + cov.cells.na, generator: cov.generator_version, sha: cov.manifest_sha256.slice(0, 12),
    gens: gens.length, fams: fams.length, guidance,
    perT: TERRITORIES.map((tt) => `${t.territories[tt]} ${cov.public_counts.by_territory[tt]}`).join(', '),
  };
}

const famOrder = () => {
  const fams = [...new Set(cov.families.map((g) => g.family))].sort();
  return fams.map((f) => ({ family: f, gens: cov.families.filter((g) => g.family === f) }));
};

function cellMark(c, x, y, s, cell, cls) {
  const r = s * 0.22;
  if (cell.status === 'built' && cell.basis === 'official_guidance') {
    return `<g class="${cls}"><rect x="${x + 0.75}" y="${y + 0.75}" width="${s - 1.5}" height="${s - 1.5}" rx="${r}" fill="none" stroke="${c.ink}" stroke-width="1.5"/><rect x="${x + s * 0.3}" y="${y + s * 0.3}" width="${s * 0.4}" height="${s * 0.4}" rx="${r * 0.5}" fill="${c.ink}"/></g>`;
  }
  if (cell.status === 'built') return `<rect class="${cls}" x="${x}" y="${y}" width="${s}" height="${s}" rx="${r}" fill="${c.ink}"/>`;
  if (cell.status === 'excluded') return `<rect class="${cls}" x="${x + 0.75}" y="${y + 0.75}" width="${s - 1.5}" height="${s - 1.5}" rx="${r}" fill="none" stroke="${c.tone2}" stroke-width="1.2" stroke-dasharray="2 2"/>`;
  return `<circle class="${cls}" cx="${x + s / 2}" cy="${y + s / 2}" r="${Math.max(1.4, s * 0.12)}" fill="${c.tone2}"/>`;
}

function legendRow(d, c, x, y, size, items, maxW) {
  const out = []; let cx = x; let cy = y; const s = size * 0.95;
  const fake = [{ status: 'built', basis: 'official_text' }, { status: 'built', basis: 'official_guidance' }, { status: 'excluded' }, { status: 'na' }];
  items.forEach((it, i) => {
    const w = s + 8 + measure(it, 'text', size) + 22;
    if (cx > x && cx + w > x + maxW) { cx = x; cy += size * 1.9; }
    out.push(cellMark(c, cx, cy - s * 0.85, s, fake[i], ''));
    out.push(d.text(cx + s + 8, cy, it, { size, fill: c.text2 }));
    cx += w;
  });
  return { svg: out.join(''), y: cy };
}

function coverage(theme, lang) {
  const d = new Doc(theme); const c = d.c; const t = T[lang]; const st = coverageStats(lang);
  const groups = famOrder();
  const body = []; const pad = 48;
  const W = 1200;
  body.push(d.text(pad, pad + 12, t.covTitle, { font: 'display', size: 28 }));

  // per-territory counts derived from the cells
  const counts = Object.fromEntries(TERRITORIES.map((tt) => [tt, { built: cov.families.filter((g) => g.cells[tt].status === 'built').length }]));

  const labelW = 230; const rightW = 150; const top = pad + 74;
  const gridX = pad + labelW; const gridW = W - pad * 2 - labelW - rightW;
  const gap = 7; const n = cov.families.length;
  const pitch = (gridW - gap * (groups.length - 1)) / n; const s = Math.floor(pitch - 3);
  const rowH = 34;
  // family headers
  let gx = gridX; const colX = [];
  groups.forEach((g) => {
    const w = g.gens.length * pitch - (pitch - s);
    body.push(`<path d="M${+gx.toFixed(1)} ${top - 12}h${+w.toFixed(1)}" stroke="${c.rule2}" stroke-width="1.5"/>`);
    if (measure(g.family, 'mono', 11) <= w + 4) body.push(d.text(gx + w / 2, top - 20, g.family, { font: 'mono', size: 11, fill: c.muted, anchor: 'middle' }));
    g.gens.forEach(() => { colX.push(gx); gx += pitch; });
    gx += gap;
  });
  // matrix
  TERRITORIES.forEach((tt, r) => {
    const y = top + r * rowH;
    body.push(d.text(pad, y + s - 1, t.territories[tt], { font: 'bold', size: 16.5 }));
    body.push(d.text(pad + labelW - 14, y + s - 1, tt, { font: 'mono', size: 11, fill: c.muted, anchor: 'end' }));
    cov.families.forEach((g) => {
      const gi = groups.findIndex((gr) => gr.gens.includes(g));
      const ci = groups.slice(0, gi).reduce((a, gr) => a + gr.gens.length, 0) + groups[gi].gens.indexOf(g);
      body.push(cellMark(c, colX[ci], y, s, g.cells[tt], `cv cv${ci}`));
    });
    const rx = W - pad - rightW + 22;
    body.push(d.text(rx, y + s - 1, String(cov.public_counts.by_territory[tt]), { font: 'mono', size: 17 }));
    body.push(d.text(rx + 36, y + s - 1, `${counts[tt].built}/${n} ${t.scored}`, { size: 12.5, fill: c.muted }));
  });
  body.push(d.text(W - pad - rightW + 22, top - 20, t.publicTasks, { size: 11.5, fill: c.muted }));
  const ly = top + TERRITORIES.length * rowH + 20;
  const lg = legendRow(d, c, pad, ly, 14.5, t.legend, W - pad * 2);
  body.push(lg.svg);
  body.push(`<path d="M${pad} ${lg.y + 22}H${W - pad}" stroke="${c.rule}"/>`);
  body.push(d.text(pad, lg.y + 48, t.covFoot(st), { font: 'mono', size: 12, fill: c.muted }));
  const H = Math.ceil(lg.y + 72);
  // columns appear left to right, once
  const css = '.cv{animation:cv .6s cubic-bezier(.16,1,.3,1) both}@keyframes cv{from{opacity:0}}'
    + Array.from({ length: n }, (_, i) => `.cv${i}{animation-delay:${(0.15 + i * 0.022).toFixed(3)}s}`).join('');
  return d.render({ w: W, h: H, title: t.covTitle, desc: t.covDesc(st), css, body: body.join('') });
}

// ---------------------------------------------------------------- levels
function levels(theme, lang) {
  const d = new Doc(theme); const c = d.c; const t = T[lang];
  const byLevel = cov.public_counts.by_level; const lv = cov.levels;
  const max = Math.max(...Object.values(byLevel));
  const kind = (l) => (lv.environment.includes(l) ? 'env' : lv.closed_document.includes(l) ? 'closed' : 'none');
  const W = 1200; const pad = 48; const body = [];
  body.push(d.text(pad, pad + 12, t.levelsTitle, { font: 'display', size: 28 }));
  const summary = t.levels.map(([l]) => `${l} ${byLevel[l] ?? 0}`).join(', ');
  const fillOf = (k) => (k === 'env' ? c.sage : c.ink);

  const colW = (W - pad * 2) / 7; const base = pad + 300; const maxBar = 210;
  t.levels.forEach(([l, name, desc], i) => {
    const x = pad + colW * i; const n = byLevel[l] ?? 0; const k = kind(l);
    const bw = colW - 34; const bh = n ? Math.max(6, (n / max) * maxBar) : maxBar * 0.12;
    if (n) {
      body.push(`<rect class="bar b${i}" x="${x}" y="${+(base - bh).toFixed(1)}" width="${bw}" height="${+bh.toFixed(1)}" rx="5" fill="${fillOf(k)}"/>`);
      body.push(d.text(x, base - bh - 12, String(n), { font: 'mono', size: 20 }));
    } else {
      body.push(`<rect x="${x + 0.75}" y="${+(base - bh).toFixed(1)}" width="${bw - 1.5}" height="${+bh.toFixed(1)}" rx="5" fill="none" stroke="${c.tone2}" stroke-dasharray="3 3"/>`);
      wrap(t.notPublic, 'text', 12.5, bw).forEach((ln, j, a) => body.push(d.text(x, base - bh - 12 - (a.length - 1 - j) * 16, ln, { size: 12.5, fill: c.muted })));
    }
    let y = base + 30;
    body.push(d.text(x, y, l, { font: 'mono', size: 14, fill: c.muted })); y += 24;
    for (const ln of wrap(name, 'bold', 16.5, colW - 16)) { body.push(d.text(x, y, ln, { font: 'bold', size: 16.5 })); y += 21; }
    y += 2;
    for (const ln of wrap(desc, 'text', 14, colW - 16)) { body.push(d.text(x, y, ln, { size: 14, fill: c.text2 })); y += 19; }
  });
  body.push(`<path d="M${pad} ${base + 0.5}H${W - pad}" stroke="${c.rule2}"/>`);
  // bands
  const bandY = base + 190;
  const band = (from, to, str, col) => {
    const x0 = pad + colW * from; const x1 = pad + colW * (to + 1) - 34;
    return `<path d="M${x0} ${bandY - 8}v8H${x1}v-8" fill="none" stroke="${col}" stroke-width="1.5"/>${d.text(x0, bandY + 22, str, { font: 'bold', size: 14, fill: c.ink })}`;
  };
  const idx = (l) => t.levels.findIndex(([x]) => x === l);
  body.push(band(idx(lv.closed_document[0]), idx(lv.closed_document.at(-1)), `${t.closed} · ${lv.closed_document[0]}–${lv.closed_document.at(-1)}`, c.ink));
  body.push(band(idx(lv.environment[0]), idx(lv.environment.at(-1)), `${t.env} · ${lv.environment[0]}–${lv.environment.at(-1)}`, c.sage));
  const ny = bandY + 58;
  body.push(`<path d="M${pad} ${ny - 22}H${W - pad}" stroke="${c.rule}"/>`);
  body.push(d.text(pad, ny, `${t.trackNote[0]}  ·  ${t.trackNote[1]}`, { size: 14, fill: c.muted }));
  const H = Math.ceil(ny + 28);
  const css = '.bar{transform-box:fill-box;transform-origin:bottom;animation:gr .9s cubic-bezier(.16,1,.3,1) both}@keyframes gr{from{transform:scaleY(0)}}'
    + t.levels.map((_, i) => `.b${i}{animation-delay:${(0.2 + i * 0.09).toFixed(2)}s}`).join('');
  return d.render({ w: W, h: H, title: t.levelsTitle, desc: t.levelsDesc(summary), css, body: body.join('') });
}

// ---------------------------------------------------------------- task families (unit chart)
function families(theme, lang) {
  const d = new Doc(theme); const c = d.c; const t = T[lang];
  const W = 1200; const pad = 48; const body = [];
  body.push(d.text(pad, pad + 12, t.famTitle, { font: 'display', size: 28 }));
  const groups = famOrder();
  const labW = 128; const s = 9; const pitch = s + 2.5;
  const areaX = pad + labW; const areaW = W - pad - areaX; const perRow = Math.floor((areaW + (pitch - s)) / pitch);
  const nameSize = 14;
  let y = pad + 62; let row = 0; const parts = [];
  for (const g of groups) {
    const n = g.gens.reduce((a, x) => a + x.public_count, 0);
    if (n !== cov.public_counts.by_task_family[g.family]) throw new Error(`family ${g.family}: generators add to ${n}, coverage.json says ${cov.public_counts.by_task_family[g.family]}`);
    body.push(d.text(pad, y + s, g.family, { font: 'mono', size: 15 }));
    body.push(d.text(pad + 44, y + s, String(n), { font: 'mono', size: 15, fill: c.muted }));
    let k = 0; const sq = [];
    g.gens.forEach((gen, gi) => {
      const fill = gen.environment ? c.sage : gi % 2 === 0 ? c.ink : c.tone2;
      for (let q = 0; q < gen.public_count; q++, k++) {
        const x = areaX + (k % perRow) * pitch; const yy = y + Math.floor(k / perRow) * pitch;
        sq.push(`<rect x="${+x.toFixed(1)}" y="${+yy.toFixed(1)}" width="${s}" height="${s}" rx="2" fill="${fill}"/>`);
      }
    });
    parts.push(row);
    body.push(`<g class="fr f${row}">${sq.join('')}</g>`);
    const rowsUsed = Math.ceil(k / perRow);
    y += rowsUsed * pitch + 17;
    // generator names on one line, the rest counted
    const names = g.gens.map((x) => label(x, lang).replace(/^L\d: (.)/, (_, ch) => ch.toUpperCase()));
    const meta = `${t.gens(g.gens.length)} · `;
    let line = meta; let shown = 0;
    for (const nm of names) {
      const sep = shown ? '; ' : '';
      const rest = names.length - shown - 1;
      const candidate = line + sep + nm;
      const tail = rest > 0 ? ` ${t.more(rest)}` : '';
      if (measure(candidate + tail, 'text', nameSize) > areaW) break;
      line = candidate; shown++;
    }
    if (shown < names.length) line += `${shown ? ' ' : ''}${t.more(names.length - shown)}`;
    body.push(d.text(areaX, y, line, { size: nameSize, fill: c.text2 }));
    y += 24; row++;
  }
  // legend
  y += 8;
  body.push(`<path d="M${pad} ${y - 14}H${W - pad}" stroke="${c.rule}"/>`);
  y += 16;
  const lgS = 13.5; let lx = pad;
  const items = [[c.ink, t.famLegend[0]], [c.sage, t.famLegend[1]], [null, t.famLegend[2]]];
  for (const [col, str] of items) {
    const w = (col ? 22 : 34) + measure(str, 'text', lgS) + 26;
    if (lx > pad && lx + w > W - pad) { lx = pad; y += lgS * 1.9; }
    if (col) body.push(`<rect x="${lx}" y="${y - lgS * 0.8}" width="${lgS * 0.85}" height="${lgS * 0.85}" rx="2" fill="${col}"/>`);
    else body.push(`<rect x="${lx}" y="${y - lgS * 0.8}" width="${lgS * 0.85}" height="${lgS * 0.85}" rx="2" fill="${c.ink}"/><rect x="${lx + lgS}" y="${y - lgS * 0.8}" width="${lgS * 0.85}" height="${lgS * 0.85}" rx="2" fill="${c.tone2}"/>`);
    body.push(d.text(lx + (col ? 22 : 34), y, str, { size: lgS, fill: c.text2 }));
    lx += w;
  }
  const H = Math.ceil(y + 30);
  const summary = groups.map((g) => `${g.family} ${cov.public_counts.by_task_family[g.family]} (${g.gens.map((x) => label(x, lang)).join('; ')})`).join('; ');
  const css = '.fr{animation:fr .7s cubic-bezier(.16,1,.3,1) both}@keyframes fr{from{opacity:0;transform:translateX(-10px)}}'
    + parts.map((i) => `.f${i}{animation-delay:${(0.1 + i * 0.06).toFixed(2)}s}`).join('');
  return d.render({ w: W, h: H, title: t.famTitle, desc: t.famDesc(summary), css, body: body.join('') });
}

// ---------------------------------------------------------------- build all
const GRAPHICS = { hero, pipeline, coverage, levels, families };

export function buildAll() {
  const files = {};
  for (const [name, fn] of Object.entries(GRAPHICS)) {
    for (const lang of ['en', 'es']) {
      for (const theme of ['light', 'dark']) {
        files[`${name}-${lang}-${theme}.svg`] = fn(theme, lang);
      }
    }
  }
  return files;
}

function main() {
  const check = process.argv.includes('--check');
  const files = buildAll();
  mkdirSync(OUT, { recursive: true });
  const existing = readdirSync(OUT).filter((f) => f.endsWith('.svg'));
  const problems = [];
  for (const [name, content] of Object.entries(files)) {
    let current = null;
    try { current = readFileSync(join(OUT, name), 'utf8'); } catch { /* missing */ }
    if (current === content) continue;
    if (check) problems.push(current === null ? `missing: ${name}` : `stale: ${name}`);
    else writeFileSync(join(OUT, name), content);
  }
  for (const f of existing) {
    if (files[f]) continue;
    if (check) problems.push(`not generated by this script: ${f}`);
    else unlinkSync(join(OUT, f));
  }
  if (check) {
    if (problems.length) {
      console.error(`README graphics are out of date (run npm run readme:assets):\n  ${problems.join('\n  ')}`);
      process.exit(1);
    }
    console.log(`${Object.keys(files).length} README graphics up to date`);
    return;
  }
  const sizes = Object.entries(files).map(([n, s]) => [n, Buffer.byteLength(s)]);
  for (const [n, b] of sizes) console.log(`${(b / 1024).toFixed(1).padStart(6)} KB  .github/assets/${n}`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
