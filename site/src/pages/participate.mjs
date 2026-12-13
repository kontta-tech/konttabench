import { arrow, pageHead } from '../lib.mjs';
import { funnel, more } from '../visuals.mjs';

export default {
  slug: 'participate',
  title: { en: 'Participate', es: 'Participar' },
  description: {
    en: 'One way to take part: run the public set with npx konttabench run or pip install konttabench, then submit your results for verification on the hidden set.',
    es: 'Una sola forma de participar: ejecuta el conjunto público con npx konttabench run o pip install konttabench y envía tus resultados para la verificación sobre el conjunto oculto.',
  },
  render({ L, lang, href }) {
    const f = (id, label, opts = {}) => `<div class="field">
  <label for="${id}">${label}${opts.req ? ' <span class="req" aria-hidden="true">*</span>' : ''}</label>
  ${opts.hint ? `<p class="hint" id="${id}-h">${opts.hint}</p>` : ''}
  ${opts.area
    ? `<textarea id="${id}" name="${id}"${opts.req ? ' required' : ''}${opts.hint ? ` aria-describedby="${id}-h"` : ''}></textarea>`
    : `<input id="${id}" name="${id}" type="${opts.type || 'text'}"${opts.req ? ' required' : ''}${opts.ac ? ` autocomplete="${opts.ac}"` : ''}${opts.hint ? ` aria-describedby="${id}-h"` : ''}${opts.pattern ? ` pattern="${opts.pattern}"` : ''}${opts.spell === false ? ' spellcheck="false"' : ''}>`}
</div>`;

    return `${pageHead({
      eyebrow: L('Take part', 'Participar'),
      title: L('One way in, the same for everyone', 'Una sola entrada, igual para todos'),
      lede: L('Labs, software companies, universities and independent developers all follow the same path: run the public set yourself, send us the results, and if they beat the reference system we run the hidden set against your endpoint.',
        'Laboratorios, empresas de software, universidades y desarrolladores independientes siguen el mismo camino: ejecutas tú el conjunto público, nos envías los resultados y, si superan al sistema de referencia, ejecutamos el conjunto oculto contra tu endpoint.'),
    })}
<section class="section" aria-labelledby="steps"><div class="wrap">
  <div class="sec-head"><span class="sec-no">01</span><h2 id="steps">${L('Four steps', 'Cuatro pasos')}</h2>
  <p>${L('You need Docker, an endpoint and its key. You pay your own inference.', 'Necesitas Docker, un endpoint y su clave. La inferencia la pagas tú.')}</p></div>
  <ol class="bigsteps">
    <li><span class="bs-n" aria-hidden="true">1</span><h3>${L('Run the public set', 'Ejecuta el conjunto público')}</h3>
      <p>${L('Point the runner at your endpoint and key file; <code>--help</code> lists the options.', 'Apunta el ejecutor a tu endpoint y a tu fichero de clave; <code>--help</code> enumera las opciones.')}</p>
<pre><span class="p">$ </span>npx konttabench run
<span class="c"># Python</span>
<span class="p">$ </span>pip install konttabench && konttabench run</pre>
      ${more(L, `<ul><li>${L('<b>Model track:</b> a bare model endpoint; the runner wraps it in the open reference harness.', '<b>Modelo:</b> un endpoint de modelo sin más; el ejecutor lo envuelve en el harness de referencia abierto.')}</li><li>${L('<b>Agent track:</b> your agent, in the common environment with the standard tools and call budget.', '<b>Agente:</b> tu agente, en el entorno común con las herramientas y el presupuesto de llamadas estándar.')}</li><li>${L('<b>System track:</b> your complete system with its own harness, tools and checks.', '<b>Sistema:</b> tu sistema completo con su propio harness, herramientas y comprobaciones.')}</li></ul>`, L('Which endpoint for which track', 'Qué endpoint para cada clasificación'))}
    </li>
    <li><span class="bs-n" aria-hidden="true">2</span><h3>${L('Keep the results file', 'Guarda el fichero de resultados')}</h3>
      <p>${L('One row per attempt, with the harness version and the manifest hash. Nothing is sent anywhere.', 'Una fila por intento, con la versión del harness y la huella del manifest. No se envía nada a ningún sitio.')}</p>
<pre>{"run_id": "run_…", "case_id": "KB-…", "attempt": 1,
 "status": "pass", "harness_version": "0.1.2",
 "manifest_sha256": "3d0bdca6…"}</pre>
    </li>
    <li><span class="bs-n" aria-hidden="true">3</span><h3>${L('Submit it', 'Envíalo')}</h3>
      <p>${L('Fill in the form below. A machine checks hashes, harness version, canary and completeness; you are listed as self-reported.', 'Rellena el formulario de abajo. Una máquina comprueba huellas, versión del harness, canary y que esté completo; apareces como autodeclarado.')}</p>
      <div class="actions"><a class="btn" href="#submit">${L('Go to the form', 'Ir al formulario')} ${arrow}</a></div>
    </li>
    <li><span class="bs-n" aria-hidden="true">4</span><h3>${L('Get verified', 'Consigue la verificación')}</h3>
      <p>${L('Beat the reference system and you join the public queue for a hidden-set run, while the external committee is seated.', 'Supera al sistema de referencia y entras en la cola pública para una ejecución sobre el conjunto oculto, con el comité externo constituido.')}</p>
      ${more(L, `<p>${L('You see your result first, can reply within 7 days and can ask for an embargo of up to 30 days. Then it is published, whatever it is.', 'Ves tu resultado antes que nadie, puedes replicar en 7 días y pedir un embargo de hasta 30. Después se publica, sea cual sea.')}</p>`)}
    </li>
  </ol>
</div></section>

<section class="section tint" aria-labelledby="phases"><div class="wrap">
  <div class="sec-head"><span class="sec-no">02</span><h2 id="phases">${L('Phases, payment and quotas', 'Fases, pagos y cupos')}</h2></div>
  ${funnel(L, { compact: true })}
</div></section>

<section class="section" aria-labelledby="submit"><div class="wrap split">
  <div class="sec-head"><span class="sec-no">03</span><h2 id="submit">${L('Submit your results', 'Envía tus resultados')}</h2>
  <p>${L('The form sends your submission to the KonttaBench team by e-mail; nothing is stored on this site. You can ask for a copy. Questions: <a href="mailto:submissions@konttabench.org">submissions@konttabench.org</a>.', 'El formulario envía tu envío al equipo de KonttaBench por correo; esta web no guarda nada. Puedes pedir una copia. Dudas: <a href="mailto:submissions@konttabench.org">submissions@konttabench.org</a>.')}</p>
  <p class="fine">${L('Fields marked * are required.', 'Los campos con * son obligatorios.')}</p></div>
  <div id="sub-done" class="notice sub-done" role="status" tabindex="-1" hidden><p><strong>${L('Submission received.', 'Envío recibido.')}</strong> ${L('We check every submission and will write to the e-mail address you gave us.', 'Revisamos cada envío y te escribiremos a la dirección de correo que nos diste.')} <span id="sub-done-copy" hidden>${L('A copy is on its way to your inbox.', 'Te hemos enviado una copia.')}</span></p></div>
  <form class="sub" id="sub-form" action="/api/submit" method="post">
    <input type="hidden" name="lang" value="${lang}">
    <div class="hp" aria-hidden="true"><label>${L('Leave this field empty', 'Deja este campo vacío')}<input type="text" name="hp_url" tabindex="-1" autocomplete="off"></label></div>
    <div id="sub-errors" class="notice pilot" role="alert" hidden></div>
    <fieldset><legend>${L('Who you are', 'Quién eres')}</legend>
      ${f('org', L('Organization (legal name)', 'Organización (razón social)'), { req: true, ac: 'organization' })}
      ${f('name', L('Contact name', 'Persona de contacto'), { req: true, ac: 'name' })}
      ${f('email', L('Contact email', 'Correo de contacto'), { req: true, type: 'email', ac: 'email' })}
      ${f('web', L('Website', 'Web'), { type: 'url', ac: 'url' })}
    </fieldset>
    <fieldset><legend>${L('Your system', 'Tu sistema')}</legend>
      <div class="field" role="radiogroup" aria-labelledby="track-l">
        <span class="label" id="track-l">${L('Track', 'Clasificación')} <span class="req" aria-hidden="true">*</span></span>
        <div class="radios">
          <label class="check"><input type="radio" name="track" value="model" required> <span>${L('Model: the model alone, through the reference harness', 'Modelo: el modelo solo, con el harness de referencia')}</span></label>
          <label class="check"><input type="radio" name="track" value="agent"> <span>${L('Agent: our agent in the common environment', 'Agente: nuestro agente en el entorno común')}</span></label>
          <label class="check"><input type="radio" name="track" value="system"> <span>${L('System: our complete system, end to end', 'Sistema: nuestro sistema completo, de principio a fin')}</span></label>
        </div>
      </div>
      ${f('system', L('System name and version', 'Nombre y versión del sistema'), { req: true })}
      ${f('models', L('Model or models, with provider and version', 'Modelo o modelos, con proveedor y versión'), { req: true })}
      ${f('harness', L('Harness: what surrounds the model', 'Harness: qué rodea al modelo'), { req: true, area: true, hint: L('Instructions, tools, memory, retrieval, checks, how several models combine. Write “reference” for the Model track.', 'Instrucciones, herramientas, memoria, búsqueda, comprobaciones, cómo se combinan varios modelos. Escribe «referencia» para la clasificación Modelo.') })}
      <div class="field">
        <label for="weights">${L('Model weights', 'Pesos del modelo')}</label>
        <select id="weights" name="weights"><option value="">${L('Choose one', 'Elige una opción')}</option><option>${L('Open weights', 'Pesos abiertos')}</option><option>${L('Closed weights', 'Pesos cerrados')}</option><option>${L('Mixed', 'Mixto')}</option></select>
      </div>
    </fieldset>
    <fieldset><legend>${L('Open-phase results', 'Resultados de la fase abierta')}</legend>
      ${f('runid', L('Run id', 'Identificador de ejecución'), { req: true, spell: false })}
      ${f('manifest', L('Manifest sha256', 'sha256 del manifest'), { req: true, spell: false, pattern: '[0-9a-fA-F]{64}', hint: L('64 hexadecimal characters, printed at the end of the run.', '64 caracteres hexadecimales; se imprime al final de la ejecución.') })}
      ${f('file', L('Link to the results file', 'Enlace al fichero de resultados'), { req: true, type: 'url', hint: L('Any link we can download from. You can also attach the file to the email.', 'Cualquier enlace del que podamos descargarlo. También puedes adjuntar el fichero al correo.') })}
      ${f('notes', L('Notes', 'Notas'), { area: true })}
    </fieldset>
    <fieldset><legend>${L('Consent', 'Consentimiento')}</legend>
      <label class="check"><input type="checkbox" name="terms" value="yes" required> <span>${L(`I have read and accept the <a href="${href('terms')}">participation terms</a>.`, `He leído y acepto las <a href="${href('terms')}">condiciones de participación</a>.`)} <span class="req" aria-hidden="true">*</span></span></label>
      <label class="check"><input type="checkbox" name="integrity" value="yes" required> <span>${L('The results were produced with the published harness, with no change to tasks or scoring.', 'Los resultados se produjeron con el harness publicado, sin cambiar tareas ni puntuación.')} <span class="req" aria-hidden="true">*</span></span></label>
      <label class="check"><input type="checkbox" name="commercial" value="yes" aria-describedby="commercial-h"> <span>${L('I agree that KonttaBench or Kontta may contact me about a possible commercial collaboration.', 'Acepto que KonttaBench o Kontta me contacten sobre una posible colaboración comercial.')}</span></label>
      <label class="check"><input type="checkbox" name="copy" value="yes"> <span>${L('Send me a copy', 'Enviarme una copia')}</span></label>
      <p class="hint fine" id="commercial-h">${L('The commercial-contact box is optional. It is not part of the terms and has no effect on validation, the queue or any result.', 'La casilla de contacto comercial es opcional. No forma parte de las condiciones y no afecta a la validación, a la cola ni a ningún resultado.')}</p>
      <p class="fine">${L(`We use these data to process your submission. <a href="${href('privacy')}">Privacy</a>.`, `Usamos estos datos para tramitar tu envío. <a href="${href('privacy')}">Privacidad</a>.`)}</p>
    </fieldset>
    <div class="actions"><button class="btn solid" type="submit" id="sub-btn">${L('Send submission', 'Enviar')}</button><span class="form-out" id="sub-out" role="status" aria-live="polite"></span></div>
  </form>
</div></section>

<section class="section tint" aria-labelledby="review"><div class="wrap split">
  <div class="sec-head"><span class="sec-no">04</span><h2 id="review">${L('Not submitting a system?', '¿No envías un sistema?')}</h2></div>
  <div class="prose"><p>${L(`If you work in tax or accounting, you can check our expected answers instead: batches of one to two hours, credited with your consent. <a href="${href('review')}">Expert review</a>.`, `Si trabajas en fiscalidad o contabilidad, puedes comprobar nuestras respuestas esperadas: lotes de una a dos horas, con reconocimiento si das tu consentimiento. <a href="${href('review')}">Revisión experta</a>.`)}</p></div>
</div></section>`;
  },
  scripts({ L }) {
    const labels = {
      org: L('Organization', 'Organización'), name: L('Contact name', 'Persona de contacto'), email: L('Contact email', 'Correo de contacto'), web: L('Website', 'Web'),
      track: L('Track', 'Clasificación'), system: L('System name and version', 'Nombre y versión del sistema'), models: L('Models', 'Modelos'), harness: 'Harness',
      weights: L('Model weights', 'Pesos del modelo'), runid: L('Run id', 'Identificador de ejecución'), manifest: L('Manifest sha256', 'sha256 del manifest'),
      file: L('Results file', 'Fichero de resultados'), notes: L('Notes', 'Notas'), terms: L('Participation terms', 'Condiciones de participación'), integrity: L('Published harness', 'Harness publicado'),
    };
    const msgs = {
      validation: L('Please check these fields:', 'Revisa estos campos:'),
      rate: L('Too many submissions from your connection. Please try again in a few minutes.', 'Demasiados envíos desde tu conexión. Prueba de nuevo en unos minutos.'),
      too_large: L('The submission is too large.', 'El envío es demasiado grande.'),
      failed: L('It could not be sent. Please try again, or write to submissions@konttabench.org.', 'No se pudo enviar. Prueba de nuevo o escribe a submissions@konttabench.org.'),
      sending: L('Sending…', 'Enviando…'),
    };
    return `<script>
(function () {
  var form = document.getElementById('sub-form');
  if (!form || !window.fetch) return;
  var LABELS = ${JSON.stringify(labels)}, MSG = ${JSON.stringify(msgs)};
  var box = document.getElementById('sub-errors'), btn = document.getElementById('sub-btn'), out = document.getElementById('sub-out');
  function clear() { box.hidden = true; box.innerHTML = ''; form.querySelectorAll('[aria-invalid]').forEach(function (el) { el.removeAttribute('aria-invalid'); }); }
  function show(html) { box.innerHTML = html; box.hidden = false; box.focus && box.setAttribute('tabindex', '-1'); box.focus(); }
  form.addEventListener('submit', function (ev) {
    ev.preventDefault();
    clear();
    if (!form.reportValidity()) return;
    btn.disabled = true; form.setAttribute('aria-busy', 'true'); out.textContent = MSG.sending;
    fetch(form.action, { method: 'POST', headers: { 'Accept': 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(new FormData(form)).toString() })
      .then(function (r) { return r.json().catch(function () { return { ok: false, error: 'failed' }; }); })
      .then(function (d) {
        btn.disabled = false; form.removeAttribute('aria-busy'); out.textContent = '';
        if (d.ok) {
          form.hidden = true;
          var done = document.getElementById('sub-done'); done.hidden = false;
          document.getElementById('sub-done-copy').hidden = !d.copy;
          done.focus({ preventScroll: true });
          return;
        }
        if (d.error === 'validation' && d.fields) {
          var items = Object.keys(d.fields).map(function (k) {
            var el = form.querySelector('[name="' + k + '"]'); if (el) el.setAttribute('aria-invalid', 'true');
            return '<li>' + (LABELS[k] || k) + '</li>';
          });
          show('<p><strong>' + MSG.validation + '</strong></p><ul>' + items.join('') + '</ul>');
        } else {
          show('<p>' + (MSG[d.error] || MSG.failed) + '</p>');
        }
      })
      .catch(function () { btn.disabled = false; form.removeAttribute('aria-busy'); out.textContent = ''; show('<p>' + MSG.failed + '</p>'); });
  });
})();
</script>`;
  },
};
