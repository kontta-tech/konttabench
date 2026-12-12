import { docPage, pageHead } from '../lib.mjs';
import { ENTITY, legalDoc } from '../legal.mjs';

// Section 0 covers this website; the rest is rendered from docs/legal/privacy-notice-submissions.{en,es}.md.
export default {
  slug: 'privacy',
  title: { en: 'Privacy', es: 'Privacidad' },
  description: {
    en: 'How KonttaBench handles personal data: no cookies or trackers on this site; submissions, retention, processors (Vercel, Resend), transfers and your rights.',
    es: 'Cómo trata KonttaBench los datos personales: sin cookies ni rastreadores en esta web; envíos, conservación, encargados (Vercel, Resend), transferencias y tus derechos.',
  },
  render({ L, lang }) {
    const doc = legalDoc(`privacy-notice-submissions.${lang}.md`);
    const site = {
      id: 'this-website',
      title: L('This website', 'Esta web'),
      html: `<div class="prose"><p>${L('This site sets no cookies, uses no analytics or tracking, and loads no fonts, scripts or images from third parties. Our hosting provider, Vercel, keeps standard server logs (IP address, time, page requested, browser) for security and operations; we use them for nothing else. The submission form sends its content by e-mail through Resend and stores nothing on this site.',
        'Esta web no usa cookies, no tiene analítica ni seguimiento y no carga fuentes, scripts ni imágenes de terceros. Nuestro proveedor de alojamiento, Vercel, guarda los registros normales del servidor (IP, hora, página pedida, navegador) por seguridad y operación; no los usamos para nada más. El formulario de envíos manda su contenido por correo a través de Resend y no guarda nada en esta web.')}</p></div>`,
    };
    return `${pageHead({
      eyebrow: L(`Version ${ENTITY.version} · ${ENTITY.date.en}`, `Versión ${ENTITY.version} · ${ENTITY.date.es}`),
      title: L('Privacy', 'Privacidad'),
      lede: (doc.intro.match(/<p>[\s\S]*?<\/p>/g) || []).filter((x) => !/^<p>Versi/.test(x)).map((x) => x.slice(3, -4)).join(' '),
    })}
${docPage({ sections: [site, ...doc.sections], indexLabel: L('Sections', 'Apartados'), numbered: false })}`;
  },
};
