// Reads the preregistered cost pilots from runs/<pilot>/RESULTADOS.md (written by the bench) and keeps
// only what may be published: cost, projected cost, real/projected, mean latency and output truncation per level.
// Pass, P0, P1 and format columns are never read: both preregistrations forbid publishing pass rates or comparing models.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const runs = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'runs');
export const PILOTS = ['pilot-1.0-cost', 'pilot-1.0-cost-2'];
const GITHUB = 'https://github.com/kontta-tech/konttabench/tree/main/runs';

const num = (s) => Number(String(s).replace(/[€\s,]/g, ''));

function parse(id) {
  const md = readFileSync(join(runs, id, 'RESULTADOS.md'), 'utf8');
  const sha = readFileSync(join(runs, id, 'PREREGISTRO.sha256'), 'utf8').trim().split(/\s+/)[0];
  const models = [];
  let cur = null;
  let cols = null;
  for (const line of md.split('\n')) {
    const h = /^## (\S+\/\S+)\s*$/.exec(line);
    if (h) { cur = { model: h[1], levels: [] }; models.push(cur); cols = null; continue; }
    if (!cur || !line.startsWith('|')) continue;
    const cells = line.replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
    if (/^-+$/.test(cells[0])) continue;
    if (cells[0] === 'Level') { cols = cells; continue; }
    const at = (name) => cells[cols.findIndex((c) => c.toLowerCase().startsWith(name))];
    const trunc = cols.findIndex((c) => /truncat/i.test(c));
    cur.levels.push({
      level: cells[0], attempts: num(at('attempts')), cost: num(at('cost')), projected: num(at('projected')),
      ratio: num(at('real/projected')), latency_s: num(at('mean latency')), truncated: trunc >= 0 ? num(cells[trunc]) : null,
    });
  }
  const total = num(/\*\*Total spent:\*\*\s*([\d.,]+)\s*€/.exec(md)?.[1]);
  const projected = num(/projected ([\d.,]+) €/.exec(md)?.[1]);
  const outLimit = num(/(?:max_tokens`?|output limit) ([\d,]+)/.exec(md)?.[1]);
  const cases = Math.max(...models.map((m) => m.levels.reduce((a, l) => a + l.attempts, 0)));
  const sum = models.reduce((a, m) => a + m.levels.reduce((b, l) => b + l.cost, 0), 0);
  if (!models.length || !Number.isFinite(total)) throw new Error(`pilots: could not parse ${id}`);
  if (Math.abs(sum - total) > 0.02) throw new Error(`pilots: ${id} level costs ${sum.toFixed(3)} != total ${total}`);
  const truncated = models.reduce((a, m) => a + m.levels.reduce((b, l) => b + (l.truncated ?? 0), 0), 0);
  const attempts = models.reduce((a, m) => a + m.levels.reduce((b, l) => b + l.attempts, 0), 0);
  return { id, preregistration_sha256: sha, total_eur: total, projected_eur: projected, output_limit: outLimit, cases, attempts, truncated, models, url: `${GITHUB}/${id}` };
}

export const loadPilots = () => PILOTS.map(parse);
