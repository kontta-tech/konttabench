import { esc, eur, docPage, pageHead } from '../lib.mjs';

export default {
  slug: 'services',
  title: { en: 'Services', es: 'Servicios' },
  description: {
    en: 'KonttaBench services for AI labs, banks, insurers, audit firms and platforms: private evaluations, certification, continuous testing, custom-model audits, a metrics API and evaluation-tool licences. Basic public results stay open to everyone.',
    es: 'Servicios de KonttaBench para laboratorios de IA, bancos, aseguradoras, firmas de auditoría y plataformas: evaluaciones privadas, certificación, pruebas continuas, auditorías de modelos propios, API de métricas y licencias de herramientas de evaluación. Los resultados públicos básicos siguen abiertos a todos.',
  },
  render({ L, lang, href, data }) {
    const pr = data.pricing;
    const priceRows = pr.items.map((i) => `<tr><th scope="row">${esc(i.name[lang])}</th><td>${esc(i.what[lang])}</td><td class="n">${i.price_eur == null ? L('Quoted in writing', 'Presupuesto por escrito') : eur(i.price_eur, lang, 0)}</td></tr>`).join('');

    const sections = [
      {
        id: 'open', title: L('Open to everyone', 'Abierto a todos'),
        html: `<div class="prose"><p>${L('The public benchmark, the public tasks, the harness and the basic public results are open to everyone, without charge, and always will be. Services are paid; publication and ranking are not, and paying never changes either.',
          'El benchmark público, las tareas públicas, el harness y los resultados públicos básicos están abiertos a todos, sin coste, y lo seguirán estando. Los servicios se pagan; la publicación y la clasificación, no, y pagar nunca cambia ninguna de las dos.')}</p>
<p>${L(`The rules that keep the two apart are in the <a href="${href('governance')}#commercial-conflicts">commercial conflict policy</a>.`, `Las reglas que separan una cosa de la otra están en la <a href="${href('governance')}#commercial-conflicts">política de conflictos comerciales</a>.`)}</p></div>`,
      },
      {
        id: 'services', title: L('Services and prices', 'Servicios y precios'),
        html: `<div class="prose"><p>${L('For AI labs, banks, insurers, audit firms and software platforms that need to know, with method, how often a system gets accounting and tax wrong before trusting it with real money. Their income funds the benchmark.',
          'Para laboratorios de IA, bancos, aseguradoras, firmas de auditoría y plataformas de software que necesitan saber, con método, cuánto se equivoca un sistema con la contabilidad y los impuestos antes de confiarle dinero real. Sus ingresos financian el benchmark.')}</p></div>
<div class="table-wrap mt1" role="region" aria-label="${L('Price list', 'Lista de precios')}" tabindex="0"><table>
  <caption>${L('Price list', 'Lista de precios')}<span>${esc(pr.vat_note[lang])} ${L('The same price and formula for every customer.', 'El mismo precio y la misma fórmula para todos los clientes.')}</span></caption>
  <thead><tr><th scope="col">${L('Service', 'Servicio')}</th><th scope="col">${L('What you get', 'Qué recibes')}</th><th scope="col" class="n">${L('Price', 'Precio')}</th></tr></thead>
  <tbody>${priceRows}</tbody>
</table></div>
<p class="mt1">${L('To commission a service: <a href="mailto:hello@konttabench.org">hello@konttabench.org</a>.', 'Para encargar un servicio: <a href="mailto:hello@konttabench.org">hello@konttabench.org</a>.')}</p>`,
      },
      {
        id: 'certification', title: L('Certification and the “KonttaBench Verified” mark', 'Certificación y el sello «KonttaBench Verified»'),
        html: `<div class="prose">
<p><span class="badge ver">KonttaBench Verified</span></p>
<ul>
<li>${L('Charged per evaluation, never per approval: the fee is the same whether the system passes or not.', 'Se cobra por evaluación, nunca por aprobación: el importe es el mismo apruebe o no el sistema.')}</li>
<li>${L('The threshold is public: the system beats the reference system of its track and has no critical amount or deadline error, both measured at pass^5. The price is set once the committee exists, published before certification opens, and the same whatever the outcome.', 'El umbral es público: el sistema supera al sistema de referencia de su clasificación y no tiene ningún error crítico de importe ni de plazo, ambos medidos en pass^5. El precio se fija cuando exista el comité, se publica antes de que se abra la certificación y es el mismo sea cual sea el resultado.')}</li>
<li>${L('A certificate names the system, its version, the edition, the track and its period of validity, and links to the result.', 'Un certificado nombra el sistema, su versión, la edición, la clasificación y su periodo de validez, y enlaza con el resultado.')}</li>
<li>${L('It can be revoked, for example if the certified version changes or a rule was broken. Revocations are published.', 'Se puede revocar, por ejemplo si cambia la versión certificada o se incumplió una regla. Las revocaciones se publican.')}</li>
<li>${L('Self-reported results never carry the mark. Certification is granted only once the external committee is seated.', 'Los resultados autodeclarados nunca llevan el sello. La certificación solo se concede con el comité externo constituido.')}</li>
<li>${L('Kontta uses the mark only with its affiliation shown.', 'Kontta solo usa el sello mostrando su afiliación.')}</li>
</ul></div>`,
      },
      {
        id: 'private', title: L('Rules for private evaluations', 'Reglas de las evaluaciones privadas'),
        html: `<dl class="rows">
<div><dt>${L('What the report leaves out', 'Lo que el informe no incluye')}</dt><dd>${L('Tasks, task ids, expected answers, per-task traces and which task caused a P0. A private evaluation cannot be used to train against the test.', 'Tareas, identificadores de tarea, respuestas esperadas, trazas por tarea y qué tarea provocó un P0. Una evaluación privada no sirve para entrenar contra el examen.')}</dd></div>
<div><dt>${L('Limits', 'Límites')}</dt><dd>${L('A limited number of runs per organization and edition; metrics by family in bands; delayed delivery; a different subsample each run with an undisclosed seed.', 'Un número limitado de ejecuciones por organización y edición; métricas por familia en bandas; entrega con retardo; una submuestra distinta en cada ejecución, con una semilla que no se comunica.')}</dd></div>
<div><dt>${L('Confidentiality', 'Confidencialidad')}</dt><dd>${L('A mutual non-disclosure agreement from a published template, the same for everyone. Nothing reaches Kontta’s sales team. We never keep model weights and never train on what you send.', 'Un acuerdo de confidencialidad mutuo con una plantilla publicada, igual para todos. Nada llega al equipo de ventas de Kontta. Nunca conservamos los pesos del modelo y nunca entrenamos con lo que envías.')}</dd></div>
<div><dt>${L('Publishing', 'Publicación')}</dt><dd>${L('A private result cannot be published as a score. To appear on the leaderboard, follow the public path.', 'Un resultado privado no se puede publicar como puntuación. Para aparecer en el leaderboard, sigue el camino público.')}</dd></div>
</dl>`,
      },
      {
        id: 'royalty', title: L('Royalty program', 'Programa de regalías'),
        html: `<div class="prose">
<p>${L('A model with a strong public result can be offered to serve inside Kontta’s products. If it is used, its provider receives a share of the revenue from that use, on terms negotiated with each provider in a separate contract and licence.',
  'Un modelo con un buen resultado público puede ofrecerse para servir dentro de los productos de Kontta. Si se usa, su proveedor recibe una parte de los ingresos de ese uso, en condiciones negociadas con cada proveedor en un contrato y una licencia aparte.')}</p>
<ul>
<li>${L('Voluntary, and separate from participation: the participation terms never mention it.', 'Es voluntario y está separado de la participación: las condiciones de participación no lo mencionan.')}</li>
<li>${L('It never affects ranking, queue position or any result, and the leaderboard does not record it.', 'Nunca afecta a la clasificación, a la posición en la cola ni a ningún resultado, y el leaderboard no lo registra.')}</li>
<li>${L('Every agreement is disclosed in the register on this page.', 'Cada acuerdo se publica en el registro de esta página.')}</li>
</ul></div>`,
      },
      {
        id: 'corrections', title: L('Corrections programme and other ways to earn', 'Programa de correcciones y otras formas de ganar'),
        html: `<dl class="rows">
<div><dt>${L('Corrections', 'Correcciones')}</dt><dd>${L(`Anyone can challenge an expected answer, a rule or the harness. Each confirmed claim is fixed in a new version of the task, logged publicly with an id and credited by the name the claimant chooses, or anonymously. Edition 1.0 offers no monetary rewards: the edition is still being hardened and may contain errors. If rewards are introduced later, their table will be published before it applies and will not apply to earlier claims. <a href="${href('governance')}#correctness">How to challenge</a>.`, `Cualquiera puede impugnar una respuesta esperada, una regla o el harness. Cada reclamación confirmada se corrige en una versión nueva de la tarea, se registra públicamente con un identificador y se reconoce con el nombre que elija quien la presenta, o de forma anónima. La edición 1.0 no ofrece recompensas económicas: la edición se sigue reforzando y puede contener errores. Si más adelante se introducen recompensas, su tabla se publicará antes de aplicarse y no se aplicará a reclamaciones anteriores. <a href="${href('governance')}#correctness">Cómo impugnar</a>.`)}</dd></div>
<div><dt>${L('Accepted tasks and bug reports', 'Tareas aceptadas e informes de errores')}</dt><dd>${L('Tasks accepted after review, and confirmed bugs in the harness, the oracles or the grader, are credited in the same way.', 'Las tareas aceptadas tras revisión y los errores confirmados en el harness, los oráculos o el corrector se reconocen de la misma forma.')}</dd></div>
<div><dt>${L('Jurisdiction partners', 'Socios de jurisdicción')}</dt><dd>${L('May offer private evaluations in their country, with a revenue share.', 'Pueden ofrecer evaluaciones privadas en su país, con reparto de ingresos.')}</dd></div>
<div><dt>${L('Public set', 'Conjunto público')}</dt><dd>${L('CC BY 4.0: anyone may use it commercially, with attribution.', 'CC BY 4.0: cualquiera puede usarlo comercialmente, con atribución.')}</dd></div>
</dl>`,
      },
      {
        id: 'register', title: L('Register of commercial relationships', 'Registro de relaciones comerciales'),
        html: `<div class="table-wrap" role="region" aria-label="${L('Register', 'Registro')}" tabindex="0"><table>
<thead><tr><th scope="col">${L('Organization', 'Organización')}</th><th scope="col">${L('Relationship with Kontta', 'Relación con Kontta')}</th><th scope="col">${L('Since', 'Desde')}</th></tr></thead>
<tbody>
<tr><th scope="row">Kontta (Sustraiak Ventures, S.L.U.)</th><td>${L('Owner and funder of KonttaBench, and a competitor in it: its entries are ranked like everyone else’s and carry the label Affiliated.', 'Propietaria y financiadora de KonttaBench, y competidora en él: sus entradas se clasifican como las de los demás y llevan la etiqueta Afiliado.')}</td><td class="n">2026</td></tr>
</tbody></table></div>
<p class="fine mt1">${L('Today the register lists none beyond Kontta itself: no royalty agreements, sponsorships or paid services exist.', 'Hoy el registro no incluye a nadie más que a la propia Kontta: no existe ningún acuerdo de regalías, patrocinio ni servicio de pago.')}</p>`,
      },
    ];
    return `${pageHead({
      eyebrow: L('Services', 'Servicios'),
      title: L('Services around the benchmark, never inside it', 'Servicios alrededor del benchmark, nunca dentro'),
      lede: L('Paid services fund the work, royalties reward models that earn a place in a product, and the corrections programme credits the people who make the benchmark better. One rule holds for all of it: paying never changes a result.',
        'Los servicios de pago financian el trabajo, las regalías premian a los modelos que se ganan un sitio en un producto y el programa de correcciones reconoce a quien mejora el benchmark. Una regla vale para todo: pagar nunca cambia un resultado.'),
    })}
${docPage({ sections, indexLabel: L('On this page', 'En esta página') })}`;
  },
};
