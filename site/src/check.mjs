#!/usr/bin/env node
// Copy check for the built konttabench.org output. Fails (exit 1) on any banned word or phrase.
// Scans every text file under site/public except /interno/ (internal, noindex, not part of the site),
// /fonts/ and /brand/ (binary or third-party assets). Usage: node site/src/check.mjs
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const pub = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');
const SKIP = new Set(['interno', 'fonts', 'brand']);
const TEXT = /\.(html|json|xml|txt|css|js|mjs|svg)$/;

const BANNED = [
  [/\bpending\b/i, 'pending'],
  [/(?<!\p{L})pendiente/iu, 'pendiente'],
  [/\bin design\b/i, 'in design'],
  [/en diseño/i, 'en diseño'],
  [/\bin process\b/i, 'in process'],
  [/en proceso/i, 'en proceso'],
  [/en preparación/i, 'en preparación'],
  [/en constitución/i, 'en constitución'],
  [/coming soon/i, 'coming soon'],
  [/próximamente/i, 'próximamente'],
  [/\bTBD\b/i, 'TBD'],
  [/gratis/i, 'gratis'],
  [/gratuit/i, 'gratuito/gratuita'],
  [/\bfree/i, 'free'],
  [/(?<!\p{L})asesor/iu, 'asesor/asesoría'],
  [/advis[eo]r/i, 'adviser/advisor'],
  [/Kontta presenta/i, 'Kontta presenta'],
  [/Kontta presents/i, 'Kontta presents'],
  [/\bARC\b/, 'ARC'],
  [/ARC-AGI|ARC Prize/i, 'ARC'],
  [/(?<!\p{L})arn[eé]s(?!\p{L})/iu, 'arnés (use "harness")'],
  // Founder answers 2026-12-12: no published royalty percentage, no foundation commitment, no expert-validation claim.
  [/15\s*(–|-|to|a|y)\s*(el\s*)?25\s*%/i, 'royalty percentage'],
  [/(foundation|fundación) or association|fundación o asociación/i, 'foundation commitment'],
  [/experts? (validate|validated)|expertos? .{0,30}validan/i, 'expert-validation claim'],
];

// Self-test: every rule must catch its bad sample and none may fire on the allowed words.
const MUST_HIT = ['pending', 'Pendiente', 'in design', 'en diseño', 'in process', 'en proceso', 'en preparación',
  'en constitución', 'Coming soon', 'Próximamente', 'TBD', 'gratis', 'gratuito', 'free', 'asesoría', 'advisor',
  'adviser', 'Kontta presenta', 'Kontta presents', 'ARC', 'ARC-AGI', 'arnés', '15–25 %', 'foundation or association', 'tax experts validate'];
const MUST_PASS = ['independiente', 'harness', 'research', 'search', 'processing', 'pendulum'];
for (const s of MUST_HIT) if (!BANNED.some(([re]) => re.test(s))) { console.error(`self-test: no rule catches "${s}"`); process.exit(2); }
for (const s of MUST_PASS) if (BANNED.some(([re]) => re.test(s))) { console.error(`self-test: a rule wrongly catches "${s}"`); process.exit(2); }

function* walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) {
      if (dir === pub && SKIP.has(name)) continue;
      yield* walk(p);
    } else if (TEXT.test(name)) yield p;
  }
}

let files = 0;
const hits = [];
for (const file of walk(pub)) {
  files++;
  const lines = readFileSync(file, 'utf8').split('\n');
  lines.forEach((line, i) => {
    for (const [re, label] of BANNED) {
      const m = line.match(re);
      if (m) {
        const at = m.index ?? 0;
        hits.push(`${relative(pub, file)}:${i + 1}  [${label}]  …${line.slice(Math.max(0, at - 50), at + 50).trim()}…`);
      }
    }
  });
}

// Rendered legal pages must carry no [placeholder].
for (const f of ['terms.html', 'privacy.html', 'es/terms.html', 'es/privacy.html']) {
  const text = readFileSync(join(pub, f), 'utf8').replace(/<script[\s\S]*?<\/script>/g, '').replace(/<[^>]+>/g, ' ');
  const m = text.match(/\[[^\]\n]{2,}\]/g);
  if (m) hits.push(`${f}  [legal placeholder]  ${m.slice(0, 3).join(' ')}`);
  files++;
}

if (hits.length) {
  console.error(`copy check FAILED: ${hits.length} hit(s) in ${files} files`);
  for (const h of hits) console.error('  ' + h);
  process.exit(1);
}
console.log(`copy check passed: ${files} files, ${BANNED.length} rules, 0 hits`);
