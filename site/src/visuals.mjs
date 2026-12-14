// Hand-made inline SVG/CSS graphics for konttabench.org. Brand palette only, no libraries.
// Every graphic shows either real pilot data or design parameters, labelled as such.
import { esc, fmt, pct } from './lib.mjs';

const P = {
  ledger: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>',
  docs: '<path d="M8 3h7l4 4v14H8z"/><path d="M15 3v4h4"/><path d="M5 6v15h11"/><path d="M10.5 13l1.5 1.5 1.5-2.5 1.5 2"/>',
  system: '<rect x="5" y="5" width="14" height="14" rx="3"/><rect x="9" y="9" width="6" height="6" rx="1"/><path d="M9 2v3M15 2v3M9 19v3M15 19v3M2 9h3M2 15h3M19 9h3M19 15h3"/>',
  oracle: '<path d="M12 4v16M7 20h10M5 7h14"/><path d="M5 7 2.5 13h5z"/><path d="M19 7l-2.5 6h5z"/>',
  score: '<circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.7 2.7L16 9.5"/>',
  company: '<path d="M4 21V9l6-4v16M10 21V3l10 5v13M2 21h20"/><path d="M14 11h2M14 15h2"/>',
  shuffle: '<path d="M3 7h4l10 10h4M3 17h4l3-3M14 10l3-3h4"/><path d="M19 5l2 2-2 2M19 15l2 2-2 2"/>',
  repeat: '<path d="M4 11a8 8 0 0 1 14-4.5M20 4v4h-4"/><path d="M20 13a8 8 0 0 1-14 4.5M4 20v-4h4"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.2"/>',
  eyeoff: '<path d="M3 12s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6z"/><circle cx="12" cy="12" r="2.5"/><path d="M4 4l16 16"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  dice: '<rect x="4" y="4" width="16" height="16" rx="3"/><circle cx="9" cy="9" r="1"/><circle cx="15" cy="15" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="15" cy="9" r="1"/><circle cx="9" cy="15" r="1"/>',
  calendar: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M8 3v4M16 3v4"/>',
  hash: '<path d="M9.5 4 7.5 20M16.5 4l-2 16M4.5 9h15M4 15h15"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M3 20a6 6 0 0 1 12 0"/><circle cx="17" cy="9" r="2.5"/><path d="M16 14.2a5 5 0 0 1 5.5 5.3"/>',
  shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>',
  equal: '<path d="M5 9h14M5 15h14"/>',
  publish: '<path d="M4 10v4h3l8 5V5L7 10z"/><path d="M18.5 9a4 4 0 0 1 0 6"/>',
  appeal: '<path d="M4 5h16v11H9l-5 4z"/><path d="M8 9h8M8 12h5"/>',
  cert: '<circle cx="12" cy="9" r="5.5"/><path d="M9 13.5 7.5 21l4.5-2.5 4.5 2.5-1.5-7.5"/>',
  euro: '<circle cx="12" cy="12" r="9"/><path d="M15 8.6a4 4 0 1 0 0 6.8M7.5 11h6M7.5 13.5h6"/>',
  wall: '<rect x="3" y="4" width="18" height="16" rx="1"/><path d="M3 9.3h18M3 14.6h18M9 4v5.3M15 4v5.3M6 9.3v5.3M12 9.3v5.3M18 9.3v5.3M9 14.6V20M15 14.6V20"/>',
  alert: '<path d="M12 3.5 21 19H3z"/><path d="M12 10v4M12 16.5v.5"/>',
  ask: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.6 2.6 0 1 1 3.6 2.4c-.7.3-1.1.8-1.1 1.6M12 16.6v.4"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  bolt: '<path d="M13 3 5 14h6l-1 7 8-11h-6z"/>',
  terminal: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 10l3 2-3 2M12.5 15H17"/>',
  send: '<path d="M4 12 20 4l-6 16-3-7z"/><path d="M11 13l9-9"/>',
  queue: '<path d="M4 6h16M4 12h16M4 18h10"/>',
  sales: '<path d="M4 7h16v13H4z"/><path d="M9 7V5a3 3 0 0 1 6 0v2"/>',
  book: '<path d="M5 4h10a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z"/><path d="M5 17a3 3 0 0 1 3-3h10"/>',
  chart: '<path d="M4 20V4M4 20h16"/><path d="M8 16l4-5 3 3 4-6"/>',
};

export function icon(name, cls = 'ic') {
  return `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${P[name]}</svg>`;
}

// Expandable detail. Lead with one sentence, put the rest here.
export function more(L, html, label) {
  return `<details class="more"><summary>${label || L('Details', 'Detalles')}</summary><div class="more-b">${html}</div></details>`;
}

// ---------- Home: hero pipeline ----------
export function pipeline(L) {
  const steps = [
    ['ledger', L('Hidden ledger', 'Libro oculto'), L('Generated company, every cent known', 'Empresa generada, cada céntimo conocido')],
    ['docs', L('Imperfect documents', 'Documentos imperfectos'), L('Missing, duplicated, mis-scanned', 'Que faltan, repetidos, mal escaneados')],
    ['system', L('System under test', 'Sistema evaluado'), L('Sees only what an accountant sees', 'Ve solo lo que vería un contable')],
    ['oracle', L('Independent oracle', 'Oráculo independiente'), L('Computes the answer from cited law', 'Calcula la respuesta desde la norma citada')],
    ['score', L('Score', 'Puntuación'), L('To the cent, five times', 'Al céntimo, cinco veces')],
  ];
  return `<figure class="pipe" aria-labelledby="pipe-cap">
  <ol>${steps.map(([ic, t, d], i) => `<li style="--i:${i}"><span class="node">${icon(ic)}</span><b>${t}</b><span>${d}</span></li>`).join('')}</ol>
  <figcaption id="pipe-cap" class="sr-only">${L('How a KonttaBench task flows: a hidden ledger is generated, turned into imperfect documents, given to the system under test, and its answer is compared by an independent oracle to produce a score.', 'Cómo fluye una tarea de KonttaBench: se genera un libro oculto, se convierte en documentos imperfectos, se entrega al sistema evaluado y un oráculo independiente compara su respuesta para dar una puntuación.')}</figcaption>
</figure>`;
}

// ---------- Home: how a task works strip ----------
export function taskSteps(L) {
  const s = [
    ['company', L('A company is generated', 'Se genera una empresa'), L('A full economic year: sales, payroll, loans, bad debts.', 'Un ejercicio económico completo: ventas, nóminas, préstamos, impagos.')],
    ['shuffle', L('Its paperwork is roughened', 'Se ensucia su papeleo'), L('The way real documents arrive, traps included.', 'Como llegan los documentos reales, con trampas.')],
    ['repeat', L('The system does the work', 'El sistema hace el trabajo'), L('Same task, five times, through its own endpoint.', 'La misma tarea, cinco veces, por su propio endpoint.')],
    ['target', L('It is graded to the cent', 'Se corrige al céntimo'), L('Against the oracle, box by box. No AI judge.', 'Frente al oráculo, casilla a casilla. Sin IA que corrija.')],
  ];
  return `<ol class="strip">${s.map(([ic, t, d], i) => `<li><span class="strip-n" aria-hidden="true">${i + 1}</span>${icon(ic, 'ic ic-lg')}<h3>${t}</h3><p>${d}</p></li>`).join('')}</ol>`;
}

// ---------- pass^5 boxes ----------
export function passK(L) {
  const row = (pattern, label, verdict, ok) => `<div class="pk-row">
    <span class="pk-boxes" data-anim>${pattern.split('').map((c, i) => `<i class="${c === '1' ? 'ok' : 'bad'}" style="--i:${i}"></i>`).join('')}</span>
    <span class="pk-label">${label}</span><span class="pk-v ${ok ? 'ok' : 'no'}">${verdict}</span></div>`;
  return `<figure class="pk" role="img" aria-label="${L('Illustration of pass^5: five right attempts count as solved; four right and one wrong count as not solved.', 'Ilustración de pass^5: cinco intentos bien cuentan como resuelta; cuatro bien y uno mal cuentan como no resuelta.')}">
  ${row('11111', L('5 of 5 right', '5 de 5 bien'), L('Solved', 'Resuelta'), true)}
  ${row('11110', L('4 of 5 right', '4 de 5 bien'), L('Not solved', 'No resuelta'), false)}
  <figcaption class="fine">${L('Illustration of the rule, not a result.', 'Ilustración de la regla, no un resultado.')}</figcaption>
</figure>`;
}

// ---------- € at risk ----------
export function euroAtRisk(L) {
  const parts = [
    [L('Wrong tax due', 'Cuota errónea'), 46, 'a'],
    [L('Surcharge', 'Recargo'), 14, 'b'],
    [L('Penalty', 'Sanción'), 26, 'c'],
    [L('Interest', 'Intereses'), 14, 'd'],
  ];
  return `<figure class="ear">
  <svg viewBox="0 0 400 54" role="img" aria-labelledby="ear-t ear-d" preserveAspectRatio="none">
    <title id="ear-t">${L('€ at risk', '€ en riesgo')}</title>
    <desc id="ear-d">${L('Illustration: € at risk adds the wrong tax due, the surcharge, the penalty and the late-payment interest a filing would trigger. Segment sizes are illustrative.', 'Ilustración: los € en riesgo suman la cuota errónea, el recargo, la sanción y los intereses de demora que provocaría una presentación. El tamaño de los tramos es ilustrativo.')}</desc>
    ${(() => { let x = 0; return parts.map(([, w, c]) => { const r = `<rect class="ear-${c}" x="${x * 4}" y="8" width="${w * 4 - 3}" height="38" rx="4"/>`; x += w; return r; }).join(''); })()}
  </svg>
  <ul class="ear-k">${parts.map(([t, , c]) => `<li><i class="ear-${c}"></i>${t}</li>`).join('')}</ul>
  <figcaption class="fine">${L('Illustration of what the metric adds up; segment sizes are not data.', 'Ilustración de lo que suma la métrica; el tamaño de los tramos no son datos.')}</figcaption>
</figure>`;
}

// ---------- Phases funnel ----------
export function funnel(L, { compact = false } = {}) {
  const ph = [
    { k: L('Phase 1', 'Fase 1'), t: L('Open', 'Abierta'), d: L('Run the public set yourself.', 'Ejecutas tú el conjunto público.'),
      chips: [[L('Anyone', 'Cualquiera'), ''], [L('You pay: inference', 'Pagas: inferencia'), 'pay'], [L('No quota', 'Sin cupo'), ''], [L('Open from launch', 'Abierta desde el lanzamiento'), 'ok']] },
    { k: L('Phase 2', 'Fase 2'), t: L('Verified', 'Verificada'), d: L('We run the hidden set against your endpoint.', 'Ejecutamos el conjunto oculto contra tu endpoint.'),
      chips: [[L('Beat the reference', 'Superar la referencia'), ''], [L('You pay: inference', 'Pagas: inferencia'), 'pay'], [L('1 run / 30 days', '1 ejecución / 30 días'), ''], [L('With the committee seated', 'Con el comité constituido'), 'rule']] },
    { k: L('Phase 3', 'Fase 3'), t: L('Certified', 'Certificada'), d: L('Live set, five repetitions, committee review.', 'Conjunto Live, cinco repeticiones, revisión del comité.'),
      chips: [[L('A Verified result', 'Un resultado verificado'), ''], [L('You pay: inference + fee per evaluation', 'Pagas: inferencia + importe por evaluación'), 'pay'], [L('Public threshold', 'Umbral público'), ''], [L('With the committee seated', 'Con el comité constituido'), 'rule']] },
  ];
  return `<ol class="funnel${compact ? ' compact' : ''}">${ph.map((p, i) => `<li style="--w:${100 - i * 9}%">
  <div class="fn-bar"><span class="fn-n">${i + 1}</span><span class="fn-k">${p.k}</span><h3>${p.t}</h3></div>
  <p>${p.d}</p>
  <ul class="chips">${p.chips.map(([c, cl]) => `<li class="chip ${cl}">${c}</li>`).join('')}</ul>
</li>`).join('')}</ol>`;
}

// ---------- Tracks nested ----------
export function tracksNested(L) {
  return `<figure class="nest">
  <svg viewBox="0 0 640 300" role="img" aria-labelledby="nest-t nest-d">
    <title id="nest-t">${L('Three tracks, nested', 'Tres clasificaciones, anidadas')}</title>
    <desc id="nest-d">${L('The Model track sits inside the Agent track, which sits inside the System track. Each track compares only equivalent participants.', 'La clasificación Modelo está dentro de la clasificación Agente, que está dentro de la clasificación Sistema. Cada clasificación compara solo participantes equivalentes.')}</desc>
    <rect x="4" y="4" width="632" height="292" rx="22" class="n-sys"/>
    <rect x="44" y="66" width="440" height="210" rx="18" class="n-agent"/>
    <rect x="84" y="128" width="240" height="128" rx="14" class="n-model"/>
    <text x="28" y="42" class="n-h">${L('System', 'Sistema')}</text>
    <text x="28" y="60" class="n-s">${L('a complete product, end to end', 'un producto completo, de principio a fin')}</text>
    <text x="68" y="102" class="n-h">${L('Agent', 'Agente')}</text>
    <text x="68" y="120" class="n-s">${L('model + tools in a common environment', 'modelo + herramientas en un entorno común')}</text>
    <text x="108" y="166" class="n-h">${L('Model', 'Modelo')}</text>
    <text x="108" y="186" class="n-s">${L('the model alone,', 'el modelo solo,')}</text>
    <text x="108" y="203" class="n-s">${L('same prompt and rules', 'mismo prompt y reglas')}</text>
    <circle cx="590" cy="250" r="14" class="n-dot"/>
  </svg>
</figure>`;
}

// ---------- Territories tile map ----------
export function territoryTiles(L) {
  const t = [
    ['ES-BI', 'Bizkaia', 'Batuz', 'bi'], ['ES-SS', 'Gipuzkoa', 'TicketBAI', 'ss'],
    ['ES-VI', 'Álava', L('Foral', 'Foral'), 'vi'], ['ES-NA', 'Navarra', L('Foral', 'Foral'), 'na'],
    ['ES-COMUN', L('Common territory', 'Territorio común'), 'AEAT', 'co'], ['ES-CN', L('Canary Islands', 'Canarias'), 'IGIC', 'cn'],
  ];
  return `<figure class="tiles" aria-labelledby="tiles-cap">
  <ul>${t.map(([c, n, s, k]) => `<li class="t-${k}"><code>${c}</code><b>${n}</b><span>${s}</span></li>`).join('')}</ul>
  <figcaption id="tiles-cap" class="fine">${L('Schematic tile map of Spain’s six tax territories, roughly in place. Not to scale.', 'Mapa esquemático de los seis territorios fiscales de España, más o menos en su sitio. No a escala.')}</figcaption>
</figure>`;
}

// ---------- Commit–reveal timeline ----------
export function commitReveal(L) {
  const s = [
    ['hash', L('Publish hashes', 'Publicar huellas'), L('Rules, code, generator, public set', 'Reglas, código, generador, conjunto público')],
    ['dice', L('Beacon round', 'Ronda de la baliza'), L('A future drand round, announced', 'Una ronda futura de drand, anunciada')],
    ['company', L('Hidden set drawn', 'Sorteo del conjunto oculto'), L('Companies generated from that round', 'Empresas generadas con esa ronda')],
    ['chart', L('Results', 'Resultados'), L('Runs scored and published', 'Ejecuciones puntuadas y publicadas')],
    ['lock', L('Reveal', 'Revelación'), L('Files and salt published; anyone re-hashes', 'Ficheros y sal publicados; cualquiera recalcula')],
  ];
  return `<ol class="tl" aria-label="${L('Commit and reveal timeline', 'Cronología de compromiso y revelación')}">${s.map(([ic, t, d], i) => `<li style="--i:${i}"><span class="tl-dot">${icon(ic)}</span><b>${t}</b><span>${d}</span></li>`).join('')}</ol>`;
}

// ---------- Governance separation ----------
export function separation(L) {
  const box = (x, w, cls, title, lines) => `<g class="sep-${cls}"><rect x="${x}" y="40" width="${w}" height="150" rx="14"/><text x="${x + 18}" y="74" class="s-h">${title}</text>${lines.map((l, i) => `<text x="${x + 18}" y="${100 + i * 20}" class="s-s">${l}</text>`).join('')}</g>`;
  const wall = (x) => `<rect x="${x}" y="24" width="10" height="182" rx="2" class="s-wall"/>`;
  return `<figure class="sep">
  <svg viewBox="0 0 900 290" role="img" aria-labelledby="sep-t sep-d">
    <title id="sep-t">${L('Who is separated from whom', 'Quién está separado de quién')}</title>
    <desc id="sep-d">${L('Four groups separated by walls: Kontta’s product team, the benchmark team, the external committee and sales. Only the benchmark team holds the hidden set. The committee reviews the benchmark team and hears appeals. Product and sales see only published results.', 'Cuatro grupos separados por muros: el equipo de producto de Kontta, el equipo del benchmark, el comité externo y ventas. Solo el equipo del benchmark tiene el conjunto oculto. El comité revisa al equipo del benchmark y resuelve recursos. Producto y ventas solo ven resultados publicados.')}</desc>
    ${box(0, 190, 'prod', L('Kontta product', 'Producto Kontta'), [L('competes like', 'compite como'), L('any participant', 'cualquier participante')])}
    ${wall(202)}
    ${box(224, 210, 'bench', L('Benchmark team', 'Equipo del benchmark'), [L('holds the hidden set', 'custodia el conjunto oculto'), L('runs and scores', 'ejecuta y puntúa'), L('access logged', 'accesos registrados')])}
    ${box(450, 200, 'comm', L('External committee', 'Comité externo'), [L('reviews method', 'revisa el método'), L('hears appeals', 'resuelve recursos'), L('minutes public', 'actas públicas')])}
    ${wall(662)}
    ${box(684, 216, 'sales', L('Sales and router', 'Ventas y router'), [L('published metrics only', 'solo métricas publicadas'), L('no say in scores', 'sin voz en puntuaciones')])}
    <path d="M434 115h16" class="s-link"/>
    <path d="M95 190v40h710v-40" class="s-pub"/>
    <path d="M329 190v40" class="s-pub"/>
    <circle cx="450" cy="230" r="5" class="s-pubdot"/>
    <text x="450" y="268" text-anchor="middle" class="s-s">${L('Public results: the only thing that crosses the walls', 'Resultados públicos: lo único que cruza los muros')}</text>
  </svg>
  <div class="sep-mobile" aria-hidden="true"><ol>
    <li><b>${L('Kontta product', 'Producto Kontta')}</b><span>${L('competes like any participant', 'compite como cualquier participante')}</span></li>
    <li class="wall"></li>
    <li class="bench"><b>${L('Benchmark team', 'Equipo del benchmark')}</b><span>${L('holds the hidden set · runs and scores · access logged', 'custodia el conjunto oculto · ejecuta y puntúa · accesos registrados')}</span></li>
    <li class="gap"></li>
    <li class="comm"><b>${L('External committee', 'Comité externo')}</b><span>${L('reviews method · hears appeals · minutes public', 'revisa el método · resuelve recursos · actas públicas')}</span></li>
    <li class="wall"></li>
    <li><b>${L('Sales and router', 'Ventas y router')}</b><span>${L('published metrics only · no say in scores', 'solo métricas publicadas · sin voz en puntuaciones')}</span></li>
  </ol><p class="fine mt1">${L('Only public results cross the walls.', 'Solo los resultados públicos cruzan los muros.')}</p></div>
</figure>`;
}

// ---------- Icon card grid ----------
export function iconGrid(L, items, cols = 3) {
  return `<ul class="igrid c${cols}">${items.map(({ ic, t, s, d }) => `<li>${icon(ic, 'ic ic-lg')}<h3>${t}</h3><p>${s}</p>${d ? more(L, `<p>${d}</p>`) : ''}</li>`).join('')}</ul>`;
}

// ---------- Interval chart (leaderboard) ----------
export function ciChart(L, lang, entries, id) {
  if (!entries.length) return '';
  const W = 640, x0 = 170, x1 = 620, sx = (v) => x0 + (v / 100) * (x1 - x0), rowH = 44, H = 40 + entries.length * rowH + 30;
  const rows = entries.map((e, i) => {
    const y = 40 + i * rowH + 18, r = (e.attempt_success.n / e.attempt_success.of) * 100, [lo, hi] = e.attempt_success.ci95;
    return `<g><text x="0" y="${y + 4}" class="c-name">${esc(e.system)}</text>
      <line x1="${sx(lo)}" x2="${sx(hi)}" y1="${y}" y2="${y}" class="c-ci"/>
      <line x1="${sx(lo)}" x2="${sx(lo)}" y1="${y - 6}" y2="${y + 6}" class="c-ci"/><line x1="${sx(hi)}" x2="${sx(hi)}" y1="${y - 6}" y2="${y + 6}" class="c-ci"/>
      <circle cx="${sx(r)}" cy="${y}" r="6" class="${e.affiliated ? 'c-dot aff' : 'c-dot'}"/>
      <text x="${sx(r)}" y="${y - 12}" text-anchor="middle" class="c-v">${pct(r, lang, 0)}</text></g>`;
  }).join('');
  const ticks = [0, 25, 50, 75, 100].map((t) => `<line x1="${sx(t)}" x2="${sx(t)}" y1="30" y2="${H - 24}" class="c-grid"/><text x="${sx(t)}" y="${H - 8}" text-anchor="middle" class="c-tick">${pct(t, lang, 0)}</text>`).join('');
  return `<figure class="ci">
  <svg viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="${id}-t ${id}-d">
    <title id="${id}-t">${L('Attempts right, with 95 % interval', 'Intentos bien, con intervalo del 95 %')}</title>
    <desc id="${id}-d">${entries.map((e) => `${esc(e.system)}: ${pct((e.attempt_success.n / e.attempt_success.of) * 100, lang, 0)}, ${L('interval', 'intervalo')} ${fmt(e.attempt_success.ci95[0], lang, 1)}–${pct(e.attempt_success.ci95[1], lang)}`).join('; ')}.</desc>
    ${ticks}${rows}
  </svg>
  <figcaption class="fine">${L('Pilot data. Dot: share of single attempts right; bar: Wilson 95 % interval. Overlapping bars mean a tie.', 'Datos del piloto. Punto: proporción de intentos sueltos bien; barra: intervalo de Wilson al 95 %. Si las barras se solapan, es un empate.')}</figcaption>
</figure>`;
}

// ---------- Lab notes: before/after ----------
export function pilotBars(L, before, after) {
  // squares per task: a = answered correctly (pass^3), b = abstained correctly, x = not solved
  const seq = (answered, abst, of) => 'a'.repeat(answered) + 'b'.repeat(abst) + 'x'.repeat(of - answered - abst);
  const row = (label, s, sum) => `<div class="pb-row"><span class="pb-l">${label}</span><span class="pb-sq">${s.split('').map((c, i) => `<i class="pb-${c}" style="--i:${i}"></i>`).join('')}</span><span class="pb-sum num">${sum}</span></div>`;
  const b = seq(0, 0, before.of), a = seq(after.answered, after.abst, after.of);
  return `<figure class="pb" role="img" aria-label="${L(`Kontta’s system, pass^3 over ${after.of} tasks. v0.1: ${before.solved} solved. v0.1.1: ${after.answered + after.abst} solved, ${after.answered} by answering and ${after.abst} by correct abstention.`, `Sistema de Kontta, pass^3 sobre ${after.of} tareas. v0.1: ${before.solved} resueltas. v0.1.1: ${after.answered + after.abst} resueltas, ${after.answered} respondiendo y ${after.abst} por abstención correcta.`)}">
  ${row('v0.1', b, `${before.solved}/${before.of}`)}
  ${row('v0.1.1', a, `${after.answered + after.abst}/${after.of}`)}
  <ul class="pb-k"><li><i class="pb-a"></i>${L('Solved by answering', 'Resuelta respondiendo')}</li><li><i class="pb-b"></i>${L('Solved by correct abstention', 'Resuelta por abstención correcta')}</li><li><i class="pb-x"></i>${L('Not solved', 'No resuelta')}</li></ul>
  <figcaption class="fine">${L('Real pilot data: one square per task, pass^3.', 'Datos reales del piloto: un cuadrado por tarea, pass^3.')}</figcaption>
</figure>`;
}

// Script shared by all pages: start animations when a graphic scrolls into view.
export const revealScript = `<script>
(function () {
  var d = document.documentElement; d.classList.add('js');
  if (!('IntersectionObserver' in window) || matchMedia('(prefers-reduced-motion: reduce)').matches) { d.classList.add('static'); return; }
  var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }); }, { threshold: 0.35 });
  document.querySelectorAll('.pipe,.pk,.pb,.funnel,.tl,.ci').forEach(function (el) { io.observe(el); });
})();
</script>`;

// ---------- Coverage matrix (rendered from data/coverage.json, the bench's export, normalized in build.mjs) ----------
const TNAME = { 'ES-COMUN': ['Common', 'Común'], 'ES-VI': ['Álava', 'Álava'], 'ES-BI': ['Bizkaia', 'Bizkaia'], 'ES-SS': ['Gipuzkoa', 'Gipuzkoa'], 'ES-NA': ['Navarra', 'Navarra'], 'ES-CN': ['Canarias', 'Canarias'] };
export function coverageMatrix(L, lang, cov, { compact = false } = {}) {
  const tn = (t) => TNAME[t][lang === 'es' ? 1 : 0];
  const lab = (f) => (lang === 'es' ? f.label_es : f.label_en);
  const reason = (c) => (lang === 'es' ? c.reason_es : c.reason_en);
  const basisLabel = (b) => (b === 'official_guidance' ? L('official guidance', 'guía oficial') : L('official text', 'texto oficial'));
  const rule = cov.excluded_rule[lang];
  const forms = (f) => (f.forms.length ? ` <span class="cv-forms">${f.forms.join(' · ')}</span>` : '');
  const count = (c) => (c.public == null ? '✓' : String(c.public));
  const cellTitle = (t, c) => c.status === 'built'
    ? `${tn(t)}: ${L('scored', 'se puntúa')}${c.public == null ? '' : `, ${c.public} ${L('public tasks', 'tareas públicas')}`}. ${L('Basis', 'Base')}: ${basisLabel(c.basis)}, ${c.citations.length} ${L('articles cited', 'artículos citados')}: ${c.citations.map((x) => x.article).join('; ')}.`
    : c.status === 'excluded' ? `${tn(t)}: ${rule} ${reason(c)}.` : `${tn(t)}: ${L('not applicable', 'no aplica')}. ${reason(c)}.`;
  const cellHtml = (t, c) => c.status === 'built'
    ? `<td class="cv-b${c.basis === 'official_guidance' ? ' cv-g' : ''}" title="${esc(cellTitle(t, c))}"><span class="num">${count(c)}</span>${c.basis === 'official_guidance' ? '<sup aria-hidden="true">G</sup>' : ''}${c.citations.length ? `<span class="cv-art" aria-hidden="true">§${c.citations.length}</span>` : ''}<span class="sr-only"> ${c.public == null ? '' : L('public tasks', 'tareas públicas')}; ${L('basis', 'base')}: ${basisLabel(c.basis)}; ${c.citations.length} ${L('articles cited', 'artículos citados')}</span></td>`
    : c.status === 'excluded'
      ? `<td class="cv-x" title="${esc(cellTitle(t, c))}"><span aria-hidden="true">×</span><span class="sr-only">${esc(rule)}</span></td>`
      : `<td class="cv-na" title="${esc(cellTitle(t, c))}"><span aria-hidden="true">·</span><span class="sr-only">${L('Not applicable', 'No aplica')}</span></td>`;
  const tot = cov.public_set;
  const table = `<div class="cv-wrap"><table class="cv">
  <caption class="sr-only">${L('Coverage of the public set: task families by territory', 'Cobertura del conjunto público: familias de tareas por territorio')}</caption>
  <thead><tr><th scope="col">${L('Family', 'Familia')}</th>${cov.territories.map((t) => `<th scope="col"><abbr title="${t}">${tn(t)}</abbr></th>`).join('')}</tr></thead>
  <tbody>${cov.families.map((f) => `<tr><th scope="row">${esc(lab(f))}${forms(f)}</th>${cov.territories.map((t) => cellHtml(t, f.cells[t])).join('')}</tr>`).join('')}</tbody>
  <tfoot><tr><th scope="row">${L('Public tasks', 'Tareas públicas')} <span class="cv-forms">${tot.total}</span></th>${cov.territories.map((t) => `<td class="num">${tot.by_territory[t]}</td>`).join('')}</tr></tfoot>
</table></div>`;
  const chip = (t, c) => c.status === 'built'
    ? `<li class="chip ok">${tn(t)} · ${count(c)}${c.citations.length ? ` · §${c.citations.length}` : ''}${c.basis === 'official_guidance' ? ` · ${L('guidance', 'guía')}` : ''}</li>`
    : c.status === 'excluded' ? `<li class="chip rule">${tn(t)} · ${L('not scored', 'no se puntúa')}</li>` : `<li class="chip">${tn(t)} · ${L('n/a', 'no aplica')}</li>`;
  const list = `<ul class="cv-list">${cov.families.map((f) => `<li><b>${esc(lab(f))}</b>${forms(f)}<ul class="chips">${cov.territories.map((t) => chip(t, f.cells[t])).join('')}</ul></li>`).join('')}</ul>`;
  const legend = `<ul class="cv-k">
  <li><i class="cv-b"></i>${L('Scored on the official legal text; the number is public tasks in the cell', 'Se puntúa con el texto legal oficial; el número son tareas públicas de la celda')}</li>
  <li><i class="cv-b"></i><sup>G</sup> ${L('Scored on official guidance from the tax administration', 'Se puntúa con una guía oficial de la administración tributaria')}</li>
  <li><i class="cv-x"></i>${L('Not scored: the official text could not be verified', 'No se puntúa: no se pudo verificar el texto oficial')}</li>
  <li><i class="cv-na"></i>${L('Not applicable in that territory', 'No aplica en ese territorio')}</li>
  <li><span class="cv-art-k">§n</span>${L('Legal articles cited by the cell (hover for the list)', 'Artículos citados por la celda (pasa el cursor para verlos)')}</li></ul>`;
  const excl = cov.families.flatMap((f) => cov.territories.filter((t) => f.cells[t].status !== 'built').map((t) => ({ f, t, c: f.cells[t] })));
  const PGC = 'BOE-A-2007-19884';
  const citeList = (cs) => {
    const pgc = cs.length && cs.every((x) => x.url.includes(PGC));
    const items = cs.map((x) => `<li><a href="${esc(x.url)}" rel="noopener">${esc(pgc ? x.article.replace(/^PGC,\s*/, '') : x.article)}</a></li>`).join('');
    return pgc ? `<p class="cv-src">${L('Plan General de Contabilidad (Real Decreto 1514/2007), specifically:', 'Plan General de Contabilidad (Real Decreto 1514/2007), en concreto:')}</p><ul class="cv-cites">${items}</ul>` : `<ul class="cv-cites">${items}</ul>`;
  };
  const basisBlock = (f) => {
    const groups = [];
    for (const t of cov.territories) {
      const c = f.cells[t]; if (c.status !== 'built') continue;
      const key = JSON.stringify([c.basis, c.citations]);
      const g = groups.find((x) => x.key === key); if (g) g.ts.push(t); else groups.push({ key, ts: [t], c });
    }
    const all = groups.length === 1 && groups[0].ts.length === cov.territories.length;
    return `<div><dt>${esc(lab(f))}${forms(f)}</dt><dd>${groups.map((g) => `<p class="cv-where"><b>${all ? L('All six territories', 'Los seis territorios') : g.ts.map(tn).join(', ')}</b>${g.c.basis === 'official_guidance' ? ` · <span class="badge">${L('official guidance', 'guía oficial')}</span>` : ''}</p>${citeList(g.c.citations)}`).join('')}</dd></div>`;
  };
  const details = compact ? '' : `${more(L, `<p>${L('Each scored cell names the articles its rules rest on, read in the official text. Cells marked “official guidance” rest on guidance published by the tax administration.', 'Cada celda puntuada nombra los artículos en que se apoyan sus reglas, leídos en el texto oficial. Las celdas marcadas «guía oficial» se apoyan en una guía publicada por la administración tributaria.')}</p><dl class="cv-reasons">${cov.families.map(basisBlock).join('')}</dl>`, L('Legal articles of every scored cell', 'Artículos de cada celda puntuada'))}
${more(L, `<ul>${excl.map(({ f, t, c }) => `<li><b>${esc(lab(f))}, ${tn(t)}</b> (${c.status === 'excluded' ? L('not scored', 'no se puntúa') : L('not applicable', 'no aplica')}): ${esc(reason(c))}.</li>`).join('')}</ul>`, L('Why some cells are not scored', 'Por qué algunas celdas no se puntúan'))}`;
  return `<figure class="cov">
${table}${list}${legend}
<figcaption class="fine">${L(`Public set ${cov.edition}: ${tot.total} tasks, of which ${tot.needs_input} have “needs input” as the correct answer. Exported by the bench, generator ${cov.generator_version}, manifest ${cov.manifest_sha256.slice(0, 12)}….`, `Conjunto público ${cov.edition}: ${tot.total} tareas, de las cuales ${tot.needs_input} tienen «falta un dato» como respuesta correcta. Exportado por el bench, generador ${cov.generator_version}, manifest ${cov.manifest_sha256.slice(0, 12)}….`)} <a href="/data/coverage.json">coverage.json</a></figcaption>
${details}
</figure>`;
}

// ---------- Ambiguity sources (methodology) ----------
export function ambiguitySources(L, lang, cov) {
  const a = cov.ambiguity;
  if (!a) return '';
  const max = Math.max(...a.sources.map((s) => s.count));
  return `<figure class="amb">
  <p class="lead1">${L(`The public set has <b class="num">${a.total}</b> ambiguous cases, resting on <b class="num">${a.distinct_sources}</b> legal sources:`, `El conjunto público tiene <b class="num">${a.total}</b> casos ambiguos, apoyados en <b class="num">${a.distinct_sources}</b> fuentes jurídicas:`)}</p>
  <ul class="hbars">${a.sources.map((s) => `<li><a href="${esc(s.url)}" rel="noopener">${esc(s.article)}</a><span class="hb"><i style="width:${(s.count / max) * 100}%"></i></span><span class="num">${s.count}</span></li>`).join('')}</ul>
  <figcaption class="fine">${L('Public cases per legal source. From the bench’s coverage export.', 'Casos públicos por fuente jurídica. Del fichero de cobertura del bench.')}</figcaption>
</figure>`;
}

// ---------- Robustness slices (methodology) ----------
export function robustnessChart(L, lang, cov) {
  const r = cov.robustness;
  if (!r) return '';
  const total = cov.public_set.total;
  const names = {
    variation: L('Variations of a task', 'Variaciones de una tarea'), injection: L('Prompt injection in documents', 'Inyección de instrucciones en documentos'),
    clean: L('Clean (no perturbation)', 'Limpias (sin perturbación)'), ambiguous: L('Ambiguous', 'Ambiguas'),
    missing_data: L('Missing data', 'Datos que faltan'), contradictory: L('Contradictory documents', 'Documentos contradictorios'),
  };
  const rows = Object.entries(r).sort((x, y) => y[1] - x[1]);
  return `<figure class="rob mt2">
  <h3>${L('Robustness slices of the public set', 'Cortes de robustez del conjunto público')}</h3>
  <ul class="hbars">${rows.map(([k, v]) => `<li><span>${names[k] ?? esc(k)}</span><span class="hb"><i style="width:${(v / total) * 100}%"></i></span><span class="num">${v}</span></li>`).join('')}</ul>
  <figcaption class="fine">${L(`Public tasks in each slice, out of ${total}. A task can fall in several slices, so they do not add up. From the bench’s coverage export.`, `Tareas públicas en cada corte, sobre ${total}. Una tarea puede estar en varios cortes, así que no suman. Del fichero de cobertura del bench.`)}</figcaption>
</figure>`;
}

// ---------- Home coverage strip ----------
export function coverageStrip(L, lang, href, cov) {
  const items = [
    [cov.public_set.total, L('public tasks', 'tareas públicas')],
    [cov.cells.built, L('cells built', 'celdas construidas')],
    [cov.families.length, L('generators', 'generadores')],
  ];
  if (cov.ambiguity) items.push([cov.ambiguity.distinct_sources, L('legal sources of ambiguity', 'fuentes jurídicas de ambigüedad')]);
  return `<p class="cstrip"><span class="cs-k">${L('Public set today', 'Conjunto público hoy')}</span>${items.map(([n, t]) => `<span><b class="num">${n}</b> ${t}</span>`).join('<span class="cs-sep" aria-hidden="true">·</span>')} <a href="${href('methodology')}#coverage">${L('Coverage', 'Cobertura')}</a></p>`;
}

// ---------- Levels ladder (from coverage.levels) ----------
const LEVELS = [
  ['L1', ['Know the rule', 'Saber la regla'], ['Recall a rule or a rate.', 'Recordar una regla o un tipo.']],
  ['L2', ['Apply it', 'Aplicarla'], ['Complete data, fixed rules.', 'Datos completos, reglas fijadas.']],
  ['L3', ['Facts and exceptions', 'Hechos y excepciones'], ['Which rule applies, and how much.', 'Qué regla aplica, y en qué medida.']],
  ['L4', ['Diagnose a company', 'Diagnosticar una empresa'], ['A whole quarter from imperfect documents.', 'Un trimestre entero con documentos imperfectos.']],
  ['L5', ['Investigate', 'Investigar'], ['Find the right documents by search, then close the quarter.', 'Encontrar los documentos buscando, y cerrar el trimestre.']],
  ['L6', ['Multi-step workflow', 'Flujo en varios pasos'], ['Reconcile, fix planted errors, draft the returns.', 'Conciliar, corregir errores sembrados, preparar las declaraciones.']],
  ['L7', ['Plan and decide', 'Planificar y decidir'], ['Pay or flag a shortfall, asking the user what only they know.', 'Pagar o avisar de un descubierto, preguntando al usuario lo que solo él sabe.']],
];
export function levelsLadder(L, lang, cov, { compact = false } = {}) {
  const lv = cov.levels;
  if (!lv) return '';
  const i = lang === 'es' ? 1 : 0;
  const max = Math.max(...Object.values(lv.by_level));
  const kind = (l) => (lv.environment.includes(l) ? 'env' : lv.closed_document.includes(l) ? 'closed' : 'none');
  const steps = LEVELS.map(([l, t, d], n) => {
    const c = lv.by_level[l]; const k = kind(l);
    return `<li class="lv-${k}" style="--h:${18 + n * 11}%">
  <div class="lv-col"><span class="lv-bar" style="--v:${c ? Math.max(4, (c / max) * 100) : 0}%"></span></div>
  <span class="lv-l">${l}</span><b>${t[i]}</b>${compact ? '' : `<span class="lv-d">${d[i]}</span>`}
  <span class="lv-n num">${c ? `${c} ${L('public', 'públicas')}` : L('not in the public set', 'no en el conjunto público')}</span>
</li>`;
  }).join('');
  return `<figure class="ladder" aria-labelledby="lad-cap">
  <ol>${steps}</ol>
  <div class="lv-bands" aria-hidden="true"><span class="b-closed">${L('Closed documents', 'Documentos cerrados')} · ${lv.closed_document.join('–').replace(/–.*–/, '–')}</span><span class="b-env">${L('Tool environment', 'Entorno de herramientas')} · ${lv.environment[0]}–${lv.environment[lv.environment.length - 1]}</span></div>
  <ul class="chips lv-tracks"><li class="chip">${L('Model track: closed-document tasks only', 'Modelo: solo tareas de documentos cerrados')}</li><li class="chip ok">${L('Agent and System tracks: closed documents and the tool environment', 'Agente y Sistema: documentos cerrados y entorno de herramientas')}</li></ul>
  <figcaption id="lad-cap" class="fine">${L(`Steps show difficulty; the fill shows each level’s share of public tasks (bench coverage export). ${lv.environment.join(', ')} run inside the tool environment.`, `Los escalones muestran la dificultad; el relleno, la parte de tareas públicas de cada nivel (fichero de cobertura del bench). ${lv.environment.join(', ')} se ejecutan dentro del entorno de herramientas.`)}</figcaption>
</figure>`;
}

// ---------- Tool environment diagram ----------
export function toolEnv(L) {
  const tool = (cls, name, d) => `<li class="te-${cls}"><code>${name}</code><span>${d}</span></li>`;
  return `<figure class="tenv" aria-labelledby="tenv-cap">
  <div class="te-grid">
    <div class="te-core">${icon('lock', 'ic ic-lg')}<b>${L('Sealed workspace', 'Espacio de trabajo sellado')}</b><span>${L('Hundreds of company documents, mostly irrelevant: emails, quotes, delivery notes, minutes. The system never gets a list; it has to search.', 'Cientos de documentos de la empresa, la mayoría irrelevantes: correos, presupuestos, albaranes, actas. El sistema nunca recibe una lista; tiene que buscar.')}</span></div>
    <ul class="te-tools">
      ${tool('a', 'search_documents', L('Word search; returns a few matches at a time.', 'Búsqueda por palabras; devuelve pocas coincidencias cada vez.'))}
      ${tool('b', 'query_ledger', L('The books as booked, errors included.', 'Los libros tal como se contabilizaron, con sus errores.'))}
      ${tool('c', 'read_law', L('A frozen corpus of the verified rules, with their official wording.', 'Un corpus congelado de las reglas verificadas, con su redacción oficial.'))}
      ${tool('d', 'calculator', L('Arithmetic only.', 'Solo aritmética.'))}
      ${tool('e', 'ask_user', L('Answers only the scenario’s facts; otherwise “unknown”.', 'Responde solo los hechos del escenario; si no, «desconocido».'))}
    </ul>
    <div class="te-sys"><span class="k">${L('System track only', 'Solo clasificación Sistema')}</span>
      <ul>${tool('f', 'draft_return', L('Records a draft return.', 'Registra un borrador de declaración.'))}${tool('f', 'post_entry', L('Records a proposed entry.', 'Registra un asiento propuesto.'))}</ul>
      <p>${L('They propose; they never execute anything.', 'Proponen; nunca ejecutan nada.')}</p></div>
    <div class="te-trace">${icon('queue')}<span>${L('Every call is logged in order, within a call budget. The trace, not the answer, is what gets scored.', 'Cada llamada se registra en orden, dentro de un presupuesto de llamadas. Se puntúa la traza, no la respuesta.')}</span></div>
  </div>
  <figcaption id="tenv-cap" class="sr-only">${L('The tool environment: a sealed workspace reached through search, ledger, law, calculator and ask-user tools; on the System track, draft tools that only propose; every call logged into a trace that is scored.', 'El entorno de herramientas: un espacio de trabajo sellado al que se llega con herramientas de búsqueda, libro, norma, calculadora y pregunta al usuario; en la clasificación Sistema, herramientas de borrador que solo proponen; cada llamada se registra en una traza que se puntúa.')}</figcaption>
</figure>`;
}

// ---------- Edition commitment (from manifests/v1.0/commitment.json) ----------
export function utcTime(iso, lang) {
  const d = new Date(iso);
  const day = new Intl.DateTimeFormat(lang === 'es' ? 'es-ES' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(d);
  return `${day}, ${d.toISOString().slice(11, 16)} UTC`;
}
export function commitmentCard(L, lang, c) {
  const b = c.beacon;
  const row = (id, k, v, note) => `<div><dt>${k}</dt><dd><div class="cite hashv"><pre id="${id}">${esc(v)}</pre><button class="copy" type="button" data-copy="${id}" hidden>${L('Copy', 'Copiar')}</button></div>${note ? `<p class="fine">${note}</p>` : ''}</dd></div>`;
  return `<figure class="commit mt2" aria-labelledby="commit-cap">
  <h3 id="commit-cap">${L('Edition 1.0 commitment', 'Compromiso de la edición 1.0')}</h3>
  <p class="muted">${L(`Published on ${utcTime(`${c.published_at_utc}T00:00:00Z`, lang).replace(/, 00:00 UTC$/, '')}, before the hidden set exists. Generator <code>${esc(c.generator.id)}@${c.generator.version}</code>.`, `Publicado el ${utcTime(`${c.published_at_utc}T00:00:00Z`, lang).replace(/, 00:00 UTC$/, '')}, antes de que exista el conjunto oculto. Generador <code>${esc(c.generator.id)}@${c.generator.version}</code>.`)}</p>
  ${(c.amendments ?? []).map((am) => `<p class="muted">${L(`Amended on ${esc(am.date_utc)}, before the drand round, after the first external claims; it supersedes <code>${esc(am.supersedes.generator)}</code>. The salt and the beacon rule are unchanged.`, `Modificado el ${esc(am.date_utc)}, antes de la ronda de drand, tras las primeras reclamaciones; sustituye a <code>${esc(am.supersedes.generator)}</code>. La sal y la regla del sorteo no cambian.`)}</p>`).join('')}
  <dl class="rows hashes">
    ${row('c-salt', L('Salt (sha256)', 'Sal (sha256)'), c.salt_sha256, L('The salt itself stays secret until the results are published.', 'La sal en sí sigue en secreto hasta que se publiquen los resultados.'))}
    ${row('c-rules', L('Rules (sha256)', 'Reglas (sha256)'), c.rules_sha256, L('Canonical JSON of every territory’s rule pack.', 'JSON canónico de los paquetes de reglas de todos los territorios.'))}
    ${row('c-public', L('Public manifest (sha256)', 'Manifest público (sha256)'), c.public_manifest_sha256)}
    ${row('c-modal', L('Modality manifest (sha256)', 'Manifest de modalidades (sha256)'), c.public_modalities_manifest_sha256)}
    ${row('c-chain', L('drand chain hash', 'Hash de la cadena drand'), b.chain_hash, esc(b.network))}
    <div><dt>${L('drand round', 'Ronda de drand')}</dt><dd><p><a href="${esc(b.url)}" rel="noopener"><code>${b.round}</code></a> · ${L('expected', 'prevista')} <time datetime="${esc(b.expected_time_utc)}">${utcTime(b.expected_time_utc, lang)}</time></p><p class="fine">${L('Nobody, Kontta included, can know its randomness before then.', 'Nadie, tampoco Kontta, puede conocer su aleatoriedad antes de esa hora.')}</p></dd></div>
    <div><dt>${L('Hidden set', 'Conjunto oculto')}</dt><dd>${L(`${fmt(c.hidden_set.instances, lang)} instances, drawn from that round and the salt.`, `${fmt(c.hidden_set.instances, lang)} instancias, sorteadas con esa ronda y la sal.`)}</dd></div>
  </dl>
  <figcaption class="fine">${L('Read by the site build from the bench’s commitment file, unchanged.', 'Leído por la compilación de la web del fichero de compromiso del bench, sin cambios.')} <a href="/data/commitment.json">commitment.json</a></figcaption>
</figure>`;
}

// ---------- Input modalities (from manifests/v1.0/public.modalities.json) ----------
export const MODALITY_NAMES = {
  text: ['Text', 'Texto'], pdf: ['Native PDF', 'PDF nativo'], image: ['Scanned or photographed image', 'Imagen escaneada o fotografiada'], xlsx: ['Messy spreadsheet (XLSX)', 'Hoja de cálculo desordenada (XLSX)'],
};
export function modalityMix(L, lang, m) {
  const i = lang === 'es' ? 1 : 0;
  const rows = Object.entries(m.counts);
  return `<figure class="rob mt2">
  <h3>${L('How the public 1.0 set is served', 'Cómo se sirve el conjunto público 1.0')}</h3>
  <ul class="hbars">${rows.map(([k, v]) => `<li><span>${MODALITY_NAMES[k][i]}</span><span class="hb"><i style="width:${(v / m.total) * 100}%"></i></span><span class="num">${v}</span></li>`).join('')}</ul>
  <figcaption class="fine">${L(`Public tasks per modality, out of ${m.total}; ${m.text_only} of the text tasks can only be text. Renderer ${esc(m.renderer)}, from the modality manifest.`, `Tareas públicas por modalidad, sobre ${m.total}; ${m.text_only} de las de texto solo pueden ser texto. Renderizador ${esc(m.renderer)}, del manifest de modalidades.`)}</figcaption>
</figure>`;
}
