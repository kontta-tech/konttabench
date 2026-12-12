import { ENTITY } from '../legal.mjs';
import { arrow, pageHead } from '../lib.mjs';

export default {
  slug: 'about',
  title: { en: 'About', es: 'Quiénes somos' },
  description: {
    en: 'Why KonttaBench exists, who created and funds it, and how to reach us.',
    es: 'Por qué existe KonttaBench, quién lo creó y lo financia, y cómo contactarnos.',
  },
  render({ L, href }) {
    return `${pageHead({
      eyebrow: L('About', 'Quiénes somos'),
      title: L('A public measure for work where mistakes cost money', 'Una medida pública para un trabajo en el que los errores cuestan dinero'),
    })}
<section class="section"><div class="wrap split">
  <div class="sec-head"><span class="sec-no">01</span><h2 id="why">${L('Why it exists', 'Por qué existe')}</h2></div>
  <div class="prose">
    <p>${L('AI systems are being asked to keep books, prepare tax returns and tell companies what they can afford to spend. A wrong VAT return or an overstated cash position is not an imperfect answer: it is a surcharge, a penalty or a payment the company cannot make.',
      'A los sistemas de IA se les pide ya que lleven libros, preparen declaraciones y digan a las empresas cuánto pueden gastar. Un 303 erróneo o una caja sobrestimada no son una respuesta imperfecta: son un recargo, una sanción o un pago que la empresa no puede hacer.')}</p>
    <p>${L('When we started, we found no public benchmark for accounting or tax work in Spain, nor for European VAT. Companies, tax professionals, software makers and AI labs had no shared, rigorous way to know which systems get this work wrong, and how often. KonttaBench is our attempt to build one, in the open.',
      'Cuando empezamos, no encontramos ningún benchmark público de trabajo contable o fiscal en España, ni de IVA europeo. Empresas, profesionales fiscales, empresas de software y laboratorios de IA no tenían una forma compartida y rigurosa de saber qué sistemas se equivocan en este trabajo, y cuánto. KonttaBench es nuestro intento de construirla, en abierto.')}</p>
  </div>
</div></section>

<section class="section tint"><div class="wrap split">
  <div class="sec-head"><span class="sec-no">02</span><h2 id="who">${L('Who is behind it', 'Quién hay detrás')}</h2></div>
  <div class="prose">
    <p>${L('KonttaBench is created, funded and owned by <a href="https://kontta.tech" rel="noopener">Kontta</a>, a company that builds AI for company accounting and tax. Kontta competes in the benchmark too, under the same rules as everyone else, with its affiliation and full configuration shown and its unfavourable results published. That is a conflict of interest, and we state it rather than hide it. Operational separation is not legal independence.',
      'KonttaBench lo crea, lo financia y es propiedad de <a href="https://kontta.tech" rel="noopener">Kontta</a>, una empresa que desarrolla IA de contabilidad e impuestos para empresas. Kontta también compite en el benchmark, con las mismas reglas que los demás, mostrando su afiliación y su configuración completa y publicando sus resultados desfavorables. Es un conflicto de interés, y lo decimos en lugar de esconderlo. La separación operativa no es independencia jurídica.')}</p>
    <p>${L('KonttaBench is a Kontta project under a public charter. An external committee of tax professionals, accountants, academics and evaluation experts reviews the method and hears appeals; its seats are open for nominations.',
      'KonttaBench es un proyecto de Kontta con un estatuto público. Un comité externo de profesionales fiscales, contables, académicos y expertos en evaluación revisa el método y resuelve recursos; sus asientos están abiertos a candidaturas.')}</p>
    <p class="fine">${L(`Legal entity: ${ENTITY.name} (${ENTITY.brand.en}), NIF ${ENTITY.nif}, ${ENTITY.address.en}, which owns and funds KonttaBench.`, `Entidad jurídica: ${ENTITY.name} (${ENTITY.brand.es}), NIF ${ENTITY.nif}, ${ENTITY.address.es}, titular y financiadora de KonttaBench.`)}</p>
    <div class="actions"><a class="btn" href="${href('governance')}">${L('Governance', 'Gobernanza')} ${arrow}</a></div>
  </div>
</div></section>

<section class="section"><div class="wrap split">
  <div class="sec-head"><span class="sec-no">03</span><h2 id="contact">${L('Contact', 'Contacto')}</h2></div>
  <dl class="rows">
    <div><dt>${L('General, press, partnerships', 'General, prensa, colaboraciones')}</dt><dd><a href="mailto:hello@konttabench.org">hello@konttabench.org</a></dd></div>
    <div><dt>${L('Submissions', 'Envíos')}</dt><dd><a href="mailto:submissions@konttabench.org">submissions@konttabench.org</a></dd></div>
    <div><dt>${L('Errors in a task', 'Errores en una tarea')}</dt><dd>${L('hello@konttabench.org, with the task id. Confirmed errors are paid.', 'hello@konttabench.org, con el identificador de la tarea. Los errores confirmados se pagan.')}</dd></div>
  </dl>
</div></section>`;
  },
};
