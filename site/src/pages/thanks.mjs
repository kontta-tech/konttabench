import { arrow, pageHead } from '../lib.mjs';

// Shown after a submission without JavaScript (303 from /api/submit). Not linked, not in the sitemap.
export default {
  slug: 'thanks',
  noindex: true,
  title: { en: 'Submission received', es: 'Envío recibido' },
  description: { en: 'Your KonttaBench submission was received.', es: 'Hemos recibido tu envío a KonttaBench.' },
  render({ L, href }) {
    return `${pageHead({
      eyebrow: L('Participate', 'Participar'),
      title: L('Submission received', 'Envío recibido'),
      lede: L('Thank you. We check every submission and will write to the e-mail address you gave us. If you asked for a copy, it is on its way.', 'Gracias. Revisamos cada envío y te escribiremos a la dirección de correo que nos diste. Si pediste una copia, ya va de camino.'),
      actions: `<a class="btn solid" href="${href('how-it-works')}">${L('What happens next', 'Qué pasa después')} ${arrow}</a><a class="btn" href="${href('participate')}">${L('Back to Participate', 'Volver a Participar')}</a>`,
    })}
<section class="section"><div class="wrap prose"><p class="muted">${L('Questions: <a href="mailto:submissions@konttabench.org">submissions@konttabench.org</a>.', 'Dudas: <a href="mailto:submissions@konttabench.org">submissions@konttabench.org</a>.')}</p></div></section>`;
  },
};
