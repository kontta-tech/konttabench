import { docPage, pageHead } from '../lib.mjs';
import { ENTITY, legalDoc } from '../legal.mjs';

// Rendered from docs/legal/participation-terms.{en,es}.md with the publisher's data filled in.
export default {
  slug: 'terms',
  title: { en: 'Participation terms', es: 'Condiciones de participación' },
  description: {
    en: 'The terms for submitting a system to KonttaBench: your rights, the licence you give us, fair play, right of reply, embargo, withdrawal, liability, law and courts.',
    es: 'Las condiciones para enviar un sistema a KonttaBench: tus derechos, la licencia que nos das, juego limpio, réplica, embargo, retirada, responsabilidad, ley y tribunales.',
  },
  render({ L, lang }) {
    const doc = legalDoc(`participation-terms.${lang}.md`);
    return `${pageHead({
      eyebrow: L(`Version ${ENTITY.version} · ${ENTITY.date.en}`, `Versión ${ENTITY.version} · ${ENTITY.date.es}`),
      title: L('Participation terms', 'Condiciones de participación'),
      lede: (doc.intro.match(/<p>[\s\S]*?<\/p>/g) || []).filter((x) => !/^<p>Versi/.test(x)).map((x) => x.slice(3, -4)).join(' '),
    })}
${docPage({ sections: doc.sections, indexLabel: L('Sections', 'Apartados'), numbered: false })}`;
  },
};
