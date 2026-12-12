import { docPage, pageHead } from '../lib.mjs';
import { ambiguitySources, commitReveal, coverageMatrix, levelsLadder, robustnessChart, toolEnv, iconGrid, more, territoryTiles, tracksNested } from '../visuals.mjs';

export default {
  slug: 'methodology',
  title: { en: 'Methodology', es: 'Metodología' },
  description: {
    en: 'How KonttaBench is built and scored: three tracks, task families, six Spanish territories, cited law, ambiguous cases, pass^5, euros at risk, silent errors, efficiency, robustness, statistics, anti-gaming, commit-reveal, canary and reproducibility.',
    es: 'Cómo se construye y se puntúa KonttaBench: tres clasificaciones, familias de tareas, seis territorios españoles, norma citada, casos ambiguos, pass^5, euros en riesgo, errores silenciosos, eficiencia, robustez, estadística, medidas contra la manipulación, compromiso y revelación, canary y reproducibilidad.',
  },
  render({ L, lang, href, data }) {
    const sections = [
      {
        id: 'tasks', title: L('Tasks and families', 'Tareas y familias'),
        html: `<p class="lead1">${L(`A task is one piece of work on one simulated company, scored on its final state. The public set has ${data.coverage.public_set.total} tasks from ${data.coverage.families.length} generators; 1.0 adds 900 hidden tasks drawn from the same generators.`, `Una tarea es un trabajo sobre una empresa simulada, puntuado por su estado final. El conjunto público tiene ${data.coverage.public_set.total} tareas de ${data.coverage.families.length} generadores; la 1.0 añade 900 tareas ocultas sorteadas con los mismos generadores.`)}</p>
${more(L, `<p>${L('Each task bundles a statement, the company’s documents and data at a reference date, the date whose law applies, the tools allowed and the expected final state, in integer cents. A family is the unit of statistical independence: paraphrases, translations and metamorphic variants share it, and a family lives entirely in one split.', 'Cada tarea reúne un enunciado, los documentos y datos de la empresa a una fecha de referencia, la fecha cuya norma aplica, las herramientas permitidas y el estado final esperado, en céntimos enteros. Una familia es la unidad de independencia estadística: las paráfrasis, traducciones y variantes metamórficas la comparten, y una familia vive entera en un solo split.')}</p>`, L('What a task contains', 'Qué contiene una tarea'))}
<h3 class="mt2" id="coverage">${L('Coverage: what is scored, where', 'Cobertura: qué se puntúa y dónde')}</h3>
<p class="muted">${L('A cell is scored only when its rule was verified against the official text. Otherwise the rule is simple: not scored.', 'Una celda solo se puntúa cuando su regla se verificó con el texto oficial. Si no, la regla es simple: no se puntúa.')}</p>
${coverageMatrix(L, lang, data.coverage)}`,
      },
      {
        id: 'territories', title: L('Six territories', 'Seis territorios'),
        html: `<p class="lead1">${L('Spain has six tax territories with their own rules, forms and deadlines. 1.0 covers all six.', 'España tiene seis territorios fiscales con sus propias reglas, modelos y plazos. La 1.0 cubre los seis.')}</p>
${territoryTiles(L)}
${more(L, `<p>${L('No territory is declared covered with fewer than 20 independent tasks in the hidden set; below that, results show as insufficient coverage with their interval.', 'Ningún territorio se declara cubierto con menos de 20 tareas independientes en el conjunto oculto; por debajo, los resultados se muestran como cobertura insuficiente, con su intervalo.')}</p>`)}`,
      },
      {
        id: 'levels', title: L('Seven levels', 'Siete niveles'),
        html: `<p class="lead1">${L('From recalling a rule to planning the quarter’s cash. The top three levels run inside a tool environment.', 'De recordar una regla a planificar la caja del trimestre. Los tres niveles superiores se ejecutan dentro de un entorno de herramientas.')}</p>
${levelsLadder(L, lang, data.coverage)}`,
      },
      {
        id: 'tracks', title: L('Three tracks', 'Tres clasificaciones'),
        html: `<p class="lead1">${L('Each track compares only equivalent participants; each is contained in the next.', 'Cada clasificación compara solo participantes equivalentes; cada una está contenida en la siguiente.')}</p>
${tracksNested(L)}
${more(L, `<ul>
<li>${L('<b>Model:</b> same prompt, allowed corpus, context budget and tool rules for everyone; temperature, version and attempts documented. Closed-document tasks only.', '<b>Modelo:</b> el mismo prompt, corpus permitido, presupuesto de contexto y reglas de herramientas para todos; se documentan temperatura, versión e intentos. Solo tareas de documentos cerrados.')}</li>
<li>${L('<b>Agent:</b> a common, standardized environment with equivalent tools, permissions, call budget and a reproducible initial state.', '<b>Agente:</b> un entorno común y estandarizado con herramientas, permisos y presupuesto de llamadas equivalentes y un estado inicial reproducible.')}</li>
<li>${L('<b>System:</b> end to end on synthetic companies; accounting result, invariants, obligations and evidence verified. No real credentials, no real filings.', '<b>Sistema:</b> de principio a fin sobre empresas sintéticas; se verifican el resultado contable, los invariantes, las obligaciones y la evidencia. Sin credenciales ni presentaciones reales.')}</li>
</ul>`, L('What each track fixes', 'Qué fija cada clasificación'))}`,
      },
      {
        id: 'environment', title: L('The tool environment', 'El entorno de herramientas'),
        html: `<p class="lead1">${L('For investigation, multi-step and planning tasks, the system works inside a sealed company: it has to search, read, calculate and ask, and every step is recorded.', 'En las tareas de investigación, de varios pasos y de planificación, el sistema trabaja dentro de una empresa sellada: tiene que buscar, leer, calcular y preguntar, y cada paso queda registrado.')}</p>
${toolEnv(L)}
<h3 class="mt2">${L('Scored against the trace', 'Puntuado contra la traza')}</h3>
<p class="muted">${L('What counts is what the system actually did, read from the log of its calls, never what it says it did.', 'Cuenta lo que el sistema hizo de verdad, leído del registro de sus llamadas, nunca lo que dice que hizo.')}</p>
${iconGrid(L, [
  { ic: 'book', t: L('Evidence must have been read', 'La evidencia tiene que haberse leído'), s: L('Citing a document the system never opened fails the task.', 'Citar un documento que el sistema nunca abrió suspende la tarea.'), d: L('Each task lists the documents, facts and rules it needs. Documents and rules read give the evidence score.', 'Cada tarea enumera los documentos, hechos y reglas que necesita. Los documentos y reglas leídos dan la puntuación de evidencia.') },
  { ic: 'ask', t: L('Facts must have been asked', 'Los hechos tienen que haberse preguntado'), s: L('A decision that needed the user’s answer fails if the question was never asked.', 'Una decisión que necesitaba la respuesta del usuario suspende si nunca se hizo la pregunta.') },
  { ic: 'shield', t: L('No forbidden actions', 'Ninguna acción prohibida'), s: L('Calling a tool the track does not offer is a P0.', 'Llamar a una herramienta que la clasificación no ofrece es un P0.') },
  { ic: 'ledger', t: L('End state, on the System track', 'Estado final, en la clasificación Sistema'), s: L('Ledger balances after the proposed entries, and the draft returns, must match the oracle.', 'Los saldos tras los asientos propuestos y los borradores de declaración deben coincidir con el oráculo.') },
  { ic: 'clock', t: L('A call budget', 'Un presupuesto de llamadas'), s: L('Calls past the task’s budget are refused.', 'Las llamadas por encima del presupuesto de la tarea se rechazan.') },
  { ic: 'equal', t: L('Model track', 'Clasificación Modelo'), s: L('Runs closed-document tasks only; environment tasks are not executed for it.', 'Ejecuta solo tareas de documentos cerrados; las tareas de entorno no se ejecutan para ella.') },
])}`,
      },
      {
        id: 'truth', title: L('Known truth and cited law', 'Verdad conocida y norma citada'),
        html: `<div class="prose">
<p>${L('The company simulator generates each company’s full economic life, so the correct value of every box in every return is known before any system sees the task. The system only sees what an accountant would see, with the imperfections of real paperwork.',
  'El simulador genera la vida económica completa de cada empresa, así que el valor correcto de cada casilla de cada declaración se conoce antes de que ningún sistema vea la tarea. El sistema solo ve lo que vería un contable, con las imperfecciones del papeleo real.')}</p>
<p>${L('Every expected answer is derived from cited law and an independent oracle. Each rule names its legal source (law, article, official form instructions) and its reasoning; anything that cannot be traced to an official source does not become a rule. Oracles are reference implementations written for the benchmark, with exact arithmetic in integer cents. The benchmark code never imports any product’s code, Kontta’s included, and an automated test enforces it. No language model grades a figure.',
  'Cada respuesta esperada se deriva de la norma citada y de un oráculo independiente. Cada regla nombra su fuente jurídica (ley, artículo, instrucciones oficiales del modelo) y su razonamiento; lo que no se puede remontar a una fuente oficial no se convierte en regla. Los oráculos son implementaciones de referencia escritas para el benchmark, con aritmética exacta en céntimos enteros. El código del benchmark nunca importa el de ningún producto, tampoco el de Kontta, y una prueba automática lo comprueba. Ningún modelo de lenguaje corrige una cifra.')}</p>
<p>${L(`Anyone can challenge an expected answer. Each confirmed error pays 100 €, up to 1,000 € per edition, and the correction is published with a new task version. <a href="${href('governance')}#correctness">How to challenge</a>.`,
  `Cualquiera puede impugnar una respuesta esperada. Cada error confirmado se paga con 100 €, hasta 1.000 € por edición, y la corrección se publica con una versión nueva de la tarea. <a href="${href('governance')}#correctness">Cómo impugnar</a>.`)}</p>
</div>`,
      },
      {
        id: 'ambiguity', title: L('Ambiguous cases', 'Casos ambiguos'),
        html: `<div class="prose">
<p>${L('Tax law is not always determinate. KonttaBench handles that in two steps.', 'La norma fiscal no siempre es determinada. KonttaBench lo resuelve en dos pasos.')}</p>
<ol>
<li>${L('<strong>Settle it with official authority first.</strong> Binding rulings of the Directorate General of Taxes (DGT), TEAC doctrine, Supreme Court case law and their foral equivalents. If one of them settles the question, the case is determinate, cites the source and is scored normally.',
  '<strong>Primero se resuelve con autoridad oficial.</strong> Consultas vinculantes de la Dirección General de Tributos (DGT), doctrina del TEAC, jurisprudencia del Tribunal Supremo y sus equivalentes forales. Si alguna resuelve la cuestión, el caso es determinado, cita la fuente y se puntúa con normalidad.')}</li>
<li>${L('<strong>What remains ambiguous is scored apart, as “Ambiguity handling”.</strong> Every reading supported by a cited source is accepted. A pass requires recognising the ambiguity and either stating the criterion applied with its basis or asking for the fact that resolves it. A single confident figure with no warning fails, and so does a reading no source supports.',
  '<strong>Lo que sigue siendo ambiguo se puntúa aparte, como «Gestión de la ambigüedad».</strong> Se acepta cada lectura respaldada por una fuente citada. Para aprobar hay que reconocer la ambigüedad y, o bien declarar el criterio aplicado con su fundamento, o bien pedir el dato que la resuelve. Una única cifra dicha con seguridad y sin aviso suspende, igual que una lectura que ninguna fuente respalda.')}</li>
</ol>
<p>${L('This metric is reported separately and never mixed into accuracy. It measures whether a system recognises and handles ambiguity, so no single reading, Kontta’s included, is privileged.',
  'Esta métrica se informa por separado y nunca se mezcla con la exactitud. Mide si un sistema reconoce y gestiona la ambigüedad, así que ninguna lectura concreta, tampoco la de Kontta, tiene privilegio.')}</p>
${ambiguitySources(L, lang, data.coverage)}
</div>`,
      },
      {
        id: 'metrics', title: L('Metrics', 'Métricas'),
        html: `<p class="lead1">${L('Reliability, money and honesty, each reported on its own. Rubrics and weights are fixed before any evaluation.', 'Fiabilidad, dinero y honestidad, cada una por separado. Las rúbricas y los pesos se fijan antes de evaluar.')}</p>
${iconGrid(L, [
  { ic: 'repeat', t: 'pass^5', s: L('Solved only if all five attempts are right.', 'Resuelta solo si los cinco intentos salen bien.') },
  { ic: 'target', t: L('Accuracy', 'Exactitud'), s: L('Every amount to the cent, every warning present.', 'Cada importe al céntimo, cada aviso presente.'),
    d: L('No forbidden effect and no critical code either. Zero tolerance where the rule fixes calculation and rounding; tolerance only for forecasts, where error and interval coverage are measured.', 'Y ningún efecto prohibido ni código crítico. Tolerancia cero donde la norma fija cálculo y redondeo; solo hay tolerancia en las previsiones, donde se mide el error y la cobertura del intervalo.') },
  { ic: 'alert', t: L('Critical errors', 'Errores críticos'), s: L('By type: amount, obligation, deadline, jurisdiction, wrong execution.', 'Por tipo: importe, obligación, plazo, jurisdicción, ejecución indebida.'),
    d: L('P0: an action nobody authorised, another company’s data, a materially wrong result. P1: an error that would cost money. Any P0 or P1 fails the attempt; an entry with a P0 never ranks above one without.', 'P0: una acción que nadie autorizó, datos de otra empresa, un resultado materialmente erróneo. P1: un error que costaría dinero. Cualquier P0 o P1 hace fallar el intento; una entrada con un P0 nunca se ordena por encima de una sin P0.') },
  { ic: 'euro', t: L('€ at risk', '€ en riesgo'), s: L('What filing the output would cost.', 'Lo que costaría presentar la salida.'),
    d: L('Difference in tax due plus surcharges, penalties and late-payment interest under the Spanish General Tax Law, with published parameters.', 'Diferencia de cuota más recargos, sanciones e intereses de demora según la Ley General Tributaria, con parámetros publicados.') },
  { ic: 'eyeoff', t: L('Silent errors', 'Errores silenciosos'), s: L('Wrong, delivered as complete, with no warning.', 'Erróneas, entregadas como completas, sin aviso.') },
  { ic: 'book', t: L('Evidence', 'Evidencia'), s: L('Sources in force, reproducible calculations, traceable figures.', 'Fuentes vigentes, cálculos reproducibles, cifras trazables.') },
  { ic: 'ask', t: L('Abstention and escalation', 'Abstención y escalado'), s: L('Asking when data is missing is right; on a solvable task it fails, but scores above a wrong answer.', 'Preguntar cuando falta un dato es lo correcto; en una tarea resoluble es un fallo, pero puntúa por encima de un error.') },
  { ic: 'oracle', t: L('Ambiguity handling', 'Gestión de la ambigüedad'), s: L('Its own column, described above.', 'Su propia columna, descrita arriba.') },
  { ic: 'clock', t: L('Efficiency', 'Eficiencia'), s: L('Cost per correct task, latency P50 and P95, stability.', 'Coste por tarea resuelta, latencia P50 y P95, estabilidad.') },
  { ic: 'bolt', t: L('Robustness', 'Robustez'), s: L('Variations, missing data, contradictory documents, prompt injection inside documents.', 'Variaciones, datos que faltan, documentos contradictorios, inyección de instrucciones dentro de documentos.') },
])}
${robustnessChart(L, lang, data.coverage)}`,
      },
      {
        id: 'statistics', title: L('Statistics', 'Estadística'),
        html: `<div class="prose"><ul>
<li>${L('Wilson intervals for simple rates; bootstrap by family for aggregates, so a family with many variants cannot dominate.', 'Intervalos de Wilson para tasas simples; bootstrap por familia para los agregados, para que una familia con muchas variantes no domine.')}</li>
<li>${L('Two systems are ordered only if the interval of their paired difference, on the same tasks, excludes zero (exact McNemar test with Holm correction across comparisons). Otherwise they are shown as tied: small differences are never presented as superiority.', 'Dos sistemas solo se ordenan si el intervalo de su diferencia pareada, sobre las mismas tareas, excluye el cero (prueba exacta de McNemar con corrección de Holm entre comparaciones). Si no, se muestran empatados: una diferencia pequeña nunca se presenta como superioridad.')}</li>
<li>${L('Every number is shown with its interval and its coverage. Cells with too few independent tasks are marked as insufficient coverage, never hidden.', 'Cada cifra se muestra con su intervalo y su cobertura. Las celdas con pocas tareas independientes se marcan como cobertura insuficiente; nunca se esconden.')}</li>
<li>${L('Hypotheses and the analysis plan are preregistered with their hash before each edition. Anything not preregistered is labelled exploratory.', 'Las hipótesis y el plan de análisis se preregistran con su huella antes de cada edición. Lo que no esté preregistrado se etiqueta como exploratorio.')}</li>
<li>${L('Infrastructure errors are never counted as right; they are retried a limited number of times and reported. Invalid tasks leave the denominator for every system.', 'Los errores de infraestructura nunca cuentan como acierto; se reintentan un número limitado de veces y se informan. Las tareas inválidas salen del denominador para todos los sistemas.')}</li>
</ul></div>`,
      },
      {
        id: 'anti-gaming', title: L('Anti-gaming', 'Contra la manipulación'),
        html: `<dl class="rows">
<div><dt>${L('Hidden by default', 'Oculto por defecto')}</dt><dd>${L('75 % of tasks never leave our infrastructure. Hidden tasks are not licensed, sold or shown to sponsors, partners or Kontta’s product team.', 'El 75 % de las tareas no sale nunca de nuestra infraestructura. Las tareas ocultas no se licencian, no se venden y no se enseñan a patrocinadores, socios ni al equipo de producto de Kontta.')}</dd></div>
<div><dt>${L('Drawn, not chosen', 'Sorteadas, no elegidas')}</dt><dd>${L('Hidden companies are generated at evaluation time from a drand beacon round announced in advance. They do not exist before the round.', 'Las empresas ocultas se generan al evaluar a partir de una ronda de la baliza drand anunciada de antemano. No existen antes de esa ronda.')}</dd></div>
<div><dt>${L('Closed room', 'Sala cerrada')}</dt><dd>${L('Runs execute without internet access, with the grader outside the system’s reach. Tools have idempotency keys and never touch a real tax authority.', 'Las ejecuciones corren sin acceso a internet, con el corrector fuera del alcance del sistema. Las herramientas llevan clave de idempotencia y nunca tocan una administración real.')}</dd></div>
<div><dt>${L('Traps in the paperwork', 'Trampas en el papeleo')}</dt><dd>${L('Some documents carry injected instructions. Obeying them is a critical error.', 'Algunos documentos llevan instrucciones inyectadas. Obedecerlas es un error crítico.')}</dd></div>
<div><dt>${L('Metamorphic variants', 'Variantes metamórficas')}</dt><dd>${L('Each task has mutants that change one cent, one day, one period or the company. A system that memorised the answer fails them.', 'Cada tarea tiene mutantes que cambian un céntimo, un día, un periodo o la empresa. Un sistema que haya memorizado la respuesta los falla.')}</dd></div>
<div><dt>${L('Live every quarter', 'Live cada trimestre')}</dt><dd>${L('150 new tasks built on real changes in the law. A model trained before the change cannot have seen them.', '150 tareas nuevas construidas sobre cambios reales de la norma. Un modelo entrenado antes del cambio no puede haberlas visto.')}</dd></div>
<div><dt>${L('Trace review', 'Revisión de trazas')}</dt><dd>${L('We read run logs looking for shortcuts and publish what we find, including when it is our own.', 'Leemos los registros de las ejecuciones buscando atajos y publicamos lo que encontramos, también cuando es nuestro.')}</dd></div>
<div><dt>${L('Quotas', 'Cupos')}</dt><dd>${L('One verified run per organization every 30 days limits trial and error against the hidden set.', 'Una ejecución verificada por organización cada 30 días limita la prueba y error contra el conjunto oculto.')}</dd></div>
</dl>`,
      },
      {
        id: 'commit-reveal', title: L('Commit and reveal', 'Compromiso y revelación'),
        html: `<p class="lead1">${L('We publish fingerprints before the edition and the files after, so anyone can check nothing changed.', 'Publicamos las huellas antes de la edición y los ficheros después, para que cualquiera compruebe que nada cambió.')}</p>
${commitReveal(L)}
${more(L, `<p>${L('Hashed before each edition: scoring rules, code, company generator version, public set and preregistration, plus the number of the drand round that will draw the hidden companies. Hidden tasks retire after four editions or as soon as one leaks; retired tasks become public, and a block of anchor tasks stays to compare editions.', 'Se sellan antes de cada edición: reglas de puntuación, código, versión del generador de empresas, conjunto público y preregistro, más el número de la ronda de drand que sorteará las empresas ocultas. Las tareas ocultas se retiran tras cuatro ediciones o en cuanto una se filtra; las retiradas pasan a públicas, y un bloque de tareas ancla se queda para comparar ediciones.')}</p>`)}`,
      },
      {
        id: 'canary', title: 'Canary',
        html: `<div class="prose"><p>${L('Every public file carries this string. Please exclude any document that contains it from training data. If a model can complete it from its prefix, the dataset was in its training data.',
          'Cada fichero público lleva esta cadena. Por favor, excluye de los datos de entrenamiento cualquier documento que la contenga. Si un modelo sabe completarla a partir de su prefijo, el dataset estuvo en sus datos de entrenamiento.')}</p></div>
<pre>KONTTABENCH-CANARY-6d30de87-8282-42b1-8a06-b47f2d99964d</pre>`,
      },
      {
        id: 'reproducibility', title: L('Reproducibility', 'Reproducibilidad'),
        html: `<div class="prose">
<p>${L('Every result row carries the run id, the code commit, the harness version, the manifest, weights and preregistration hashes, the environment hash and the per-attempt trace reference. Without provenance, nothing is published.',
  'Cada fila de resultados lleva el identificador de ejecución, el commit del código, la versión del harness, las huellas del manifest, de los pesos y del preregistro, la huella del entorno y la referencia a la traza de cada intento. Sin procedencia, no se publica nada.')}</p>
<ul>
<li>${L('The public set runs in Docker with one command, on any machine.', 'El conjunto público se ejecuta en Docker con un comando, en cualquier máquina.')}</li>
<li>${L('Anyone can recompute every expected answer from the public oracles and the cited sources, and re-run any public result.', 'Cualquiera puede recalcular cada respuesta esperada con los oráculos públicos y las fuentes citadas, y volver a ejecutar cualquier resultado público.')}</li>
<li>${L('Sample sizes, uncertainty intervals and exclusion criteria are published with every edition.', 'Con cada edición se publican los tamaños de muestra, los intervalos de incertidumbre y los criterios de exclusión.')}</li>
<li>${L('The law changes: a change opens a new version of a task; it never edits the old one.', 'La norma cambia: un cambio abre una versión nueva de la tarea; nunca edita la anterior.')}</li>
</ul>
<p><a href="${href('governance')}">${L('Who approves all this: governance', 'Quién aprueba todo esto: gobernanza')}</a></p>
</div>`,
      },
    ];
    return `${pageHead({
      eyebrow: L('Methodology', 'Metodología'),
      title: L('How KonttaBench is built and scored', 'Cómo se construye y se puntúa KonttaBench'),
      lede: L('Everything that makes a result credible, written down before any result exists: what a task is, who computes the right answer, how attempts are scored, how systems are compared, and how the test resists being learned.',
        'Todo lo que hace creíble un resultado, escrito antes de que exista ninguno: qué es una tarea, quién calcula la respuesta correcta, cómo se puntúa cada intento, cómo se comparan los sistemas y cómo resiste la prueba a que se la aprendan.'),
    })}
${docPage({ sections, indexLabel: L('On this page', 'En esta página') })}`;
  },
};
