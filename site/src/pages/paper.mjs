import { arrow, esc, fmt, pageHead } from '../lib.mjs';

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
    // English: the abstract of main.tex, read from the LaTeX at build time (site/src/build.mjs).
    // Spanish: a faithful translation of that abstract; its counts come from the same bench files.
    const nf = (n) => fmt(n, 'es');
    const hidden = data.commitment.hidden_set.instances;
    const cap = data.pilots[0].output_limit;
    const abstractEs = `El trabajo contable y fiscal es una prueba exigente de la autonomía de la IA: los errores cuestan dinero, muchos son silenciosos porque una cifra fiscal errónea parece correcta, la norma cambia cada año y difiere entre territorios, y los documentos que recibe un sistema pueden estar incompletos, contradecirse o llevar instrucciones plantadas. Presentamos KonttaBench, un benchmark abierto de modelos, agentes y sistemas completos de IA sobre la contabilidad y la fiscalidad de las empresas en los seis territorios fiscales de España: el territorio común, Álava, Bizkaia, Gipuzkoa, Navarra y Canarias. Las tareas salen de un simulador de empresas con semilla que conoce la respuesta correcta al céntimo; el sistema evaluado solo ve documentos imperfectos, servidos como texto, PDF, imágenes u hojas de cálculo con la misma respuesta esperada. Cada regla cita su fuente oficial, y la corrección es determinista, a cargo de oráculos que no comparten código con ningún producto evaluado y que se contrastan con solucionadores de referencia independientes. La edición 1.0 tiene ${cov.families.length} generadores sobre ${cov.cells.built} celdas generador–territorio construidas, ordenadas como una escalera de autonomía que va desde cálculos con documentos cerrados hasta tareas con herramientas que cierran un trimestre de IVA o deciden pagos de impuestos, con ${nf(data.paperDesign.traps.kinds)} tipos de dificultad plantada, ${nf(cov.public_set.total)} instancias públicas y ${nf(hidden)} ocultas sorteadas a partir de una sal comprometida y de una ronda futura de la baliza drand. Las cuestiones jurídicas no resueltas se puntúan aparte, aceptando cada lectura respaldada por una fuente. Informamos de la fiabilidad (pass<sup>5</sup>), el dinero en riesgo, los errores silenciosos, los errores críticos por tipo, la abstención, el coste y la robustez. Ningún caso ha sido revisado todavía por expertos humanos. La edición 1.0 no se ha ejecutado; informamos de su compromiso, de la precisión que permiten sus tamaños y de dos pilotos de coste preregistrados, que mostraron que un límite de salida de ${nf(cap)} tokens truncaba las respuestas y que el coste quedó por debajo de la proyección. KonttaBench lo financia y lo mantiene Sustraiak Ventures, S.L.U., que también desarrolla un sistema que compite en él; describimos las salvaguardas.`;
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
      lede: L('The paper describes the benchmark, the simulator and the scoring, three worked public cases, the commitment of edition 1.0 and two preregistered cost pilots.',
        'El artículo describe el benchmark, el simulador y la puntuación, tres casos públicos resueltos, el compromiso de la edición 1.0 y dos pilotos de coste preregistrados.'),
      actions: `<a class="btn solid" href="/paper/edition"${lang === 'es' ? ' hreflang="en"' : ''}>${L('Read the journal edition', 'Leer la edición de revista (en inglés)')} ${arrow}</a><a class="btn" href="/paper/konttabench-edition.pdf"${lang === 'es' ? ' hreflang="en"' : ''}>${L('Print edition (PDF)', 'Edición impresa (PDF, en inglés)')}</a>`,
    })}
<section class="section"><div class="wrap split">
  <div class="sec-head"><span class="sec-no">01</span><h2 id="abstract">${L('Abstract', 'Resumen')}</h2></div>
  <div class="prose">
    <p>${lang === 'es' ? abstractEs : data.paperAbstract}</p>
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
