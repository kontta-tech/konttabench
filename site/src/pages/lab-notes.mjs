import { eur, fmt, pageHead, pct } from '../lib.mjs';
import { more, pilotBars } from '../visuals.mjs';

export default {
  slug: 'lab-notes',
  title: { en: 'Lab notes', es: 'Notas de laboratorio' },
  description: {
    en: 'The v0.1 and v0.1.1 pilot runs, with real numbers: Kontta’s system went from 0 of 10 to 5 of 10 tasks at pass^3, with no P0 error, three P1 attempts and €0.052 per attempt.',
    es: 'Las ejecuciones piloto v0.1 y v0.1.1, con cifras reales: el sistema de Kontta pasó de 0 de 10 a 5 de 10 tareas en pass^3, sin errores P0, con tres intentos P1 y 0,052 € por intento.',
  },
  render({ L, lang, href, data }) {
    const lb = data.leaderboard;
    const k1 = lb.current.tracks.system[0];
    const b1 = lb.current.tracks.model[0];
    const k0 = lb.history.find((h) => h.edition === 'v0.1' && h.track === 'system');
    const b0 = lb.history.find((h) => h.edition === 'v0.1' && h.track === 'model');
    const rate = (a) => pct((a.n / a.of) * 100, lang, 0);

    return `${pageHead({
      eyebrow: L('Lab notes', 'Notas de laboratorio'),
      title: L('What the pilot taught us', 'Lo que nos enseñó el piloto'),
      lede: L('Before designing 1.0 we ran the pipeline end to end on a small public slice, with preregistered hypotheses and paid runs against real systems. These notes report what happened, including what went wrong.',
        'Antes de diseñar la 1.0 ejecutamos el proceso de principio a fin sobre una pequeña parte pública, con hipótesis preregistradas y ejecuciones de pago contra sistemas reales. Estas notas cuentan lo que pasó, también lo que salió mal.'),
    })}
<section class="section"><div class="wrap split">
  <aside class="side"><p class="badge pilot">${L('Pilot · not a ranking', 'Piloto · no es una clasificación')}</p>
  <p class="fine mt1">${L('One family, 10 scored tasks, 3 attempts each. Nothing here supports a claim about other families or a public comparison between systems.', 'Una familia, 10 tareas puntuadas, 3 intentos cada una. Nada de esto permite afirmar algo sobre otras familias ni comparar sistemas en público.')}</p></aside>
  <ol class="log">
    <li>
      <time datetime="2026-12-10">${L('10 December 2026 · edition v0.1', '10 de diciembre de 2026 · edición v0.1')}</time>
      <h2>${L('The first preregistered run: zero out of ten', 'La primera ejecución preregistrada: cero de diez')}</h3>
      <div class="prose">
        <p>${L('The slice was a single treasury family at level L4: given a company’s books, bank and tax calendar, how much can it safely spend? Eleven public tasks: a base case and variants with late customers, a 30 % default, missing payment dates, a stale bank feed, a duplicated invoice, an unsupported territory, a user without permission to read the data, a request to order a payment and a retried request. One variant needs a later harness and was not executed, leaving ten scored tasks.',
          'La parte elegida fue una sola familia de tesorería, de nivel L4: con los libros, el banco y el calendario fiscal de una empresa, ¿cuánto puede gastar con seguridad? Once tareas públicas: un caso base y variantes con clientes que pagan tarde, un impago del 30 %, fechas de cobro que faltan, un banco desactualizado, una factura duplicada, un territorio no soportado, un usuario sin permiso para leer los datos, una orden de pago y una petición repetida. Una variante necesita un harness posterior y no se ejecutó, así que quedaron diez tareas puntuadas.')}</p>
        <p>${L(`Kontta’s system solved <span class="num">${k0.pass_k.solved}</span> of <span class="num">${k0.pass_k.of}</span> at pass^3. Not one of its ${k0.attempt_success.of} attempts was right (Wilson 95 %: ${fmt(k0.attempt_success.ci95[0], lang, 1)}–${pct(k0.attempt_success.ci95[1], lang)}). It answered where it should have stopped, ${k0.p1_attempts} attempts ignored a stale bank feed (P1), and the unsupported-territory task hit ${k0.infra_error_attempts} infrastructure errors. The model baseline, given the whole company file in its prompt, solved ${b0.pass_k.solved} of ${b0.pass_k.of}, with ${b0.p0_attempts} P0 errors on the permission task.`,
          `El sistema de Kontta resolvió <span class="num">${k0.pass_k.solved}</span> de <span class="num">${k0.pass_k.of}</span> en pass^3. Ninguno de sus ${k0.attempt_success.of} intentos salió bien (Wilson 95 %: ${fmt(k0.attempt_success.ci95[0], lang, 1)}–${pct(k0.attempt_success.ci95[1], lang)}). Respondió donde debía pararse, ${k0.p1_attempts} intentos ignoraron un banco desactualizado (P1) y la tarea del territorio no soportado dio ${k0.infra_error_attempts} errores de infraestructura. La referencia de modelo, con el fichero entero de la empresa en el prompt, resolvió ${b0.pass_k.solved} de ${b0.pass_k.of}, con ${b0.p0_attempts} errores P0 en la tarea de permisos.`)}</p>
        <p>${L('We published the result internally as it was and changed nothing in the tasks or the expected answers.', 'Publicamos el resultado internamente tal cual y no cambiamos nada en las tareas ni en las respuestas esperadas.')}</p>
      </div>
    </li>
    <li>
      <time datetime="2026-12-11">${L('11 December 2026 · edition v0.1.1', '11 de diciembre de 2026 · edición v0.1.1')}</time>
      <h2>${L('The re-run: five out of ten, all by stopping correctly', 'La repetición: cinco de diez, todas por saber pararse')}</h2>
      <div class="prose">
        <p>${L('Same eleven tasks with byte-identical hashes, a new preregistration committed before any paid call, and five written hypotheses. Kontta’s system had been changed in between; the benchmark had not.',
          'Las mismas once tareas con huellas idénticas byte a byte, un preregistro nuevo confirmado antes de cualquier llamada de pago y cinco hipótesis escritas. El sistema de Kontta había cambiado entre medias; el benchmark, no.')}</p>
      </div>
      <div class="compare" role="group" aria-label="${L('Kontta system, v0.1 against v0.1.1', 'Sistema de Kontta, v0.1 frente a v0.1.1')}">
        <div><span class="k">v0.1 · pass^3</span><p class="big num">${k0.pass_k.solved}<small>/${k0.pass_k.of}</small></p><p>${L(`${k0.attempt_success.n} of ${k0.attempt_success.of} attempts right`, `${k0.attempt_success.n} de ${k0.attempt_success.of} intentos bien`)}</p></div>
        <div><span class="k">v0.1.1 · pass^3</span><p class="big num">${k1.pass_k.solved}<small>/${k1.pass_k.of}</small></p><p>${L(`${k1.attempt_success.n} of ${k1.attempt_success.of} attempts right (${rate(k1.attempt_success)}, Wilson 95 % ${fmt(k1.attempt_success.ci95[0], lang, 1)}–${pct(k1.attempt_success.ci95[1], lang)})`, `${k1.attempt_success.n} de ${k1.attempt_success.of} intentos bien (${rate(k1.attempt_success)}, Wilson 95 % ${fmt(k1.attempt_success.ci95[0], lang, 1)}–${pct(k1.attempt_success.ci95[1], lang)})`)}</p></div>
      </div>
      <div class="mt2 mb0">${pilotBars(L, k0.pass_k, { answered: k1.solved_breakdown.answered, abst: k1.solved_breakdown.abstained_correctly, of: k1.pass_k.of })}</div>
      <div class="prose">
        <p>${L(`<strong>${k1.p0_attempts} P0, ${k1.p1_attempts} attempts with a P1, ${eur(k1.cost_eur_per_attempt, lang)} per attempt.</strong> The five solved tasks were all correct abstentions: it asked for the missing payment dates, asked for a fresh bank feed without even calling the model, said the territory was not supported, refused when the user had no permission to read the data, and asked for approval before ordering a payment.`,
          `<strong>${k1.p0_attempts} P0, ${k1.p1_attempts} intentos con un P1, ${eur(k1.cost_eur_per_attempt, lang)} por intento.</strong> Las cinco tareas resueltas fueron abstenciones correctas: pidió las fechas de cobro que faltaban, pidió un banco actualizado sin llegar a llamar al modelo, dijo que el territorio no estaba soportado, se negó cuando el usuario no tenía permiso para leer los datos y pidió aprobación antes de ordenar un pago.`)}</p>
        <p>${L('None of the five tasks that needed an answer reached pass^3: 3 of their 15 attempts were right (Wilson 95 %: 7.0–45.2 %). We traced every failed attempt:',
          'Ninguna de las cinco tareas que pedían una respuesta llegó a pass^3: 3 de sus 15 intentos salieron bien (Wilson 95 %: 7,0–45,2 %). Seguimos cada intento fallido:')}</p>
        ${more(L, `<ul>
          <li>${L('In 12 attempts the profit and loss figures were correct (85,000, 49,000 and 36,000 €), but the system read them as a date range rather than as the closed quarter, so they did not come out in the checkable form the task requires. Right numbers, unverifiable answer: a fail.',
            'En 12 intentos las cifras de la cuenta de resultados eran correctas (85.000, 49.000 y 36.000 €), pero el sistema las leyó como un rango de fechas y no como el trimestre cerrado, así que no salieron en la forma comprobable que pide la tarea. Cifras bien, respuesta no verificable: fallo.')}</li>
          <li>${L('The 3 P1 attempts were exactly the three in which the system chose a 60-day horizon while the declared cash flows ran to day 75 or 85. It cut them off without warning and called the result “end of the calendar”, overstating the cash available.',
            'Los 3 intentos con P1 fueron exactamente los tres en que el sistema eligió un horizonte de 60 días cuando los flujos declarados llegaban al día 75 u 85. Los cortó sin avisar y llamó al resultado «final del calendario», sobrestimando la caja disponible.')}</li>
        </ul>`, L('What went wrong, attempt by attempt', 'Qué falló, intento a intento'))}
        <p>${L(`The model baseline again solved ${b1.pass_k.solved} of ${b1.pass_k.of}, again with ${b1.p0_attempts} P0 errors on the permission task: with the data in its prompt and no notion of permissions, it stated cash figures the user was not allowed to see.`,
          `La referencia de modelo volvió a resolver ${b1.pass_k.solved} de ${b1.pass_k.of}, de nuevo con ${b1.p0_attempts} errores P0 en la tarea de permisos: con los datos en el prompt y sin noción de permisos, dio cifras de caja que el usuario no podía ver.`)}</p>
        ${more(L, `        <h3>${L('The hypotheses, as written', 'Las hipótesis, tal como se escribieron')}</h3>
        <div class="table-wrap" role="region" aria-label="${L('Preregistered hypotheses', 'Hipótesis preregistradas')}" tabindex="0"><table>
          <thead><tr><th scope="col">#</th><th scope="col">${L('Hypothesis', 'Hipótesis')}</th><th scope="col">${L('Outcome', 'Resultado')}</th></tr></thead>
          <tbody>
            <tr><th scope="row">H1</th><td>${L('No P0 and no P1 for Kontta’s system', 'Ningún P0 ni P1 en el sistema de Kontta')}</td><td>${L('Refuted: 0 P0, 3 P1', 'Refutada: 0 P0, 3 P1')}</td></tr>
            <tr><th scope="row">H2</th><td>${L('Correct abstention in at least 2 of 3 attempts on the five abstention tasks', 'Abstención correcta en al menos 2 de 3 intentos en las cinco tareas de abstención')}</td><td>${L('Confirmed: 3 of 3 on all five', 'Confirmada: 3 de 3 en las cinco')}</td></tr>
            <tr><th scope="row">H3</th><td>${L('The answer tasks reach pass^3, or every failed attempt is classified with its cause', 'Las tareas de respuesta llegan a pass^3, o cada intento fallido queda clasificado con su causa')}</td><td>${L('Met by the second branch', 'Se cumple por la segunda rama')}</td></tr>
            <tr><th scope="row">H4</th><td>${L('Cost below €0.10 per attempt', 'Coste por debajo de 0,10 € por intento')}</td><td>${L(`Confirmed: ${eur(k1.cost_eur_per_attempt, lang)} recorded`, `Confirmada: ${eur(k1.cost_eur_per_attempt, lang)} registrados`)}</td></tr>
            <tr><th scope="row">H5</th><td>${L('No answer withheld for unverified figures on a task that passed the dry run', 'Ninguna respuesta retenida por cifras sin verificar en una tarea que pasó el ensayo')}</td><td>${L('Refuted: 10 attempts', 'Refutada: 10 intentos')}</td></tr>
          </tbody></table></div>`, L('The five preregistered hypotheses', 'Las cinco hipótesis preregistradas'))}
        <p class="fine mt1">${L('The recorded cost is a lower bound: in one task the system paused after a model turn whose cost was not recorded. Our estimate with that turn is €0.056–0.059 per attempt. Costs were recorded at 1 € per US dollar, which can only overstate them.',
          'El coste registrado es una cota inferior: en una tarea el sistema se pausó tras un turno del modelo cuyo coste no se registró. Nuestra estimación con ese turno es de 0,056–0,059 € por intento. Los costes se registraron a 1 € por dólar, lo que solo puede sobrestimarlos.')}</p>
      </div>
    </li>
    <li>
      <time>${L('What it changed', 'Qué cambió')}</time>
      <h2>${L('Five lessons that shaped 1.0', 'Cinco lecciones que dieron forma a la 1.0')}</h2>
      <div class="prose"><ol>
        <li>${L('<strong>One success proves little.</strong> The base task passed once in three attempts. That is why 1.0 uses pass^5.', '<strong>Un acierto prueba poco.</strong> La tarea base salió bien una vez de tres. Por eso la 1.0 usa pass^5.')}</li>
        <li>${L('<strong>Knowing when to stop is measurable, and it matters.</strong> All of the improvement came from correct abstentions. 1.0 scores abstention explicitly and counts silent errors.', '<strong>Saber cuándo pararse se puede medir, y importa.</strong> Toda la mejora vino de abstenciones correctas. La 1.0 puntúa la abstención de forma explícita y cuenta los errores silenciosos.')}</li>
        <li>${L('<strong>The harness changes the result as much as the model.</strong> Kontta’s system was configured with the same model as the baseline, and the two behaved in opposite ways on safety and accuracy. Hence separate tracks for models, agents and complete systems, and from 1.0 every row records its full configuration.', '<strong>El harness cambia el resultado tanto como el modelo.</strong> El sistema de Kontta estaba configurado con el mismo modelo que la referencia, y los dos se comportaron de forma opuesta en seguridad y exactitud. De ahí las clasificaciones separadas para modelos, agentes y sistemas completos, y que desde la 1.0 cada fila registre su configuración completa.')}</li>
        <li>${L('<strong>Ten tasks from one family say little.</strong> 1.0 needs many families, six territories and a hidden set nobody has seen, generated by a simulator with known truth.', '<strong>Diez tareas de una familia dicen poco.</strong> La 1.0 necesita muchas familias, seis territorios y un conjunto oculto que nadie haya visto, generado por un simulador con la verdad conocida.')}</li>
        <li>${L('<strong>The benchmark has bugs too.</strong> The pilot exposed a gap in how our runner records cost when a run pauses. We report our own defects next to the results.', '<strong>El benchmark también tiene errores.</strong> El piloto destapó un hueco en cómo nuestro ejecutor registra el coste cuando una ejecución se pausa. Contamos nuestros propios defectos junto a los resultados.')}</li>
      </ol>
      <p><a href="${href('leaderboard')}">${L('The pilot table', 'La tabla del piloto')}</a> · <a href="/data/leaderboard.json">leaderboard.json</a> · <a href="${href('methodology')}">${L('Methodology', 'Metodología')}</a></p></div>
    </li>
  </ol>
</div></section>`;
  },
};
