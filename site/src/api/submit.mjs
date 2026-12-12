// KonttaBench submission form handler (Vercel serverless function, Node runtime).
// Source: site/src/api/submit.mjs — build.mjs copies it to public/api/submit.mjs.
// Env: RESEND_API_KEY, KB_FORM_FROM, KB_FORM_TO (comma-separated), optional KB_FORM_CC. Never logged.

const MAX_BYTES = 64 * 1024;
const RATE_WINDOW_MS = 10 * 60 * 1000;
const RATE_MAX = 5;
const hits = new Map(); // best effort, per warm instance

const TRACKS = { model: ['Model', 'Modelo'], agent: ['Agent', 'Agente'], system: ['System', 'Sistema'] };
const WEIGHTS = ['', 'Open weights', 'Closed weights', 'Mixed', 'Pesos abiertos', 'Pesos cerrados', 'Mixto'];

// [field, label EN, label ES, max length]
const ORDER = [
  ['org', 'Organization', 'Organización', 200],
  ['name', 'Contact name', 'Persona de contacto', 200],
  ['email', 'Contact email', 'Correo de contacto', 254],
  ['web', 'Website', 'Web', 2000],
  ['track', 'Track', 'Clasificación', 10],
  ['system', 'System name and version', 'Nombre y versión del sistema', 200],
  ['models', 'Models, provider and version', 'Modelos, proveedor y versión', 1000],
  ['harness', 'Harness', 'Harness', 5000],
  ['weights', 'Model weights', 'Pesos del modelo', 40],
  ['runid', 'Run id', 'Identificador de ejecución', 200],
  ['manifest', 'Manifest sha256', 'sha256 del manifest', 64],
  ['file', 'Results file', 'Fichero de resultados', 2000],
  ['notes', 'Notes', 'Notas', 5000],
];
const REQUIRED = ['org', 'name', 'email', 'track', 'system', 'models', 'harness', 'runid', 'manifest', 'file'];

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const str = (v) => (typeof v === 'string' ? v.trim() : Array.isArray(v) ? String(v[0] ?? '').trim() : '');
const isUrl = (v) => { try { const u = new URL(v); return u.protocol === 'https:' || u.protocol === 'http:'; } catch { return false; } };
const isEmail = (v) => /^[^\s@<>()"',;]+@[^\s@<>()"',;]+\.[^\s@<>()"',;]{2,}$/.test(v) && v.length <= 254;

function readBody(req) {
  let body = req.body;
  if (typeof body === 'string') {
    if (Buffer.byteLength(body) > MAX_BYTES) return null;
    body = Object.fromEntries(new URLSearchParams(body));
  } else if (Buffer.isBuffer(body)) {
    if (body.length > MAX_BYTES) return null;
    body = Object.fromEntries(new URLSearchParams(body.toString('utf8')));
  }
  if (!body || typeof body !== 'object') return {};
  if (Buffer.byteLength(JSON.stringify(body)) > MAX_BYTES) return null;
  return body;
}

function validate(b) {
  const v = {};
  const errors = {};
  for (const [k, , , max] of ORDER) {
    v[k] = str(b[k]);
    if (v[k].length > max) errors[k] = 'too_long';
  }
  for (const k of REQUIRED) if (!v[k]) errors[k] = 'required';
  if (v.email && !errors.email && !isEmail(v.email)) errors.email = 'invalid';
  if (v.track && !TRACKS[v.track]) errors.track = 'invalid';
  if (v.manifest && !errors.manifest && !/^[0-9a-fA-F]{64}$/.test(v.manifest)) errors.manifest = 'invalid';
  if (v.file && !errors.file && !isUrl(v.file)) errors.file = 'invalid';
  if (v.web && !errors.web && !isUrl(v.web)) errors.web = 'invalid';
  if (!WEIGHTS.includes(v.weights)) errors.weights = 'invalid';
  if (str(b.terms) !== 'yes') errors.terms = 'required';
  if (str(b.integrity) !== 'yes') errors.integrity = 'required';
  v.commercial = str(b.commercial) === 'yes';
  v.copy = str(b.copy) === 'yes';
  v.lang = str(b.lang) === 'es' ? 'es' : 'en';
  return { v, errors };
}

function render(v, lang, intro) {
  const i = lang === 'es' ? 2 : 1;
  const yes = lang === 'es' ? 'sí' : 'yes';
  const no = 'no';
  const rows = ORDER.map((r) => [r[i], r[0] === 'track' ? TRACKS[v.track][lang === 'es' ? 1 : 0] : v[r[0]] || '—']);
  rows.push([lang === 'es' ? 'Acepta las condiciones de participación' : 'Accepts the participation terms', yes]);
  rows.push([lang === 'es' ? 'Harness publicado, sin cambios en tareas ni puntuación' : 'Published harness, no change to tasks or scoring', yes]);
  rows.push([lang === 'es' ? 'Acepta contacto sobre colaboración comercial' : 'May be contacted about a commercial collaboration', v.commercial ? yes : no]);
  rows.push([lang === 'es' ? 'Pidió una copia' : 'Asked for a copy', v.copy ? yes : no]);
  const html = `<!doctype html><html><body style="font-family:Arial,Helvetica,sans-serif;color:#211F1B">
<p>${esc(intro)}</p>
<table cellpadding="6" cellspacing="0" style="border-collapse:collapse;font-size:14px">
${rows.map(([k, val]) => `<tr><th align="left" valign="top" style="border-bottom:1px solid #E7E2D7;padding-right:16px">${esc(k)}</th><td style="border-bottom:1px solid #E7E2D7;white-space:pre-wrap">${esc(val)}</td></tr>`).join('\n')}
</table>
<p style="color:#6E685E;font-size:12px">KonttaBench · konttabench.org</p>
</body></html>`;
  const text = `${intro}\n\n${rows.map(([k, val]) => `${k}: ${val}`).join('\n')}\n\nKonttaBench · konttabench.org\n`;
  return { html, text };
}

async function sendMail(payload) {
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return r.ok;
}

function respond(res, wantsJson, status, data, lang) {
  if (wantsJson) {
    res.statusCode = status;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    return res.end(JSON.stringify(data));
  }
  if (data.ok) {
    res.statusCode = 303;
    res.setHeader('Location', (lang === 'es' ? '/es/thanks' : '/thanks') + (data.copy ? '?copy=1' : ''));
    return res.end();
  }
  const es = lang === 'es';
  const msg = {
    validation: es ? 'Faltan datos o hay datos no válidos en: ' : 'Some fields are missing or not valid: ',
    rate: es ? 'Demasiados envíos desde tu conexión. Prueba de nuevo en unos minutos.' : 'Too many submissions from your connection. Please try again in a few minutes.',
    too_large: es ? 'El envío es demasiado grande.' : 'The submission is too large.',
    failed: es ? 'No se pudo enviar. Escribe a submissions@konttabench.org.' : 'It could not be sent. Please write to submissions@konttabench.org.',
  }[data.error] || '';
  const fields = data.fields ? Object.keys(data.fields).join(', ') : '';
  res.statusCode = status;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  return res.end(`<!doctype html><html lang="${es ? 'es' : 'en'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>KonttaBench</title><link rel="stylesheet" href="/css/fonts.css"><link rel="stylesheet" href="/css/site.css"></head><body><main class="section"><div class="wrap prose"><h1>${es ? 'No se ha enviado' : 'Not sent'}</h1><p class="lede">${esc(msg + fields)}</p><p><a class="btn" href="${es ? '/es/participate' : '/participate'}#submit">${es ? 'Volver al formulario' : 'Back to the form'}</a></p></div></main></body></html>`);
}

export default async function handler(req, res) {
  const wantsJson = String(req.headers.accept || '').includes('application/json');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return respond(res, true, 405, { ok: false, error: 'method' });
  }
  if (Number(req.headers['content-length'] || 0) > MAX_BYTES) return respond(res, wantsJson, 413, { ok: false, error: 'too_large' }, 'en');

  const body = readBody(req);
  if (body === null) return respond(res, wantsJson, 413, { ok: false, error: 'too_large' }, 'en');
  const lang = str(body.lang) === 'es' ? 'es' : 'en';

  // Honeypot: pretend success, send nothing.
  if (str(body.hp_url)) return respond(res, wantsJson, 200, { ok: true, copy: false }, lang);

  const ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '').split(',')[0].trim();
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((t) => now - t < RATE_WINDOW_MS);
  if (recent.length >= RATE_MAX) return respond(res, wantsJson, 429, { ok: false, error: 'rate' }, lang);
  recent.push(now);
  if (hits.size > 5000) hits.clear();
  hits.set(ip, recent);

  const { v, errors } = validate(body);
  if (Object.keys(errors).length) return respond(res, wantsJson, 400, { ok: false, error: 'validation', fields: errors }, lang);

  const { RESEND_API_KEY, KB_FORM_FROM, KB_FORM_TO, KB_FORM_CC } = process.env;
  if (!RESEND_API_KEY || !KB_FORM_FROM || !KB_FORM_TO) return respond(res, wantsJson, 500, { ok: false, error: 'failed' }, lang);

  const subject = `KonttaBench submission: ${v.system} (${v.track})`.replace(/[\r\n]+/g, ' ').slice(0, 200);
  const internal = render(v, 'en', `New submission from the konttabench.org form (page language: ${lang}).`);
  const to = KB_FORM_TO.split(',').map((x) => x.trim()).filter(Boolean);
  const cc = (KB_FORM_CC || '').split(',').map((x) => x.trim()).filter(Boolean);
  let ok = false;
  try {
    ok = await sendMail({ from: KB_FORM_FROM, to, ...(cc.length ? { cc } : {}), reply_to: v.email, subject, html: internal.html, text: internal.text });
  } catch { ok = false; }
  if (!ok) return respond(res, wantsJson, 502, { ok: false, error: 'failed' }, lang);

  let copySent = false;
  if (v.copy) {
    const intro = lang === 'es'
      ? 'Esta es una copia de tu envío a KonttaBench. Lo hemos recibido; te escribiremos a esta dirección. Dudas: submissions@konttabench.org.'
      : 'This is a copy of your submission to KonttaBench. We have received it and will write to you at this address. Questions: submissions@konttabench.org.';
    const copy = render(v, lang, intro);
    const copySubject = (lang === 'es' ? `Copia de tu envío a KonttaBench: ${v.system}` : `Copy of your KonttaBench submission: ${v.system}`).replace(/[\r\n]+/g, ' ').slice(0, 200);
    try {
      copySent = await sendMail({ from: KB_FORM_FROM, to: [v.email], ...(cc.length ? { reply_to: cc[0] } : {}), subject: copySubject, html: copy.html, text: copy.text });
    } catch { copySent = false; }
  }
  return respond(res, wantsJson, 200, { ok: true, copy: copySent }, lang);
}
