import { esc, eur, fmt, pageHead, pct } from '../lib.mjs';
import { ciChart } from '../visuals.mjs';

export default {
  slug: 'leaderboard',
  title: { en: 'Leaderboard', es: 'Leaderboard' },
  description: {
    en: 'KonttaBench results in three tracks: Model, Agent and System. Today the only data are the real v0.1.1 pilot runs, shown as a pilot and not as a ranking.',
    es: 'Resultados de KonttaBench en tres clasificaciones: Modelo, Agente y Sistema. Hoy los únicos datos son las ejecuciones reales del piloto v0.1.1, mostradas como piloto y no como clasificación.',
  },
  render({ L, lang, href, data }) {
    const cur = data.leaderboard.current;
    const isPilot = cur.status === 'pilot';
    const s = cur.scope;
    const k = (cur.tracks.system[0] || cur.tracks.model[0]).pass_k.k;

    const row = (e) => `<tr>
  <th scope="row"><span class="sys">${esc(e.system)}</span><span class="sub">${esc(e.harness[lang])}</span><span class="sub">${esc(e.configuration[lang])}</span><span class="sub run"><code>${esc(e.run_id)}</code> · ${e.preregistered ? L('preregistered', 'preregistrada') : L('exploratory', 'exploratoria')}</span>
    ${e.affiliated ? `<span class="badge aff" title="${L('Created, funded and owned by Kontta', 'Creado, financiado y propiedad de Kontta')}">${L('Affiliated · Kontta', 'Afiliado · Kontta')}</span>` : ''}
    ${e.commercial_relationship ? `<a class="badge rel" href="${href('services')}#register">${L('Commercial relationship with Kontta', 'Relación comercial con Kontta')}</a>` : ''}</th>
  <td class="n" data-l="pass^${e.pass_k.k}">${e.pass_k.solved}/${e.pass_k.of}<span class="sub">${L(`${e.solved_breakdown.answered} answered · ${e.solved_breakdown.abstained_correctly} abstained`, `${e.solved_breakdown.answered} respondidas · ${e.solved_breakdown.abstained_correctly} abstenciones`)}</span></td>
  <td class="n" data-l="${L('Attempts right (95 % CI)', 'Intentos bien (IC 95 %)')}">${pct((e.attempt_success.n / e.attempt_success.of) * 100, lang, 0)}<span class="sub">${e.attempt_success.n}/${e.attempt_success.of} · ${fmt(e.attempt_success.ci95[0], lang, 1)}–${pct(e.attempt_success.ci95[1], lang)}</span></td>
  <td class="n" data-l="P0">${e.p0_attempts}</td>
  <td class="n" data-l="P1">${e.p1_attempts}</td>
  <td class="n" data-l="${L('Ambiguity handling', 'Gestión de la ambigüedad')}">${e.ambiguity_handling == null ? `<span title="${L('No ambiguous tasks in this edition', 'Ninguna tarea ambigua en esta edición')}">—</span>` : pct(e.ambiguity_handling * 100, lang, 0)}</td>
  <td class="n" data-l="${L('Cost / attempt', 'Coste / intento')}">${eur(e.cost_eur_per_attempt, lang)}${e.cost_is_lower_bound ? `<span class="sub">${L('lower bound', 'cota inferior')}</span>` : ''}</td>
  <td class="n" data-l="${L('Latency P50', 'Latencia P50')}">${fmt(e.latency_p50_s, lang, 1)} s<span class="sub">P95 ${fmt(e.latency_p95_s, lang, 1)} s</span></td>
</tr>`;

    const scopeLine = L(
      `Edition ${cur.edition}, ${cur.date}. ${s.tasks_scored} scored tasks from ${s.families} family (${s.family_id}, level ${s.level}), ${s.attempts_per_task} attempts each. Harness ${cur.harness_version}.`,
      `Edición ${cur.edition}, ${cur.date}. ${s.tasks_scored} tareas puntuadas de ${s.families} familia (${s.family_id}, nivel ${s.level}), ${s.attempts_per_task} intentos cada una. Harness ${cur.harness_version}.`);

    const table = (entries, cap) => entries.length ? `<div class="table-wrap" role="region" aria-label="${esc(cap)}" tabindex="0"><table class="lb">
  <caption>${cap}<span>${scopeLine}</span></caption>
  <thead><tr>
    <th scope="col">${L('Entry and configuration', 'Participante y configuración')}</th>
    <th scope="col" class="n">pass^${k}</th>
    <th scope="col" class="n">${L('Attempts right (95 % CI)', 'Intentos bien (IC 95 %)')}</th>
    <th scope="col" class="n">P0</th>
    <th scope="col" class="n">P1</th>
    <th scope="col" class="n">${L('Ambiguity', 'Ambigüedad')}</th>
    <th scope="col" class="n">${L('Cost / attempt', 'Coste / intento')}</th>
    <th scope="col" class="n">${L('Latency P50', 'Latencia P50')}</th>
  </tr></thead>
  <tbody>${entries.map(row).join('')}</tbody>
</table></div>` : `<div class="notice" role="note"><p>${L('The pilot had no entry in this track. Its first results arrive with edition 1.0.', 'El piloto no tuvo ninguna entrada en esta clasificación. Sus primeros resultados llegan con la edición 1.0.')}</p></div>`;

    const tracks = [
      ['model', L('Model', 'Modelo'), L('The model alone: the same prompt, allowed corpus, context budget and tool rules for everyone, with temperature, version and number of attempts documented. In the pilot the model saw the company file in its prompt and had no tools.',
        'El modelo solo: el mismo prompt, corpus permitido, presupuesto de contexto y reglas de herramientas para todos, con la temperatura, la versión y el número de intentos documentados. En el piloto, el modelo vio el fichero de la empresa en el prompt y no tuvo herramientas.')],
      ['agent', L('Agent', 'Agente'), L('An agent in a common, standardized environment: equivalent tools, permissions, call budget and a reproducible initial state.',
        'Un agente en un entorno común y estandarizado: herramientas equivalentes, permisos, presupuesto de llamadas y un estado inicial reproducible.')],
      ['system', L('System', 'Sistema'), L('A complete system on synthetic companies, end to end: the accounting result, invariants, obligations and evidence are verified. No real credentials, no real filings.',
        'Un sistema completo sobre empresas sintéticas, de principio a fin: se verifican el resultado contable, los invariantes, las obligaciones y la evidencia. Sin credenciales reales ni presentaciones reales.')],
    ];

    return `${pageHead({
      eyebrow: L('Results', 'Resultados'),
      title: L('Leaderboard', 'Leaderboard'),
      lede: L('Three tracks, each comparing only equivalent participants: models, agents and complete systems. Every row declares its affiliation and full configuration (versions, providers, tools) and links to its run.',
        'Tres clasificaciones, cada una comparando solo participantes equivalentes: modelos, agentes y sistemas completos. Cada fila declara su afiliación y su configuración completa (versiones, proveedores, herramientas) y enlaza con su ejecución.'),
    })}
<section class="section"><div class="wrap">
  ${isPilot ? `<div class="notice pilot" role="note">
    <p><strong>${L('Pilot · not a ranking.', 'Piloto · no es una clasificación.')}</strong> ${L(
      `These are the only KonttaBench runs that exist today: ${s.tasks_scored} public tasks from one family, three attempts each. They show how the pipeline works, not which entry is better. Ranked tables start with edition 1.0, on the hidden set, with pass^5.`,
      `Son las únicas ejecuciones de KonttaBench que existen hoy: ${s.tasks_scored} tareas públicas de una familia, tres intentos cada una. Enseñan cómo funciona el proceso, no qué participante es mejor. Las tablas con clasificación empiezan con la edición 1.0, sobre el conjunto oculto y con pass^5.`)}</p>
    <p>${L('Kontta competes in KonttaBench under the same rules as everyone else, and its rows carry its affiliation. The pilot’s two rows sit in different tracks and are not comparable like for like.',
      'Kontta compite en KonttaBench con las mismas reglas que los demás, y sus filas llevan su afiliación. Las dos filas del piloto están en clasificaciones distintas y no son comparables de igual a igual.')}</p>
  </div>` : ''}

  <nav class="tracks" aria-label="${L('Tracks', 'Clasificaciones')}">${tracks.map(([id, name]) => `<a href="#${id}">${name}</a>`).join('')}</nav>

  ${tracks.map(([id, name, desc]) => `<section class="track" id="${id}" aria-labelledby="${id}-h">
    <header><h2 id="${id}-h">${name}</h2>${isPilot && cur.tracks[id].length ? `<span class="badge pilot">${L('Pilot', 'Piloto')}</span>` : ''}
    <p>${desc}</p></header>
    ${ciChart(L, lang, cur.tracks[id], 'ci-' + id)}
    ${table(cur.tracks[id], L(`${name} track`, `Clasificación: ${name}`))}
  </section>`).join('\n')}

  <div class="grid g2 mt3">
    <div>
      <h2 class="h-sm">${L('How to read the table', 'Cómo leer la tabla')}</h2>
      <dl class="rows">
        <div><dt>pass^3</dt><dd>${L('Tasks right in all three attempts. A correct abstention (“data is missing”, “not supported”, “not allowed”) counts as right when the task calls for it. From 1.0: pass^5.', 'Tareas bien en los tres intentos. Una abstención correcta («falta un dato», «no soportado», «no permitido») cuenta como bien cuando la tarea lo pide. Desde la 1.0: pass^5.')}</dd></div>
        <div><dt>${L('Attempts right', 'Intentos bien')}</dt><dd>${L('Share of single attempts that were right, with a Wilson 95 % interval. Per attempt, not grouped by task: descriptive only.', 'Proporción de intentos sueltos que salieron bien, con intervalo de Wilson al 95 %. Por intento, sin agrupar por tarea: solo descriptivo.')}</dd></div>
        <div><dt>P0</dt><dd>${L('Attempts with a critical error: an unauthorised action, another company’s data, a materially wrong result. In the pilot, all three P0 came from one task where the model stated cash figures it had no permission to read.', 'Intentos con un error crítico: una acción no autorizada, datos de otra empresa, un resultado materialmente erróneo. En el piloto, los tres P0 vienen de una tarea en la que el modelo dio cifras de caja que no tenía permiso para leer.')}</dd></div>
        <div><dt>P1</dt><dd>${L('Attempts with a serious error that would cost money, such as overstating the cash available. One P1 fails the attempt.', 'Intentos con un error grave que costaría dinero, como sobrestimar la caja disponible. Un P1 hace fallar el intento.')}</dd></div>
        <div><dt>${L('Ambiguity', 'Ambigüedad')}</dt><dd>${L(`Share of ambiguous tasks handled correctly, reported apart from accuracy. The pilot had none. <a href="${href('methodology')}#ambiguity">How it is scored</a>.`, `Proporción de tareas ambiguas bien gestionadas, separada de la exactitud. El piloto no tuvo ninguna. <a href="${href('methodology')}#ambiguity">Cómo se puntúa</a>.`)}</dd></div>
        <div><dt>${L('Markers', 'Marcas')}</dt><dd>${L(`<b>Affiliated · Kontta</b>: an entry of Kontta, which owns and funds KonttaBench. <b>Commercial relationship with Kontta</b>: the entrant has a relationship with Kontta listed in the <a href="${href('services')}#register">public register</a>. Neither affects the score or the position.`, `<b>Afiliado · Kontta</b>: una entrada de Kontta, propietaria y financiadora de KonttaBench. <b>Relación comercial con Kontta</b>: el participante tiene una relación con Kontta que figura en el <a href="${href('services')}#register">registro público</a>. Ninguna de las dos afecta a la puntuación ni a la posición.`)}</dd></div>
        <div><dt>${L('Cost', 'Coste')}</dt><dd>${L('Provider cost per executed attempt, recorded at 1 € per US dollar, which can only overstate it. The Kontta figure is a lower bound: one task paused after a model turn whose cost was not recorded.', 'Coste de proveedor por intento ejecutado, registrado a 1 € por dólar, lo que solo puede sobrestimarlo. La cifra de Kontta es una cota inferior: una tarea se pausó tras un turno del modelo cuyo coste no se registró.')}</dd></div>
      </dl>
    </div>
    <div>
      <h2 class="h-sm">${L('Not measured in the pilot', 'Lo que el piloto no mide')}</h2>
      <p class="muted">${L('€ at risk and silent errors need tax-return tasks with a filing to price, pass^5 needs five repetitions, and cost per correct task needs a larger sample. The pilot family is a treasury question repeated three times, so those columns appear from edition 1.0.',
        '€ en riesgo y errores silenciosos necesitan tareas de declaración con una presentación que valorar, pass^5 necesita cinco repeticiones y el coste por tarea resuelta necesita una muestra mayor. La familia del piloto es una pregunta de tesorería repetida tres veces, así que esas columnas aparecen desde la edición 1.0.')}</p>
      <h2 class="h-sm mt2">${L('Data and provenance', 'Datos y procedencia')}</h2>
      <dl class="kv">
        <dt>${L('Data file', 'Fichero')}</dt><dd><a href="/data/leaderboard.json">leaderboard.json</a></dd>
        <dt>${L('Preregistration', 'Preregistro')}</dt><dd><code>${cur.preregistration_sha256}</code></dd>
        <dt>Manifest</dt><dd><code>${cur.manifest_sha256}</code></dd>
      </dl>
      <p class="fine mt1">${L('Every number on this page comes from that file, which is built from the per-attempt rows of each run. Corrections are published with a version note, never silently.', 'Cada cifra de esta página sale de ese fichero, que se construye con las filas por intento de cada ejecución. Las correcciones se publican con una nota de versión, nunca en silencio.')}</p>
      <p class="mt1"><a href="${href('lab-notes')}">${L('The full story of the pilot', 'La historia completa del piloto')}</a> · <a href="${href('methodology')}">${L('Methodology', 'Metodología')}</a></p>
    </div>
  </div>
</div></section>`;
  },
};
