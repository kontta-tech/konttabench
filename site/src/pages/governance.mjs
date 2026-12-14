import { docPage, esc, pageHead } from '../lib.mjs';
import { iconGrid, separation } from '../visuals.mjs';

export default {
  slug: 'governance',
  title: { en: 'Governance', es: 'Gobernanza' },
  description: {
    en: 'KonttaBench charter and controls: an acknowledged conflict of interest, team separation, an external committee with an open call, preregistration, equal rules, a publication calendar, appeals without veto, certification rules and a commercial conflict policy.',
    es: 'Estatuto y controles de KonttaBench: un conflicto de interés reconocido, separación de equipos, un comité externo con convocatoria abierta, preregistro, reglas iguales, calendario de publicación, recursos sin veto, reglas de certificación y política de conflictos comerciales.',
  },
  render({ L, lang, href, data }) {
    const c = data.council;
    const seats = c.seats.map((s, i) => `<article class="seat">
  <span class="k">${L('Seat', 'Asiento')} ${i + 1}</span>
  <h3>${esc(s.role[lang])}</h3>
  ${(() => { const m = c.members.find((x) => x.seat === s.id); return m
    ? `<p class="who">${esc(m.name)}${m.affiliation ? `, ${esc(m.affiliation)}` : ''}</p>`
    : `<p class="who open">${L('Open seat. Nominations: <a href="mailto:hello@konttabench.org">hello@konttabench.org</a>', 'Asiento abierto. Candidaturas: <a href="mailto:hello@konttabench.org">hello@konttabench.org</a>')}</p>`; })()}
  <p>${esc(s.profile[lang])}</p>
</article>`).join('');
    const members = c.members.length ? `<h3 class="mt2">${L('Members', 'Miembros')}</h3><ul class="links-list">${c.members.map((m) =>
      `<li><span class="what">${esc(m.name)}</span><span class="st">${esc(m.role[lang])}${m.affiliation ? ` · ${esc(m.affiliation)}` : ''}${m.since ? ` · ${L('since', 'desde')} ${esc(m.since)}` : ''}</span></li>`).join('')}</ul>` : '';

    const controls = [
      { ic: 'eyeoff', t: L('Conflict of interest, acknowledged', 'Conflicto de interés, reconocido'), s: L('Kontta owns and funds it, and competes. Separation is not legal independence.', 'Kontta es propietaria, lo financia y compite. Separación no es independencia jurídica.'), d: L('Kontta funds and owns KonttaBench and also competes in it. We say so on every page. Operational separation is not legal independence, and we do not claim it is.', 'Kontta financia KonttaBench, es su propietaria y también compite en él. Lo decimos en todas las páginas. La separación operativa no es independencia jurídica, y no decimos que lo sea.') },
      { ic: 'wall', t: L('Team separation', 'Separación de equipos'), s: L('Separate repos, infra, budget and owners. No commercial access to the hidden set.', 'Repositorios, infraestructura, presupuesto y responsables separados. Sin acceso comercial al conjunto oculto.'), d: L('Separate repositories, permissions, infrastructure, budget and owners. Nobody with a commercial role has access to the hidden set or the expected answers. People who build Kontta’s products do not write, review or grade benchmark tasks. Access is logged.', 'Repositorios, permisos, infraestructura, presupuesto y responsables separados. Nadie con un papel comercial tiene acceso al conjunto oculto ni a las respuestas esperadas. Quienes construyen los productos de Kontta no escriben, revisan ni corrigen tareas del benchmark. Los accesos se registran.') },
      { ic: 'users', t: L('External committee', 'Comité externo'), s: L('External majority as the goal, recusal, public minutes. Open call.', 'Mayoría externa como objetivo, abstención, actas públicas. Convocatoria abierta.'), d: L('Tax professionals, accountants, academics and evaluation experts, with an external majority as the goal, recusal on conflicts and public minutes. Seats and roles are below, with an open call for nominations.', 'Profesionales fiscales, contables, académicos y expertos en evaluación, con mayoría externa como objetivo, abstención en caso de conflicto y actas públicas. Los asientos y sus funciones están abajo, con una convocatoria abierta.') },
      { ic: 'hash', t: L('Preregistration', 'Preregistro'), s: L('Protocol, metrics and criteria fixed and hashed before results.', 'Protocolo, métricas y criterios fijados y sellados antes de los resultados.'), d: L('Protocol, metrics, weights, cut-off date and acceptance criteria are fixed and hashed before any result is known.', 'Protocolo, métricas, pesos, fecha de corte y criterios de aceptación se fijan y se sellan con su huella antes de conocer ningún resultado.') },
      { ic: 'equal', t: L('Equality', 'Igualdad'), s: L('Same limits for all. The owner gets no advantage.', 'Mismos límites para todos. La propietaria no tiene ventaja.'), d: L('The same limits, quotas and pipeline for every participant. Configurations and affiliations are published. The owner gets no advantage.', 'Los mismos límites, cupos y proceso para todos. Se publican las configuraciones y las afiliaciones. La propietaria no tiene ninguna ventaja.') },
      { ic: 'publish', t: L('Publication', 'Publicación'), s: L('A calendar, favourable and unfavourable results, visible corrections.', 'Un calendario, resultados favorables y desfavorables, correcciones visibles.'), d: L('Results go out on a calendar announced in advance, favourable and unfavourable alike, Kontta’s included. Every page keeps its version history and corrections are visible.', 'Los resultados salen en un calendario anunciado de antemano, favorables y desfavorables, también los de Kontta. Cada página conserva su historial de versiones y las correcciones son visibles.') },
      { ic: 'lock', t: L('Confidentiality', 'Confidencialidad'), s: L('No participant’s private information reaches sales.', 'Ninguna información privada de un participante llega a ventas.'), d: L('No participant’s private information reaches anyone in sales.', 'Ninguna información privada de un participante llega a nadie de ventas.') },
      { ic: 'appeal', t: L('Appeals', 'Recursos'), s: L('Reasoned answers, documented re-evaluation, no Kontta veto.', 'Respuestas motivadas, reevaluación documentada, sin veto de Kontta.'), d: L('Every appeal gets a reasoned written answer and, where warranted, a documented re-evaluation. Kontta has no veto over any result.', 'Cada recurso recibe una respuesta escrita y motivada y, cuando procede, una reevaluación documentada. Kontta no tiene veto sobre ningún resultado.') },
      { ic: 'cert', t: L('Certification', 'Certificación'), s: L('Paid per evaluation, not per approval. Threshold: beat the reference with no critical amount or deadline error, at pass^5.', 'Se paga por evaluación, no por aprobación. Umbral: superar la referencia sin errores críticos de importe ni de plazo, en pass^5.'), d: L('Charged per evaluation, never per approval: the fee is the same whether the system passes or not. The threshold is public: the system beats the reference system of its track and has no critical amount or deadline error, both measured at pass^5. The price is set once the committee exists, published before certification opens, and the same whatever the outcome. A certificate covers one version for a stated period and can be revoked. Certification is granted only once the external committee is seated.', 'Se cobra por evaluación, nunca por aprobación: el importe es el mismo apruebe o no el sistema. El umbral es público: el sistema supera al sistema de referencia de su clasificación y no tiene ningún error crítico de importe ni de plazo, ambos medidos en pass^5. El precio se fija cuando exista el comité, se publica antes de que se abra la certificación y es el mismo sea cual sea el resultado. Un certificado cubre una versión durante un periodo declarado y se puede revocar. La certificación solo se concede con el comité externo constituido.') },
    ];

    const sections = [
      {
        id: 'charter', title: L('Charter', 'Estatuto'),
        html: `<div class="prose">
<p>${L('KonttaBench exists to measure, in public and with known truth, how well AI systems do the accounting and tax work of real companies, and what their mistakes cost. It is a Kontta project governed by this public charter.',
  'KonttaBench existe para medir, en público y con la verdad conocida, lo bien que los sistemas de IA hacen la contabilidad y los impuestos de empresas reales, y lo que cuestan sus errores. Es un proyecto de Kontta gobernado por este estatuto público.')}</p>
<ol>
<li>${L('The method is published, with its hash, before any result.', 'El método se publica, con su huella, antes que cualquier resultado.')}</li>
<li>${L('Every participant, Kontta included, runs through the same pipeline under the same rules.', 'Todos los participantes, Kontta incluida, pasan por el mismo proceso con las mismas reglas.')}</li>
<li>${L('Payment, sponsorship, integration or any commercial relationship never changes a result or a position.', 'Un pago, un patrocinio, una integración o cualquier relación comercial nunca cambia un resultado ni una posición.')}</li>
<li>${L('Results are published whatever they are, including Kontta’s. If a competitor beats Kontta, the answer is to improve, not to change the rules.', 'Los resultados se publican sean cuales sean, también los de Kontta. Si un competidor supera a Kontta, la respuesta es mejorar, no cambiar las reglas.')}</li>
<li>${L('Errors in the benchmark itself are corrected in public, with a version and a note.', 'Los errores del propio benchmark se corrigen en público, con versión y nota.')}</li>
</ol>
</div>`,
      },
      {
        id: 'separation', title: L('Who is separated from whom', 'Quién está separado de quién'),
        html: `<p class="lead1">${L('Four groups, two walls. Only published results cross them.', 'Cuatro grupos, dos muros. Solo los resultados publicados los cruzan.')}</p>${separation(L)}`,
      },
      {
        id: 'controls', title: L('Controls', 'Controles'),
        html: `<p class="lead1">${L('Nine controls keep the conflict of interest in check.', 'Nueve controles mantienen a raya el conflicto de interés.')}</p>${iconGrid(L, controls)}`,
      },
      {
        id: 'kontta', title: L('How Kontta competes', 'Cómo compite Kontta'),
        html: `<div class="prose">
<p>${L('Kontta competes transparently, under equal conditions, and is ranked like everyone else. Its rows carry the label <span class="badge aff">Affiliated · Kontta</span> and its full configuration: versions, model providers and tools. Unfavourable results are published. Winning is not a condition of anything.',
  'Kontta compite de forma transparente, en igualdad de condiciones, y se clasifica como cualquier otro. Sus filas llevan la etiqueta <span class="badge aff">Afiliado · Kontta</span> y su configuración completa: versiones, proveedores de modelos y herramientas. Los resultados desfavorables se publican. Ganar no es condición de nada.')}</p>
<ul>
<li>${L('System track: Kontta Platform.', 'Clasificación Sistema: Kontta Platform.')}</li>
<li>${L('Agent track: Kontta Intelligence.', 'Clasificación Agente: Kontta Intelligence.')}</li>
<li>${L('Model track: only if Kontta has a model of its own to evaluate. Kontta’s systems are built on third-party models and are never presented as a foundation model.', 'Clasificación Modelo: solo si Kontta tiene un modelo propio que evaluar. Los sistemas de Kontta se construyen sobre modelos de terceros y nunca se presentan como un modelo fundacional.')}</li>
</ul>
<p>${L(`Kontta may cite KonttaBench results in its advertising only with its affiliation shown and a link to the <a href="${href('methodology')}">methodology</a>.`,
  `Kontta solo puede citar resultados de KonttaBench en su publicidad mostrando su afiliación y con un enlace a la <a href="${href('methodology')}">metodología</a>.`)}</p>
</div>`,
      },
      {
        id: 'committee', title: L('External committee', 'Comité externo'),
        html: `<div class="prose">
<p>${L('The committee reviews the methodology and each edition, audits a sample of tasks and runs, hears appeals and reviews conflicts of interest. Its minutes are public. Members are listed here once they accept; compensation is agreed with each member and does not depend on any result.',
  'El comité revisa la metodología y cada edición, audita una muestra de tareas y ejecuciones, resuelve recursos y revisa los conflictos de interés. Sus actas son públicas. Los miembros aparecen aquí cuando aceptan; la compensación se acuerda con cada miembro y no depende de ningún resultado.')}</p>
<p>${L('Launch covers the public benchmark and the Open phase, without waiting for the external committee. <strong>Until the external committee exists</strong>, the benchmark team decides under the published rules, and every such decision is logged publicly with the rule, law or argument it rests on. Committee seats stay open and invitations go out; the committee takes over these decisions when it is constituted and can review those already taken.',
  'El lanzamiento incluye el benchmark público y la fase abierta, sin esperar al comité externo. <strong>Mientras no exista el comité externo</strong>, decide el equipo del benchmark con las reglas publicadas, y cada decisión se registra públicamente con la norma, la ley o el argumento en que se basa. Los puestos del comité siguen abiertos y se envían las invitaciones; el comité asume estas decisiones cuando se constituye y puede revisar las ya tomadas.')}</p>
<p>${L('<strong>Open call for nominations.</strong> If you, or someone you know, fits one of these seats, write to <a href="mailto:hello@konttabench.org">hello@konttabench.org</a> with a short profile and any relationship with AI or accounting software companies.',
  '<strong>Convocatoria abierta.</strong> Si tú, o alguien que conoces, encaja en uno de estos asientos, escribe a <a href="mailto:hello@konttabench.org">hello@konttabench.org</a> con un perfil breve y cualquier relación con empresas de IA o de software contable.')}</p>
</div>
<div class="grid g2 mt2">${seats}</div>
${members}`,
      },
      {
        id: 'commercial-conflicts', title: L('Commercial conflict policy', 'Política de conflictos comerciales'),
        html: `<div class="prose"><ul>
<li>${L('Kontta’s sales team, model router and marketplace never decide or influence a score.', 'El equipo de ventas de Kontta, su router de modelos y su marketplace nunca deciden ni influyen en una puntuación.')}</li>
<li>${L('An offer to integrate a model into Kontta’s products never conditions a result, and inclusion in the benchmark is never conditioned on an integration.', 'Una oferta para integrar un modelo en los productos de Kontta nunca condiciona un resultado, y la inclusión en el benchmark nunca se condiciona a una integración.')}</li>
<li>${L('Kontta’s router may use only published metrics or its own separate production tests, never private benchmark data.', 'El router de Kontta solo puede usar métricas publicadas o sus propias pruebas de producción separadas, nunca datos privados del benchmark.')}</li>
<li>${L('A KonttaBench result gives Kontta no rights over the evaluated technology. Using it in a product needs a licence from its owner.', 'Un resultado de KonttaBench no da a Kontta ningún derecho sobre la tecnología evaluada. Usarla en un producto requiere una licencia de su titular.')}</li>
<li>${L('Funding from evaluated parties is disclosed and never changes the rules. No favourable ranking is for sale.', 'La financiación de partes evaluadas se publica y nunca cambia las reglas. Ninguna posición favorable está a la venta.')}</li>
</ul></div>`,
      },
      {
        id: 'funding', title: L('Funding and sponsors', 'Financiación y patrocinadores'),
        html: `<div class="prose">
<p>${L('Kontta is the founding sponsor and pays for the benchmark: runtime and the reference models we choose to measure. Spending on reference runs has a hard cap per edition, written into the runner. A yearly cost report says what was spent, on what, and who paid, including every compute credit received.',
  'Kontta es el patrocinador fundador y paga el benchmark: el entorno de ejecución y los modelos de referencia que decidimos medir. El gasto en ejecuciones de referencia tiene un tope duro por edición, escrito en el código del ejecutor. Un informe anual de costes dice cuánto se gastó, en qué y quién pagó, incluido cada crédito de cómputo recibido.')}</p>
<p>${L('Other sponsors follow one fixed rule: no access to the hidden or Live sets or to expected answers, no say in method, tasks, rankings or publication, and every sponsorship and its amount published. Money never buys position.',
  'Otros patrocinadores siguen una regla fija: sin acceso a los conjuntos oculto o Live ni a las respuestas esperadas, sin voz en el método, las tareas, las clasificaciones o la publicación, y con cada patrocinio y su importe publicados. El dinero nunca compra posiciones.')}</p>
</div>`,
      },
      {
        id: 'correctness', title: L('Correctness and challenges', 'Corrección y reclamaciones'),
        html: `<div class="prose">
<p>${L('Every expected answer is derived from cited law and an independent oracle: each rule names its legal source (law, article, official form instructions) and its reasoning. Anyone can challenge any of it.',
  'Cada respuesta esperada se deriva de la norma citada y de un oráculo independiente: cada regla nombra su fuente jurídica (ley, artículo, instrucciones oficiales del modelo) y su razonamiento. Cualquiera puede impugnarla.')}</p>
<p>${L('If you find a public task whose expected answer is wrong, write to <a href="mailto:hello@konttabench.org">hello@konttabench.org</a> with the task id, what you think is right and the source that says so.',
  'Si encuentras una tarea pública cuya respuesta esperada es errónea, escribe a <a href="mailto:hello@konttabench.org">hello@konttabench.org</a> con el identificador de la tarea, lo que crees que es correcto y la fuente que lo dice.')}</p>
<p>${L('<strong>Corrections programme.</strong> Anyone can challenge an expected answer, a rule or the harness. Each confirmed claim is fixed in a new version of the task, logged publicly with an id and credited by the name the claimant chooses, or anonymously. Edition 1.0 offers no monetary rewards: the edition is still being hardened and may contain errors. If rewards are introduced later, their table will be published before it applies and will not apply to earlier claims.',
  '<strong>Programa de correcciones.</strong> Cualquiera puede impugnar una respuesta esperada, una regla o el harness. Cada reclamación confirmada se corrige en una versión nueva de la tarea, se registra públicamente con un identificador y se reconoce con el nombre que elija quien la presenta, o de forma anónima. La edición 1.0 no ofrece recompensas económicas: la edición se sigue reforzando y puede contener errores. Si más adelante se introducen recompensas, su tabla se publicará antes de aplicarse y no se aplicará a reclamaciones anteriores.')}</p>
</div>`,
      },
      {
        id: 'claims', title: L('Claims log, edition 1.0', 'Registro de reclamaciones, edición 1.0'),
        html: (() => {
          const com = data.commitment;
          const am = (com.amendments ?? [])[0];
          const claims = [
            ['KB-1.0-C001', ['KB-F16-FC-NA-P0001'], L('Wrong expected answer', 'Respuesta esperada errónea')],
            ['KB-1.0-C002', ['KB-F02-RECC-SS-P0001'], L('Wrong expected answer', 'Respuesta esperada errónea')],
            ['KB-1.0-C003', ['KB-F01-VAT-BI-P0001', 'KB-F01-VAT-NA-P0001'], L('Supported reading not accepted', 'Lectura fundada no admitida')],
          ];
          const rows = claims.map(([id, cases, cat]) => `<tr><th scope="row"><code>${id}</code></th><td>${cases.map((x) => `<code>${x}</code>`).join('<br>')}</td><td>${cat}</td><td>${L('Confirmed', 'Confirmada')}</td></tr>`).join('');
          return `<div class="table-wrap" role="region" aria-label="${L('Claims log, edition 1.0', 'Registro de reclamaciones, edición 1.0')}" tabindex="0"><table>
<thead><tr><th scope="col">${L('Claim', 'Reclamación')}</th><th scope="col">${L('Case', 'Caso')}</th><th scope="col">${L('Category', 'Categoría')}</th><th scope="col">${L('Decision', 'Decisión')}</th></tr></thead>
<tbody>${rows}</tbody></table></div>
${am ? `<div class="prose mt1"><p>${L(`The corrections, and those of the audit the claims prompted, moved the generator to <code>${esc(com.generator.id)}@${com.generator.version}</code>; the <a href="${href('methodology')}#commit-cap">commitment</a> was amended on ${esc(am.date_utc)}, before drand round ${com.beacon.round}, with the salt and the beacon rule unchanged and the superseded hashes recorded in <a href="/data/commitment.json">commitment.json</a>.`,
  `Las correcciones, y las de la auditoría que provocaron las reclamaciones, llevaron el generador a <code>${esc(com.generator.id)}@${com.generator.version}</code>; el <a href="${href('methodology')}#commit-cap">compromiso</a> se modificó el ${esc(am.date_utc)}, antes de la ronda ${com.beacon.round} de drand, con la sal y la regla del sorteo sin cambios y los hashes sustituidos registrados en <a href="/data/commitment.json">commitment.json</a>.`)}</p></div>` : ''}`;
        })(),
      },
      {
        id: 'licences', title: L('Licences', 'Licencias'),
        html: `<dl class="rows">
<div><dt>${L('Code', 'Código')}</dt><dd>${L('Harness, oracles and scorers: Apache-2.0.', 'Harness, oráculos y evaluadores: Apache-2.0.')}</dd></div>
<div><dt>${L('Public tasks', 'Tareas públicas')}</dt><dd>${L('CC BY 4.0, with the canary. Commercial use is allowed with attribution.', 'CC BY 4.0, con el canary. Se permite el uso comercial con atribución.')}</dd></div>
<div><dt>${L('Hidden and Live tasks', 'Tareas ocultas y Live')}</dt><dd>${L('Never distributed, licensed or sold. Retired tasks become public.', 'No se distribuyen, licencian ni venden nunca. Las tareas retiradas pasan a ser públicas.')}</dd></div>
</dl>`,
      },
    ];
    return `${pageHead({
      eyebrow: L('Governance', 'Gobernanza'),
      title: L('A conflict of interest, stated plainly, and the controls around it', 'Un conflicto de interés, dicho claramente, y los controles que lo rodean'),
      lede: L('KonttaBench is created, funded and owned by Kontta, which also competes in it. These are the rules that make its results trustworthy anyway, and who enforces them.',
        'KonttaBench lo crea, lo financia y es propiedad de Kontta, que también compite en él. Estas son las reglas que hacen fiables sus resultados de todos modos, y quién las hace cumplir.'),
    })}
${docPage({ sections, indexLabel: L('On this page', 'En esta página') })}`;
  },
};
