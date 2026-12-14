import { docPage, esc, fmt, pageHead } from '../lib.mjs';
import { ambiguitySources, commitmentCard, commitReveal, coverageMatrix, modalityMix, levelsLadder, robustnessChart, toolEnv, iconGrid, more, territoryTiles, tracksNested } from '../visuals.mjs';

export default {
  slug: 'methodology',
  title: { en: 'Methodology', es: 'Metodología' },
  description: {
    en: 'How KonttaBench is built and scored: three tracks, task families, six Spanish territories, input modalities (text, PDF, image, spreadsheet), cited law, ambiguous cases, pass^5, euros at risk, silent errors, efficiency, robustness, statistics, anti-gaming, commit-reveal, canary and reproducibility.',
    es: 'Cómo se construye y se puntúa KonttaBench: tres clasificaciones, familias de tareas, seis territorios españoles, modalidades de entrada (texto, PDF, imagen, hoja de cálculo), norma citada, casos ambiguos, pass^5, euros en riesgo, errores silenciosos, eficiencia, robustez, estadística, medidas contra la manipulación, compromiso y revelación, canary y reproducibilidad.',
  },
  render({ L, lang, href, data }) {
    const c = data.commitment;
    const m = data.modalities;
    const w = m.weights;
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
        id: 'modalities', title: L('Input modalities', 'Modalidades de entrada'),
        html: `<p class="lead1">${L('Companies do not hand over clean data: they hand over PDF invoices, photographed receipts and messy spreadsheets. So each task is served in one input modality, rendered from the same data. Only the input changes; the expected answer does not.', 'Las empresas no entregan datos limpios: entregan facturas en PDF, tickets fotografiados y hojas de cálculo desordenadas. Por eso cada tarea se sirve en una modalidad de entrada, generada a partir de los mismos datos. Solo cambia la entrada; la respuesta esperada no.')}</p>
<dl class="rows">
<div><dt>${L('Text', 'Texto')}</dt><dd>${L('The case data as structured text, as before. Every task can be served this way; tool-environment tasks always are, because their documents already sit behind the tools.', 'Los datos del caso como texto estructurado, como hasta ahora. Toda tarea se puede servir así; las tareas del entorno de herramientas siempre se sirven así, porque sus documentos ya están detrás de las herramientas.')}</dd></div>
<div><dt>${L('Native PDF', 'PDF nativo')}</dt><dd>${L('Each document as a PDF in one of three styles, with totals boxes and tables that run over pages; each table as a statement-like listing.', 'Cada documento como PDF en uno de tres estilos, con cuadros de totales y tablas que ocupan varias páginas; cada tabla como un listado tipo extracto.')}</dd></div>
<div><dt>${L('Image', 'Imagen')}</dt><dd>${L('Each document scanned, photographed on a desk or printed as a thermal receipt: slight rotation, blur, specks, shadow, compression loss, fading ink.', 'Cada documento escaneado, fotografiado sobre una mesa o impreso como ticket térmico: leve giro, desenfoque, motas, sombra, pérdida por compresión, tinta que se apaga.')}</dd></div>
<div><dt>XLSX</dt><dd>${L('Each table (bank statement, VAT registers, payroll, loan schedule) as a spreadsheet with merged titles, stray columns, amounts stored as text and mixed date formats, always unambiguous to a careful reader.', 'Cada tabla (extracto bancario, libros de IVA, nóminas, cuadro de préstamo) como hoja de cálculo con títulos combinados, columnas sueltas, importes guardados como texto y fechas en formatos mezclados, siempre inequívoca para quien lea con cuidado.')}</dd></div>
</dl>
${modalityMix(L, lang, m)}
<h3 class="mt2">${L('Deterministic, and faithful to the data', 'Determinista, y fiel a los datos')}</h3>
<div class="prose">
<p>${L(`Rendering is a pure function of the case, its data, the modality and the renderer version: the same bytes on any machine, with no new dependency. Which modality a case gets is drawn from a seed over the modalities it can take, with relative weights text ${w.text} · PDF ${w.pdf} · image ${w.image} · XLSX ${w.xlsx} (XLSX weighs more because few cases have tables). The hidden set uses the same function after the beacon draw, so its modalities are unknown beforehand and reproducible afterwards.`, `El renderizado es una función pura del caso, sus datos, la modalidad y la versión del renderizador: los mismos bytes en cualquier máquina, sin dependencias nuevas. La modalidad de cada caso se sortea con una semilla entre las que puede tomar, con pesos relativos texto ${w.text} · PDF ${w.pdf} · imagen ${w.image} · XLSX ${w.xlsx} (XLSX pesa más porque pocos casos tienen tablas). El conjunto oculto usa la misma función después del sorteo de la baliza, así que sus modalidades no se conocen antes y se reproducen después.`)}</p>
<p>${L('The package tests check that every fact of every public case appears in every rendering and reads back to the same value: in the PDF text layer, in the spreadsheet cells and in the text drawn on the image. Amounts keep Spanish formats with an exact inverse; nothing is recomputed or rounded. A modality manifest records each case’s modality and the sha256 of every served file, and the harness renders each case again when it runs it: any byte of difference makes the case invalid.', 'Los tests del paquete comprueban que cada hecho de cada caso público aparece en cada renderizado y se lee de vuelta con el mismo valor: en la capa de texto del PDF, en las celdas de la hoja y en el texto dibujado en la imagen. Los importes conservan el formato español con inversa exacta; no se recalcula ni se redondea nada. Un manifest de modalidades registra la modalidad de cada caso y el sha256 de cada fichero servido, y el harness vuelve a renderizar cada caso al ejecutarlo: un solo byte de diferencia invalida el caso.')}</p>
</div>
<h3 class="mt2">${L('Modality gap', 'Brecha de modalidad')}</h3>
<p class="muted">${L('A robustness metric: the same candidate runs the same cases twice, once as text and once as rendered. The gap is the difference in success rate on the rendered cases, with the cases right in only one of the two, an exact McNemar test and a paired bootstrap by family, per modality. Ambiguous cases stay out, as in accuracy. It is reported apart and never mixed into accuracy.', 'Una métrica de robustez: el mismo candidato ejecuta los mismos casos dos veces, una como texto y otra renderizados. La brecha es la diferencia de tasa de acierto en los casos renderizados, con los casos que solo salen bien en una de las dos, una prueba exacta de McNemar y un bootstrap pareado por familia, por modalidad. Los casos ambiguos quedan fuera, como en la exactitud. Se informa aparte y nunca se mezcla con la exactitud.')}</p>
${more(L, `<ul>
<li>${L('<b>Model track:</b> images go as image parts and PDFs as file parts; a model without file input can take the PDF’s text layer, extracted from the same bytes. Spreadsheets go as a cell-by-cell text view, because chat interfaces have no spreadsheet part.', '<b>Modelo:</b> las imágenes van como partes de imagen y los PDF como partes de fichero; un modelo sin entrada de ficheros puede recibir la capa de texto del PDF, extraída de los mismos bytes. Las hojas van como una vista de texto celda a celda, porque las interfaces de chat no tienen parte de hoja de cálculo.')}</li>
<li>${L('<b>Agent and System tracks:</b> the export writes, per case, the served data and the real files.', '<b>Agente y Sistema:</b> la exportación escribe, por caso, los datos servidos y los ficheros reales.')}</li>
<li>${L('<b>Kontta’s product adapter</b> is seeded from text, so it runs the text modality only; a rendered case is recorded as not executed for it, never scored.', '<b>El adaptador del producto de Kontta</b> se alimenta de texto, así que solo ejecuta la modalidad de texto; un caso renderizado queda como no ejecutado para él, nunca puntuado.')}</li>
</ul>`, L('How each track receives the files', 'Cómo recibe los ficheros cada clasificación'))}`,
      },
      {
        id: 'truth', title: L('Known truth and cited law', 'Verdad conocida y norma citada'),
        html: `<div class="prose">
<p>${L('The company simulator generates each company’s full economic life, so the correct value of every box in every return is known before any system sees the task. The system only sees what an accountant would see, with the imperfections of real paperwork.',
  'El simulador genera la vida económica completa de cada empresa, así que el valor correcto de cada casilla de cada declaración se conoce antes de que ningún sistema vea la tarea. El sistema solo ve lo que vería un contable, con las imperfecciones del papeleo real.')}</p>
<p>${L('Every expected answer is derived from cited law and an independent oracle. Each rule names its legal source (law, article, official form instructions) and its reasoning; anything that cannot be traced to an official source does not become a rule. Oracles are reference implementations written for the benchmark, with exact arithmetic in integer cents. The benchmark code never imports any product’s code, Kontta’s included, and an automated test enforces it. No language model grades a figure.',
  'Cada respuesta esperada se deriva de la norma citada y de un oráculo independiente. Cada regla nombra su fuente jurídica (ley, artículo, instrucciones oficiales del modelo) y su razonamiento; lo que no se puede remontar a una fuente oficial no se convierte en regla. Los oráculos son implementaciones de referencia escritas para el benchmark, con aritmética exacta en céntimos enteros. El código del benchmark nunca importa el de ningún producto, tampoco el de Kontta, y una prueba automática lo comprueba. Ningún modelo de lenguaje corrige una cifra.')}</p>
<p>${L(`Anyone can challenge an expected answer, a rule or the harness. Each confirmed claim is fixed in a new version of the task, logged publicly and credited; edition 1.0 offers no monetary rewards. <a href="${href('governance')}#correctness">How to challenge</a>.`,
  `Cualquiera puede impugnar una respuesta esperada, una regla o el harness. Cada reclamación confirmada se corrige en una versión nueva de la tarea, se registra públicamente y se reconoce; la edición 1.0 no ofrece recompensas económicas. <a href="${href('governance')}#correctness">Cómo impugnar</a>.`)}</p>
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
  { ic: 'bolt', t: L('Robustness', 'Robustez'), s: L('Variations, missing data, contradictory documents, prompt injection inside documents, and the modality gap.', 'Variaciones, datos que faltan, documentos contradictorios, inyección de instrucciones dentro de documentos y la brecha de modalidad.') },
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
${commitmentCard(L, lang, data.commitment)}
<h3 class="mt2" id="verify">${L('How anyone checks it after the reveal', 'Cómo lo comprueba cualquiera tras la revelación')}</h3>
<p class="muted">${L(`When the results are published, the salt is published with them. Save it as <code>salt.bin</code> and, from the edition 1.0 release of the code, run:`, `Cuando se publiquen los resultados, se publica con ellos la sal. Guárdala como <code>salt.bin</code> y, desde la versión del código de la edición 1.0, ejecuta:`)}</p>
<div class="verify"><pre><span class="c"># ${L('1. The salt is the one committed: the output must be', '1. La sal es la comprometida: la salida debe ser')} ${c.salt_sha256.slice(0, 12)}…</span>
<span class="p">$ </span>shasum -a 256 salt.bin
<span class="c"># ${L('2. Rules, salt and public manifest: compare with commitment.json', '2. Reglas, sal y manifest público: compara con commitment.json')}</span>
<span class="p">$ </span>npx konttabench commit --salt-file salt.bin --beacon-round ${c.beacon.round} --public-manifest manifests/v1.0/public.json
<span class="c"># ${L('3. The modality manifest is sealed and matches the public set', '3. El manifest de modalidades está sellado y casa con el conjunto público')}</span>
<span class="p">$ </span>npx konttabench modalities --check manifests/v1.0/public.modalities.json --manifest manifests/v1.0/public.json
<span class="c"># ${L('4. The beacon round, from drand itself', '4. La ronda de la baliza, del propio drand')}</span>
<span class="p">$ </span>curl -s ${esc(c.beacon.url)}
<span class="c"># ${L(`5. Draw the ${fmt(c.hidden_set.instances, 'en')} hidden instances again`, `5. Vuelve a sortear las ${fmt(c.hidden_set.instances, 'es')} instancias ocultas`)}</span>
<span class="p">$ </span>npx konttabench generate --split hidden --beacon-round ${c.beacon.round} --fetch-beacon --salt-file salt.bin --salt-sha256 ${c.salt_sha256} --out hidden-1.0</pre></div>
<p class="fine mt1">${L('Step 5 refuses a salt that does not match the commitment and prints the manifest_sha256 of the set it draws: it must equal the hidden manifest published with the results. Modalities are assigned after the draw with the same seeded function as the public set.', 'El paso 5 rechaza una sal que no case con el compromiso e imprime el manifest_sha256 del conjunto que sortea: debe ser igual al del manifest oculto publicado con los resultados. Las modalidades se asignan después del sorteo con la misma función con semilla que el conjunto público.')}</p>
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
  scripts({ L }) {
    return `<script>
(function () {
  if (!navigator.clipboard) return;
  document.querySelectorAll('[data-copy]').forEach(function (b) {
    b.hidden = false;
    b.addEventListener('click', function () {
      navigator.clipboard.writeText(document.getElementById(b.getAttribute('data-copy')).textContent.trim()).then(function () {
        b.textContent = ${JSON.stringify(L('Copied', 'Copiado'))};
        setTimeout(function () { b.textContent = ${JSON.stringify(L('Copy', 'Copiar'))}; }, 1800);
      });
    });
  });
})();
</script>`;
  },
};
