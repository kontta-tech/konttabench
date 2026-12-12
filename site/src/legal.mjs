// Legal identity of the publisher and the loader for the legal texts in docs/legal/*.md. The build fails if a placeholder is left in them.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fillPlaceholders, mdToSections } from './md.mjs';

export const ENTITY = {
  name: 'Sustraiak Ventures, S.L.U.',
  brand: { en: 'brand Kontta', es: 'marca Kontta' },
  nif: 'B26605352',
  address: { en: 'Alameda de Mazarredo 25, 1.º, 48009 Bilbao (Bizkaia), Spain', es: 'Alameda de Mazarredo 25, 1.º, 48009 Bilbao (Bizkaia), España' },
  version: '1.0',
  date: { en: '12 December 2026', es: '12 de diciembre de 2026' },
};

const legalDir = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'docs', 'legal');

// Allow-list: only these four legal texts are rendered on the site.
const PUBLIC = new Set([
  'participation-terms.en.md',
  'participation-terms.es.md',
  'privacy-notice-submissions.en.md',
  'privacy-notice-submissions.es.md',
]);

export function legalDoc(file) {
  if (!PUBLIC.has(file)) throw new Error(`legal: ${file} is not on the public allow-list`);
  const md = readFileSync(join(legalDir, file), 'utf8');
  return mdToSections(fillPlaceholders(md, [], file));
}
