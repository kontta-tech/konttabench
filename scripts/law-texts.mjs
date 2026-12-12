#!/usr/bin/env node
// Builds src/env/lawTexts.json: the full text of every article the frozen law corpus cites, extracted from the BOE
// consolidated PDFs. Usage: node packages/bench/scripts/law-texts.mjs <dir with LAW.txt files from `pdftotext -layout`>
// Expected files: LIVA.txt LIS.txt LIRPF.txt RIRPF.txt RIVA.txt RGAT.txt PGC.txt LSC.txt LGT.txt (missing ones are skipped).
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

registerHooks({
  resolve(specifier, context, nextResolve) {
    if ((specifier.startsWith('./') || specifier.startsWith('../')) && !/\.[cm]?[jt]s$|\.json$/.test(specifier) && context.parentURL) {
      const candidate = new URL(`${specifier}.ts`, context.parentURL);
      if (existsSync(fileURLToPath(candidate))) return { url: candidate.href, shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url.startsWith('file:') && url.endsWith('.json')) {
      return { format: 'module', source: `export default ${readFileSync(fileURLToPath(url), 'utf8')};`, shortCircuit: true };
    }
    return nextLoad(url, context);
  },
});

const dir = process.argv[2];
if (dir === undefined) throw new Error('usage: law-texts.mjs <dir>');
const src = (p) => pathToFileURL(fileURLToPath(new URL(p, import.meta.url))).href;
const { RULE_PACKS } = await import(src('../src/sim/rules/territories.ts'));
const { buildLawCorpus } = await import(src('../src/env/law.ts'));
const { extractArticle } = await import(src('../src/env/lawTexts.ts'));
const BOE = { LIVA: 'BOE-A-1992-28740', LIS: 'BOE-A-2014-12328', LIRPF: 'BOE-A-2006-20764', RIRPF: 'BOE-A-2007-6820', RIVA: 'BOE-A-1992-28925', RGAT: 'BOE-A-2007-15984', PGC: 'BOE-A-2007-19884', LSC: 'BOE-A-2010-10544', LGT: 'BOE-A-2003-23186' };
const keys = new Set();
for (const p of Object.values(RULE_PACKS)) for (const e of buildLawCorpus(p)) for (const a of e.articles) keys.add(`${e.law}|${a}`);
keys.add('LGT|65');
const sources = [];
const articles = {};
for (const [law, boe] of Object.entries(BOE)) {
  const file = `${dir}/${law}.txt`;
  if (!existsSync(file)) continue;
  const text = readFileSync(file, 'utf8');
  if (!text.includes(`Referencia: ${boe}`)) throw new Error(`${file} is not ${boe}`);
  const last = /Última modificación: ([^\n]+)/.exec(text)?.[1]?.trim() ?? 'unknown';
  sources.push({ law, boe, last_modified: last, url: `https://www.boe.es/buscar/pdf/${boe.slice(6, 10)}/${boe}-consolidado.pdf` });
  for (const k of [...keys].filter((x) => x.startsWith(`${law}|`)).sort()) {
    const t = extractArticle(text, k.split('|')[1]);
    if (t !== undefined) articles[k] = t;
    else console.warn(`not found: ${k}`);
  }
}
writeFileSync(fileURLToPath(new URL('../src/env/lawTexts.json', import.meta.url)), `${JSON.stringify({ sources, articles }, null, 1)}\n`);
console.log(`${Object.keys(articles).length} articles from ${sources.length} laws`);
