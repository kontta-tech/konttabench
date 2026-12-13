import { esc, pageHead } from '../lib.mjs';

export default {
  slug: 'paper',
  title: { en: 'Paper', es: 'Artículo' },
  description: {
    en: 'The KonttaBench paper: abstract, citation in BibTeX, and links to the preprint, code and public tasks.',
    es: 'El artículo de KonttaBench: resumen, cita en BibTeX y enlaces al preprint, al código y a las tareas públicas.',
  },
  render({ L, lang, data, href }) {
    const cov = data.coverage;
    const m = data.modalities.counts;
    const cells = cov.cells.built + cov.cells.na + cov.cells.excluded;
    const p = data.paper;
    const bib = `@misc{${p.bibkey},
  title  = {${p.title}},
  author = {${p.authors_bibtex}},
  year   = {${p.year}},
  note   = {KonttaBench edition 1.0},
  url    = {https://konttabench.org}
}`;
    const links = p.links.map((l) => `<li><span class="what">${l.url ? `<a href="${esc(l.url)}">${esc(l.label[lang])}</a>` : esc(l.label[lang])}</span><span class="st">${l.url ? esc(l.url.replace(/^https?:\/\//, '')) : esc(l.where[lang])}</span></li>`).join('');

    return `${pageHead({
      eyebrow: L('Paper', 'Artículo'),
      title: esc(p.title),
      lede: L('The paper describes the benchmark, the simulator and the scoring, and reports the first edition’s results.',
        'El artículo describe el benchmark, el simulador y la puntuación, e informa de los resultados de la primera edición.'),
    })}
<section class="section"><div class="wrap split">
  <div class="sec-head"><span class="sec-no">01</span><h2 id="abstract">${L('Abstract', 'Resumen')}</h2></div>
  <div class="prose">
    <p>${L('Language-model systems are increasingly asked to keep a company’s books and prepare its tax returns, work in which a confident error has a direct cost in money. Existing benchmarks either test isolated questions of law, rely on model judges, or publish their test sets and are learned. We introduce KonttaBench, a benchmark of accounting and tax work on simulated Spanish companies whose full economic life is generated, so that the correct value of every box of every return is known to the cent. Systems see only what an accountant would see, including missing, duplicated and adversarial documents, across Spain’s six tax territories. Seventy-five percent of tasks are hidden and drawn at evaluation time from a public randomness beacon announced in advance; a new Live set built on real changes in the law is added every quarter. We score reliability with pass^5, the money a filing would cost with euros at risk, and confident wrong answers as silent errors, and we score a correct request for missing data above a wrong answer. Cases the law leaves open, after official rulings and case law are consulted, are scored separately: every reading supported by a cited source is accepted, and what is measured is whether the system recognises the ambiguity. Results are reported in three tracks, models under common rules, agents in a common environment and complete systems, with paired statistics and a preregistered analysis plan. The benchmark is owned and funded by Kontta, which also competes in it; the conflict is disclosed and governed by a public charter, an external committee and preregistration, and Kontta’s entries carry their affiliation and full configuration.',
      'A los sistemas basados en modelos de lenguaje se les pide cada vez más que lleven los libros de una empresa y preparen sus declaraciones, un trabajo en el que un error dicho con seguridad tiene un coste directo en dinero. Los benchmarks existentes prueban preguntas sueltas de norma, dependen de modelos que corrigen a otros modelos, o publican sus conjuntos de prueba y acaban aprendidos. Presentamos KonttaBench, un benchmark de trabajo contable y fiscal sobre empresas españolas simuladas cuya vida económica completa se genera, de modo que el valor correcto de cada casilla de cada declaración se conoce al céntimo. Los sistemas solo ven lo que vería un contable, con documentos que faltan, repetidos o adversariales, en los seis territorios fiscales de España. El setenta y cinco por ciento de las tareas es oculto y se sortea al evaluar con una baliza pública de aleatoriedad anunciada de antemano; cada trimestre se añade un conjunto Live nuevo construido sobre cambios reales de la norma. Puntuamos la fiabilidad con pass^5, el dinero que costaría una presentación con los euros en riesgo y las respuestas erróneas dichas con seguridad como errores silenciosos, y puntuamos una petición correcta de un dato que falta por encima de una respuesta errónea. Los casos que la norma deja abiertos, tras consultar las resoluciones oficiales y la jurisprudencia, se puntúan aparte: se acepta cada lectura respaldada por una fuente citada, y lo que se mide es si el sistema reconoce la ambigüedad. Los resultados se dan en tres clasificaciones, modelos con reglas comunes, agentes en un entorno común y sistemas completos, con estadística pareada y un plan de análisis preregistrado. El benchmark es propiedad de Kontta, que lo financia y también compite en él; el conflicto se declara y se gobierna con un estatuto público, un comité externo y el preregistro, y las entradas de Kontta llevan su afiliación y su configuración completa.')}</p>
    <p class="fine">${L(`Edition 1.0 today, from the bench’s exports: ${cov.public_set.total} public tasks from ${cov.families.length} generators; ${cov.cells.built} of ${cells} cells (case type × territory) built, ${cov.cells.na} not applicable, ${cov.cells.excluded} excluded; generator <code>${cov.generator_version}</code>. Inputs served as text (${m.text}), PDF (${m.pdf}), image (${m.image}) and spreadsheet (${m.xlsx}). <a href="${href('methodology')}#coverage">Coverage</a> · <a href="${href('methodology')}#modalities">Input modalities</a> · <a href="${href('methodology')}#commit-reveal">Commitment</a>.`,
      `La edición 1.0 hoy, de los ficheros del bench: ${cov.public_set.total} tareas públicas de ${cov.families.length} generadores; ${cov.cells.built} de ${cells} celdas (tipo de caso × territorio) construidas, ${cov.cells.na} que no aplican y ${cov.cells.excluded} excluida${cov.cells.excluded === 1 ? '' : 's'}; generador <code>${cov.generator_version}</code>. Entradas servidas como texto (${m.text}), PDF (${m.pdf}), imagen (${m.image}) y hoja de cálculo (${m.xlsx}). <a href="${href('methodology')}#coverage">Cobertura</a> · <a href="${href('methodology')}#modalities">Modalidades de entrada</a> · <a href="${href('methodology')}#commit-reveal">Compromiso</a>.`)}</p>
  </div>
</div></section>

<section class="section tint"><div class="wrap split">
  <div class="sec-head"><span class="sec-no">02</span><h2 id="cite">${L('How to cite', 'Cómo citar')}</h2></div>
  <div class="cite">
<pre id="bibtex">${esc(bib)}</pre>
    <button class="copy" type="button" data-copy="bibtex" hidden>${L('Copy', 'Copiar')}</button>
  </div>
</div></section>

<section class="section"><div class="wrap split">
  <div class="sec-head"><span class="sec-no">03</span><h2 id="links">${L('Links', 'Enlaces')}</h2></div>
  <ul class="links-list">${links}</ul>
</div></section>`;
  },
  scripts({ L }) {
    return `<script>
(function () {
  var b = document.querySelector('[data-copy]');
  if (!b || !navigator.clipboard) return;
  b.hidden = false;
  b.addEventListener('click', function () {
    navigator.clipboard.writeText(document.getElementById(b.getAttribute('data-copy')).textContent).then(function () {
      b.textContent = ${JSON.stringify(L('Copied', 'Copiado'))};
      setTimeout(function () { b.textContent = ${JSON.stringify(L('Copy', 'Copiar'))}; }, 1800);
    });
  });
})();
</script>`;
  },
};
