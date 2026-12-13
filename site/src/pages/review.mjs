import { arrow, pageHead } from '../lib.mjs';
import { iconGrid } from '../visuals.mjs';

// The expert review programme, from docs/review/protocol.{en,es}.md. No case has been reviewed by a person yet:
// this page invites reviewers and never claims that cases are reviewed. Sample sizes are described by their rule, not by
// counts, because the protocol's counts were drawn on an earlier public set and the sample is redrawn when the set changes.
const MAIL = 'hello@konttabench.org';

export default {
  slug: 'review',
  title: { en: 'Expert review', es: 'Revisión experta' },
  description: {
    en: 'An open programme for tax and accounting professionals to check KonttaBench’s expected answers: batches of 1–2 hours, blind double review on a subset, public credit with consent.',
    es: 'Un programa abierto para que profesionales de la fiscalidad y la contabilidad comprueben las respuestas esperadas de KonttaBench: lotes de 1–2 horas, doble revisión ciega en una parte, reconocimiento público con consentimiento.',
  },
  render({ L, href, data }) {
    const total = data.coverage.public_set.total;
    const subject = encodeURIComponent(L('Expert review', 'Revisión experta'));
    const mail = `mailto:${MAIL}?subject=${subject}`;
    return `${pageHead({
      eyebrow: L('Expert review', 'Revisión experta'),
      title: L('Check our answers, case by case', 'Comprueba nuestras respuestas, caso a caso'),
      lede: L(`Every expected answer in KonttaBench comes from cited law and an independent oracle. No tax or accounting professional has reviewed them yet. We are opening a programme for people who do this work to check a sample of the ${total} public cases.`,
        `Cada respuesta esperada de KonttaBench sale de la norma citada y de un oráculo independiente. Todavía no las ha revisado ningún profesional de la fiscalidad o la contabilidad. Abrimos un programa para que quienes hacen este trabajo comprueben una muestra de los ${total} casos públicos.`),
      actions: `<a class="btn solid" href="${mail}">${L('Offer to review', 'Ofrécete a revisar')} ${arrow}</a>`,
    })}
<section class="section"><div class="wrap split">
  <div class="sec-head"><span class="sec-no">01</span><h2 id="what">${L('What you would do', 'Qué harías')}</h2>
  <p>${L('One batch, sized for one to two hours. You need no AI system and you see no system’s results.', 'Un lote, pensado para una o dos horas. No necesitas ningún sistema de IA y no ves resultados de ningún sistema.')}</p></div>
  <div>
  ${iconGrid(L, [
    { ic: 'docs', t: L('A batch in your field', 'Un lote de tu campo'), s: L('Up to 10 closed-document cases, or up to 4 tool-environment tasks, from the same case type and territory.', 'Hasta 10 casos de documento cerrado, o hasta 4 tareas del entorno de herramientas, del mismo tipo de caso y territorio.') },
    { ic: 'book', t: L('One page per case', 'Una página por caso'), s: L('The statement, the documents, the expected answer and the legal basis it cites.', 'El enunciado, los documentos, la respuesta esperada y la base jurídica que cita.') },
    { ic: 'target', t: L('Five checks', 'Cinco comprobaciones'), s: L('Facts, legal basis and citation, the answer to the cent, other defensible readings, realism.', 'Hechos, base jurídica y cita, la respuesta al céntimo, otras lecturas defendibles, realismo.') },
  ], 3)}
  <div class="prose mt2">
    <p>${L('A disagreement needs a source: law, article, official form instructions, a binding ruling or a foral treasury criterion. An opinion without a source is kept as a comment. If a check cannot be done with what is on the page, you mark it as unsure and say why; nothing is assumed.',
      'Un desacuerdo necesita una fuente: ley, artículo, instrucciones oficiales del modelo, una consulta vinculante o un criterio de la hacienda foral. Una opinión sin fuente se guarda como comentario. Si una comprobación no se puede hacer con lo que hay en la página, la marcas como dudosa y explicas por qué; no se supone nada.')}</p>
    <p>${L('Suggested return time: four weeks from receiving the batch. You can take more than one batch.', 'Plazo de entrega sugerido: cuatro semanas desde que recibes el lote. Puedes coger más de un lote.')}</p>
  </div>
  </div>
</div></section>

<section class="section tint"><div class="wrap split">
  <div class="sec-head"><span class="sec-no">02</span><h2 id="sample">${L('The sample and the double review', 'La muestra y la doble revisión')}</h2></div>
  <dl class="rows">
    <div><dt>${L('Stratified sample', 'Muestra estratificada')}</dt><dd>${L('Up to two cases from every built cell (case type × territory), chosen by a published seed, plus every tool-environment task. Anyone can draw the same sample again.', 'Hasta dos casos de cada celda construida (tipo de caso × territorio), elegidos con una semilla publicada, más todas las tareas del entorno de herramientas. Cualquiera puede volver a sacar la misma muestra.')}</dd></div>
    <div><dt>${L('Order', 'Orden')}</dt><dd>${L('Tool-environment tasks first, then the foral and Canary cells (Álava, Bizkaia, Gipuzkoa, Navarra, Canarias), then the rest.', 'Primero las tareas del entorno de herramientas, después las celdas forales y canarias (Álava, Bizkaia, Gipuzkoa, Navarra, Canarias) y luego el resto.')}</dd></div>
    <div><dt>${L('Blind double review', 'Doble revisión ciega')}</dt><dd>${L('About one case in ten of each case type goes to two people in different batches, who do not know each other’s identity or answers. Their agreement (Cohen’s kappa, raw agreement and the 2×2 counts) is published with its interval.', 'Alrededor de uno de cada diez casos de cada tipo va a dos personas en lotes distintos, que no conocen la identidad ni las respuestas de la otra. Su acuerdo (kappa de Cohen, acuerdo bruto y la tabla 2×2) se publica con su intervalo.')}</dd></div>
    <div><dt>${L('Corrections', 'Correcciones')}</dt><dd>${L('A confirmed error is fixed in the rule and every case that depends on it; the oracle recomputes the answer, the case gets a new version and the change is listed in a public errata with its source. Nothing is corrected silently.', 'Un error confirmado se corrige en la regla y en todos los casos que dependen de ella; el oráculo recalcula la respuesta, el caso sube de versión y el cambio figura en una fe de erratas pública con su fuente. Nada se corrige en silencio.')}</dd></div>
    <div><dt>${L('Who decides', 'Quién decide')}</dt><dd>${L('Disagreements between reviewers go to a third reviewer. People who build Kontta’s entries never review, grade or adjudicate.', 'Los desacuerdos entre revisores van a una tercera persona. Quienes construyen las entradas de Kontta nunca revisan, puntúan ni deciden.')}</dd></div>
  </dl>
</div></section>

<section class="section"><div class="wrap split">
  <div class="sec-head"><span class="sec-no">03</span><h2 id="credit">${L('Credit, not payment', 'Reconocimiento, no pago')}</h2></div>
  <div class="prose">
    <p>${L('Review is voluntary and carries no payment. With your consent, you are credited by name and organisation in the edition’s paper and on this site (batches reviewed, never individual verdicts), and each correction you raise is credited in the changelog. You can choose to be credited by name only, or to stay anonymous, and withdraw consent at any time. A signed thank-you letter is available on request.',
      'La revisión es voluntaria y no se paga. Con tu consentimiento, apareces con nombre y organización en el artículo de la edición y en esta web (lotes revisados, nunca veredictos individuales), y cada corrección que plantees se reconoce en el registro de cambios. Puedes elegir aparecer solo con tu nombre o de forma anónima, y retirar el consentimiento cuando quieras. Si la pides, recibes una carta de agradecimiento firmada.')}</p>
    <p>${L(`Corrections raised inside the programme are credited but do not earn the <a href="${href('governance')}#correctness">bounty</a>, so that nobody is paid, or tempted, by the number of findings.`,
      `Las correcciones planteadas dentro del programa se reconocen, pero no cobran la <a href="${href('governance')}#correctness">recompensa</a>, para que a nadie se le pague, ni se le tiente, por el número de hallazgos.`)}</p>
  </div>
</div></section>

<section class="section tint"><div class="wrap split">
  <div class="sec-head"><span class="sec-no">04</span><h2 id="who">${L('Who can review', 'Quién puede revisar')}</h2></div>
  <div class="prose">
    <p>${L('Tax and accounting professionals in practice, academics and members of professional associations, in any of the six territories. Before receiving a batch you sign a short conflict-of-interest declaration: employment, contracts or equity with Kontta or with an organisation whose system is evaluated rule you out; lighter ties mean your batch also goes to a second reviewer.',
      'Profesionales de la fiscalidad y la contabilidad en ejercicio, docentes e investigadores y miembros de colegios y asociaciones profesionales, de cualquiera de los seis territorios. Antes de recibir un lote firmas una breve declaración de conflicto de intereses: un empleo, un contrato o una participación en Kontta o en una organización cuyo sistema se evalúa te excluyen; los vínculos más leves hacen que tu lote vaya también a una segunda persona.')}</p>
    <p>${L('KonttaBench is created and funded by Kontta, which builds accounting and tax software and competes in the benchmark. We say so in every letter and on every review page.',
      'KonttaBench lo crea y lo financia Kontta, que desarrolla software de contabilidad e impuestos y compite en el benchmark. Lo decimos en cada carta y en cada página de revisión.')}</p>
    <p>${L(`Every case uses synthetic companies; no real data is sent to you or asked of you. Your own data (name, e-mail, organisation, declaration, workbook and credit choice) is handled as the <a href="${href('privacy')}">privacy notice</a> describes.`,
      `Todos los casos usan empresas sintéticas; no se te envía ni se te pide ningún dato real. Tus propios datos (nombre, correo, organización, declaración, hoja de trabajo y elección de reconocimiento) se tratan como describe el <a href="${href('privacy')}">aviso de privacidad</a>.`)}</p>
  </div>
</div></section>

<section class="section"><div class="wrap split">
  <div class="sec-head"><span class="sec-no">05</span><h2 id="contact">${L('Offer to review', 'Ofrécete a revisar')}</h2></div>
  <div class="prose">
    <p>${L(`Write to <a href="${mail}">${MAIL}</a> with your name, organisation and role, the territories and taxes you work with, and whether you would take a tool-environment batch. We reply with the protocol, the declaration and a batch.`,
      `Escribe a <a href="${mail}">${MAIL}</a> con tu nombre, organización y cargo, los territorios e impuestos con los que trabajas y si cogerías un lote del entorno de herramientas. Te respondemos con el protocolo, la declaración y un lote.`)}</p>
    <div class="actions"><a class="btn solid" href="${mail}">${L('Write to us', 'Escríbenos')} ${arrow}</a><a class="btn" href="${href('methodology')}#truth">${L('How expected answers are built', 'Cómo se construyen las respuestas esperadas')}</a></div>
  </div>
</div></section>`;
  },
};
