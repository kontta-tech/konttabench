import { arrow, pageHead } from '../lib.mjs';
import { funnel, icon, more, utcTime } from '../visuals.mjs';

export default {
  slug: 'how-it-works',
  title: { en: 'How it works', es: 'Cómo funciona' },
  description: {
    en: 'Three phases, Open, Verified and Certified; quotas that keep the queue fair; and who pays for what in a KonttaBench evaluation.',
    es: 'Tres fases, Abierta, Verificada y Certificada; cupos que mantienen la cola justa; y quién paga qué en una evaluación de KonttaBench.',
  },
  render({ L, lang, href, data }) {
    const cm = data.commitment;
    const step = (ic, t, s, d) => `<li><span class="tl-dot">${icon(ic)}</span><b>${t}</b><span>${s}</span>${d ? more(L, `<p>${d}</p>`) : ''}</li>`;
    return `${pageHead({
      eyebrow: L('Process', 'Proceso'),
      title: L('From one command to a certified result', 'De un comando a un resultado certificado'),
      lede: L('Anyone can run the public set. Beat the reference and we run the hidden set. The strongest results face the Live set and the committee.',
        'Cualquiera puede ejecutar el conjunto público. Si superas la referencia, ejecutamos el conjunto oculto. Los mejores resultados se enfrentan al conjunto Live y al comité.'),
    })}
<section class="section" aria-labelledby="phases"><div class="wrap">
  <div class="sec-head"><span class="sec-no">01</span><h2 id="phases">${L('Three phases', 'Tres fases')}</h2>
  <p>${L('Open runs from launch. Verified and Certified run only while the external committee is seated.', 'La fase Abierta funciona desde el lanzamiento. Verificada y Certificada solo con el comité externo constituido.')}</p></div>
  ${funnel(L)}
  <div class="mt2" style="max-width:46rem">${more(L, `<p>${L('Without a seated committee no hidden-set result is published and no certificate is granted. Certification is charged per evaluation, never per approval: the fee is the same whether the system passes the public threshold or not.', 'Sin comité constituido no se publica ningún resultado del conjunto oculto ni se concede ningún certificado. La certificación se cobra por evaluación, nunca por aprobación: el importe es el mismo apruebe o no el sistema el umbral público.')}</p>`, L('Why the rule', 'Por qué esta regla'))}</div>
</div></section>

<section class="section tint" aria-labelledby="edition"><div class="wrap">
  <div class="sec-head"><span class="sec-no">02</span><h2 id="edition">${L('The life of an edition', 'La vida de una edición')}</h2>
  <p>${L('Every step leaves a trace anyone can check.', 'Cada paso deja una huella que cualquiera puede comprobar.')}</p></div>
  <ol class="tl tl6">
    ${step('hash', L('Commit', 'Compromiso'), L('Hashes and beacon round published.', 'Huellas y ronda de baliza publicadas.'), L('The sha256 of the rules, the code, the generator version and the public set, the committee’s review of the method, and the drand round that will draw the hidden companies.', 'El sha256 de las reglas, el código, la versión del generador y el conjunto público, la revisión del método por el comité y la ronda de drand que sorteará las empresas ocultas.'))}
    ${step('terminal', L('Open window', 'Ventana abierta'), L('Participants run the public set.', 'Los participantes ejecutan el conjunto público.'))}
    ${step('queue', L('Verified runs', 'Ejecuciones verificadas'), L('Public queue, closed room.', 'Cola pública, sala cerrada.'))}
    ${step('appeal', L('Review and reply', 'Revisión y réplica'), L('7 days to reply, up to 30 days of embargo.', '7 días para replicar, hasta 30 de embargo.'), L('The external committee audits a sample. Each participant sees its own result first.', 'El comité externo audita una muestra. Cada participante ve antes su propio resultado.'))}
    ${step('publish', L('Publish and reveal', 'Publicar y revelar'), L('Results, run ids and files.', 'Resultados, identificadores y ficheros.'))}
    ${step('calendar', L('Live, every quarter', 'Live, cada trimestre'), L('150 new tasks.', '150 tareas nuevas.'))}
  </ol>
  <p class="fine mt1">${L(`Edition 1.0: the commitment is published and drand round ${cm.beacon.round} is expected on ${utcTime(cm.beacon.expected_time_utc, lang)}. <a href="${href('methodology')}#commit-reveal">The hashes and how to verify them</a>.`, `Edición 1.0: el compromiso está publicado y la ronda ${cm.beacon.round} de drand está prevista para el ${utcTime(cm.beacon.expected_time_utc, lang)}. <a href="${href('methodology')}#commit-reveal">Las huellas y cómo verificarlas</a>.`)}</p>
</div></section>

<section class="section" aria-labelledby="quotas"><div class="wrap twocol">
  <div><div class="sec-head"><span class="sec-no">03</span><h2 id="quotas">${L('Quotas', 'Cupos')}</h2>
  <p>${L('Hidden-set runs cost money and reveal information, so they are rationed fairly.', 'Las ejecuciones ocultas cuestan dinero y revelan información, así que se reparten con justicia.')}</p></div>
  <ul class="chips big">
    <li class="chip pay">${L('1 verified run / organization / 30 days', '1 ejecución verificada / organización / 30 días')}</li>
    <li class="chip pay">${L('≤ 20 verified runs / month in total', '≤ 20 ejecuciones verificadas / mes en total')}</li>
    <li class="chip">${L('Public queue, first come first served', 'Cola pública, por orden de llegada')}</li>
    <li class="chip ok">${L('Open phase: no quota', 'Fase abierta: sin cupo')}</li>
  </ul>
  ${more(L, `<p>${L('Linked accounts of the same legal entity share the quota. Queue position never depends on payment or on any relationship with Kontta.', 'Las cuentas vinculadas de una misma entidad jurídica comparten cupo. La posición en la cola nunca depende de un pago ni de ninguna relación con Kontta.')}</p>`)}
  </div>
  <div><div class="sec-head"><span class="sec-no">04</span><h2 id="pays">${L('Who pays for what', 'Quién paga qué')}</h2>
  <p>${L('Whoever hosts a model pays its inference; the benchmark pays for what it chooses to measure.', 'Quien aloja un modelo paga su inferencia; el benchmark paga lo que decide medir.')}</p></div>
  <dl class="rows">
    <div><dt>${L('Participant', 'Participante')}</dt><dd>${L('Its inference, in every phase; a flat fee per certification evaluation.', 'Su inferencia, en todas las fases; un importe fijo por evaluación de certificación.')}</dd></div>
    <div><dt>KonttaBench</dt><dd>${L('Validation, runtime, reference models (hard cap per edition), committee and bounties.', 'Validación, entorno de ejecución, modelos de referencia (tope duro por edición), comité y recompensas.')}</dd></div>
    <div><dt>${L('Credits', 'Créditos')}</dt><dd>${L('Compute credits are disclosed in the yearly cost report and never affect results.', 'Los créditos de cómputo se publican en el informe anual de costes y nunca afectan a los resultados.')}</dd></div>
  </dl></div>
</div></section>

<section class="section tint"><div class="wrap">
  <div class="actions"><a class="btn solid" href="${href('participate')}">${L('Participate', 'Participar')} ${arrow}</a><a class="btn" href="${href('methodology')}">${L('Methodology', 'Metodología')}</a><a class="btn" href="${href('terms')}">${L('Participation terms', 'Condiciones de participación')}</a></div>
</div></section>`;
  },
};
