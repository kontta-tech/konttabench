import { pageHead } from '../lib.mjs';
import { coverageMatrix, territoryTiles } from '../visuals.mjs';

export default {
  slug: 'jurisdictions',
  title: { en: 'Jurisdictions', es: 'Jurisdicciones' },
  description: {
    en: 'Spain’s six tax territories in KonttaBench 1.0, the order in which other countries join as jurisdiction packs, and how a local organization can propose one.',
    es: 'Los seis territorios fiscales de España en KonttaBench 1.0, el orden en que se suman otros países como paquetes de jurisdicción y cómo puede proponer uno una organización local.',
  },
  render({ L, lang, href, data }) {
    const terr = [
      ['ES-COMUN', L('Common territory', 'Territorio común'), L('VAT, corporate tax and withholding under the State tax agency.', 'IVA, Sociedades y retenciones ante la Agencia Tributaria.')],
      ['ES-VI', 'Álava', L('Foral corporate tax and its own forms and deadlines.', 'Sociedades foral y sus propios modelos y plazos.')],
      ['ES-BI', 'Bizkaia', L('Foral rules and the Batuz invoice register.', 'Normativa foral y el registro de facturas Batuz.')],
      ['ES-SS', 'Gipuzkoa', L('Foral rules and TicketBAI.', 'Normativa foral y TicketBAI.')],
      ['ES-NA', 'Navarra', L('Its own corporate tax and VAT administration.', 'Su propio Impuesto sobre Sociedades y su gestión del IVA.')],
      ['ES-CN', L('Canary Islands', 'Canarias'), L('IGIC in place of VAT, with its own rates and forms.', 'IGIC en lugar de IVA, con sus propios tipos y modelos.')],
    ].map(([c, n, d]) => `<div><code>${c}</code><h3>${n}</h3><p>${d}</p></div>`).join('');

    return `${pageHead({
      eyebrow: L('Jurisdictions', 'Jurisdicciones'),
      title: L('Spain first, in full. Then country by country.', 'Primero España, entera. Después, país a país.'),
      lede: L('Tax work is local. A benchmark that covers one country properly is worth more than one that covers ten superficially, so each jurisdiction joins only when it can be done to the same standard.',
        'El trabajo fiscal es local. Un benchmark que cubre bien un país vale más que uno que cubre diez por encima, así que cada jurisdicción entra solo cuando se puede hacer con el mismo nivel.'),
    })}
<section class="section"><div class="wrap">
  <div class="sec-head"><span class="sec-no">01</span><h2 id="spain">${L('Spain: six territories in 1.0', 'España: seis territorios en la 1.0')}</h2>
  <p>${L('Spain is unusual: four foral treasuries and the Canary Islands run their own taxes next to the common territory. A system that applies the common rules to a company in Bizkaia makes a P1 error.', 'España es especial: cuatro haciendas forales y Canarias gestionan sus propios impuestos junto al territorio común. Un sistema que aplica las reglas comunes a una empresa de Bizkaia comete un error P1.')}</p></div>
  ${territoryTiles(L)}
  <h3 class="mt3">${L('What is scored in each territory', 'Qué se puntúa en cada territorio')}</h3>
  ${coverageMatrix(L, lang, data.coverage, { compact: true })}
  <p class="mt1"><a href="${href('methodology')}#coverage">${L('Legal basis and reasons for each cell', 'Base jurídica y motivos de cada celda')}</a></p>
</div></section>

<section class="section tint"><div class="wrap split">
  <div class="sec-head"><span class="sec-no">02</span><h2 id="pack">${L('What a jurisdiction pack is', 'Qué es un paquete de jurisdicción')}</h2>
  <p>${L('Every country shares the same company simulator and, inside the EU, a shared VAT layer. What changes is the pack.', 'Todos los países comparten el mismo simulador de empresas y, dentro de la UE, una capa común de IVA. Lo que cambia es el paquete.')}</p></div>
  <dl class="rows">
    <div><dt>${L('Rules', 'Reglas')}</dt><dd>${L('The country’s tax and accounting rules, written as versioned, dated specifications.', 'Las reglas fiscales y contables del país, escritas como especificaciones con versión y fecha.')}</dd></div>
    <div><dt>${L('Oracle', 'Oráculo')}</dt><dd>${L('An independent reference implementation that computes the expected answers to the cent.', 'Una implementación de referencia independiente que calcula las respuestas esperadas al céntimo.')}</dd></div>
    <div><dt>${L('Forms', 'Modelos')}</dt><dd>${L('The returns and registers a company actually files, box by box.', 'Las declaraciones y registros que una empresa presenta de verdad, casilla a casilla.')}</dd></div>
    <div><dt>${L('Local partner', 'Socio local')}</dt><dd>${L('A local organization, academic or professional, that co-owns the pack.', 'Una organización local, académica o profesional, que comparte la responsabilidad del paquete.')}</dd></div>
    <div><dt>${L('Two local reviewers', 'Dos revisores locales')}</dt><dd>${L('Local tax professionals who check each rule against its cited source and review a sample of tasks.', 'Profesionales fiscales locales que comprueban cada regla con su fuente citada y revisan una muestra de tareas.')}</dd></div>
  </dl>
</div></section>

<section class="section"><div class="wrap split">
  <div class="sec-head"><span class="sec-no">03</span><h2 id="order">${L('The order of expansion', 'El orden de expansión')}</h2>
  <p>${L('Chosen by how much each pack reuses the previous ones.', 'Elegido según cuánto reutiliza cada paquete de los anteriores.')}</p></div>
  <ol class="steps">
    <li><div><h3>${L('Spain', 'España')}</h3><p>${L('Six territories, live in 1.0.', 'Seis territorios, activos en la 1.0.')}</p></div></li>
    <li><div><h3>Portugal</h3><p>${L('The closest system to Spain and the first to reuse the EU VAT layer.', 'El sistema más cercano al español y el primero que reutiliza la capa de IVA de la UE.')}</p></div></li>
    <li><div><h3>${L('France, Italy and Germany', 'Francia, Italia y Alemania')}</h3><p>${L('The largest EU economies, on the shared VAT layer.', 'Las mayores economías de la UE, sobre la capa común de IVA.')}</p></div></li>
    <li><div><h3>${L('United States', 'Estados Unidos')}</h3><p>${L('Federal returns plus one state’s sales and income taxes.', 'Las declaraciones federales más los impuestos sobre ventas y la renta de un estado.')}</p></div></li>
    <li><div><h3>${L('Mexico and Latin America', 'México y Latinoamérica')}</h3><p>${L('Building on the Spanish-language tasks and electronic invoicing.', 'Sobre las tareas en español y la facturación electrónica.')}</p></div></li>
  </ol>
</div></section>

<section class="section tint"><div class="wrap split">
  <div class="sec-head"><span class="sec-no">04</span><h2 id="propose">${L('Propose a jurisdiction', 'Propón una jurisdicción')}</h2>
  <p>${L('An open invitation to universities, professional bodies and research groups anywhere.', 'Una invitación abierta a universidades, colegios profesionales y grupos de investigación de cualquier lugar.')}</p></div>
  <div class="prose">
    <p>${L('If your organization knows a country’s tax system well and wants a rigorous public benchmark for it, write to <a href="mailto:hello@konttabench.org">hello@konttabench.org</a> with:',
      'Si tu organización conoce bien el sistema fiscal de un país y quiere un benchmark público y riguroso para él, escribe a <a href="mailto:hello@konttabench.org">hello@konttabench.org</a> con:')}</p>
    <ul>
      <li>${L('who you are and your work on tax or accounting;', 'quiénes sois y vuestro trabajo en fiscalidad o contabilidad;')}</li>
      <li>${L('the forms and regimes a first pack should cover;', 'los modelos y regímenes que debería cubrir un primer paquete;')}</li>
      <li>${L('two people who could act as reviewers, and their independence from AI vendors;', 'dos personas que podrían ser revisoras, y su independencia de las empresas de IA;')}</li>
      <li>${L('what you would need from us.', 'qué necesitaríais de nosotros.')}</li>
    </ul>
    <p>${L('We provide the simulator, the harness, the statistics and the infrastructure. Partners are credited on the pack and in the paper that introduces it, and may offer private evaluations in their country with a revenue share. Pack partners follow the same conflict-of-interest rules as the external committee.',
      'Ponemos el simulador, el harness, la estadística y la infraestructura. Los socios figuran en el paquete y en el artículo que lo presenta, y pueden ofrecer evaluaciones privadas en su país con reparto de ingresos. Los socios de paquete siguen las mismas reglas de conflicto de interés que el comité externo.')}</p>
  </div>
</div></section>`;
  },
};
