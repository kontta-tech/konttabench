#!/usr/bin/env node
// Renders docs/paper/pilots.tex and pilots.md from the run files of the preregistered 1.0 cost pilots
// (runs/<pilot>/): the JSONL rows (cost, latency, tokens per attempt), the projection JSON and
// RESULTADOS.md (total spent and, for pilot-1.0-cost, replies truncated at the output limit).
//
// Rule: both preregistrations forbid publishing pass rates or comparing models. This script never reads the
// status, scores or critical-failure fields of a row; it reports only cost, projected cost, latency and tokens.
// It stops if the per-level costs it sums from the JSONL rows disagree with RESULTADOS.md.
//
// Usage (from the repository root):
//   node docs/paper/scripts/paper-pilots.mjs [--runs runs] \
//     [--out docs/paper/pilots.tex] [--md docs/paper/pilots.md]
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const PILOTS = [
  { id: 'pilot-1.0-cost', macro: 'One' },
  { id: 'pilot-1.0-cost-2', macro: 'Two' },
];
const LEVELS = ['L2', 'L3', 'L4', 'L5', 'L6', 'L7'];

function arg(name, def) {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : def;
}

const runsDir = arg('--runs', 'runs');
const outTex = arg('--out', 'docs/paper/pilots.tex');
const outMd = arg('--md', 'docs/paper/pilots.md');

const fail = (msg) => {
  throw new Error(`paper-pilots: ${msg}`);
};
const num = (s) => Number(String(s).replace(/[€\s,]/g, ''));
const thousands = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '{,}');
const thousandsMd = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

/** Per model and level cost columns of RESULTADOS.md, plus total spent and truncated replies. */
function parseResults(md) {
  const models = {};
  let cur = null;
  let cols = null;
  for (const line of md.split('\n')) {
    const h = /^## (\S+\/\S+)\s*$/.exec(line);
    if (h) { cur = models[h[1]] = {}; cols = null; continue; }
    if (!cur || !line.startsWith('|')) continue;
    const cells = line.replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
    if (/^-+$/.test(cells[0])) continue;
    if (cells[0] === 'Level') { cols = cells.map((c) => c.toLowerCase()); continue; }
    const at = (p) => cols.findIndex((c) => c.startsWith(p));
    const tr = cols.findIndex((c) => /truncat/.test(c));
    cur[cells[0]] = { cost: num(cells[at('cost')]), truncated: tr >= 0 ? num(cells[tr]) : 0 };
  }
  const total = num(/\*\*Total spent:\*\*\s*([\d.,]+)\s*€/.exec(md)?.[1] ?? NaN);
  if (!Number.isFinite(total)) fail('total spent not found in RESULTADOS.md');
  return { models, total };
}

function load(p) {
  const dir = join(runsDir, p.id);
  const files = readdirSync(dir);
  const results = parseResults(readFileSync(join(dir, 'RESULTADOS.md'), 'utf8'));
  const projFile = files.find((f) => /_projection_.*\.json$/.test(f)) ?? fail(`${p.id}: no projection file`);
  const proj = JSON.parse(readFileSync(join(dir, projFile), 'utf8'));
  const models = [];
  for (const f of files.filter((x) => x.endsWith('.jsonl')).sort()) {
    const rows = readFileSync(join(dir, f), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
    const model = rows[0]?.model_id ?? fail(`${f}: no model_id`);
    const pr = proj.projections.find((x) => x.model === model) ?? fail(`${p.id}: no projection for ${model}`);
    const res = results.models[model] ?? fail(`${p.id}: no results section for ${model}`);
    const outLimit = rows[0].max_output_tokens ?? null;
    const levels = LEVELS.map((L) => {
      const rs = rows.filter((r) => r.level === L);
      const cost = rs.reduce((a, r) => a + r.cost, 0);
      const projected = pr.rows.find((x) => x.level === L)?.eur ?? fail(`${p.id}: no projection for ${model} ${L}`);
      if (Math.abs(cost - res[L].cost) > 0.001) fail(`${p.id} ${model} ${L}: JSONL cost ${cost} vs RESULTADOS ${res[L].cost}`);
      return {
        level: L,
        attempts: rs.length,
        cost,
        projected,
        latency: rs.reduce((a, r) => a + r.latency, 0) / rs.length / 1000,
        tin: rs.reduce((a, r) => a + r.tokens.in, 0),
        tout: rs.reduce((a, r) => a + r.tokens.out, 0),
        truncated: res[L].truncated,
      };
    });
    models.push({ model, outLimit, levels });
  }
  const sum = models.reduce((a, m) => a + m.levels.reduce((b, l) => b + l.cost, 0), 0);
  if (Math.abs(sum - results.total) > 0.01) fail(`${p.id}: summed cost ${sum} vs total ${results.total}`);
  const attempts = models.reduce((a, m) => a + m.levels.reduce((b, l) => b + l.attempts, 0), 0);
  const truncated = models.reduce((a, m) => a + m.levels.reduce((b, l) => b + l.truncated, 0), 0);
  const tin = models.reduce((a, m) => a + m.levels.reduce((b, l) => b + l.tin, 0), 0);
  const tout = models.reduce((a, m) => a + m.levels.reduce((b, l) => b + l.tout, 0), 0);
  // pilot-1.0-cost rows predate the max_output_tokens field; its limit is the one stated in RESULTADOS.md.
  const md = readFileSync(join(dir, 'RESULTADOS.md'), 'utf8');
  const outLimit = models[0].outLimit ?? num(/max_tokens`?\s*([\d,]+)/.exec(md)?.[1] ?? NaN);
  if (!Number.isFinite(outLimit)) fail(`${p.id}: output limit not found`);
  return { ...p, models, total: results.total, projected: proj.total_eur, attempts, truncated, tin, tout, outLimit };
}

const pilots = PILOTS.map(load);

const tex = [];
tex.push('% GENERATED by docs/paper/scripts/paper-pilots.mjs from runs/pilot-1.0-cost*/.');
tex.push('% Do not edit by hand. Cost, projected cost, latency and tokens only: no pass rates, no model comparison.');
for (const p of pilots) {
  const m = p.macro;
  tex.push(`\\newcommand{\\kbPilot${m}Total}{${p.total.toFixed(2)}}`);
  tex.push(`\\newcommand{\\kbPilot${m}Projected}{${p.projected.toFixed(2)}}`);
  tex.push(`\\newcommand{\\kbPilot${m}Attempts}{${p.attempts}}`);
  tex.push(`\\newcommand{\\kbPilot${m}Truncated}{${p.truncated}}`);
  tex.push(`\\newcommand{\\kbPilot${m}OutLimit}{${thousands(p.outLimit)}}`);
  tex.push(`\\newcommand{\\kbPilot${m}TokensIn}{${thousands(p.tin)}}`);
  tex.push(`\\newcommand{\\kbPilot${m}TokensOut}{${thousands(p.tout)}}`);
}
tex.push('');
tex.push('\\newcommand{\\kbPilotCostTable}{%');
tex.push('\\begin{table}[t]\\centering\\small\\setlength{\\tabcolsep}{5pt}');
tex.push('\\begin{tabular}{@{}lrrrrrrr@{}}');
tex.push('\\toprule');
tex.push('Level & Attempts & Cost (\\euro) & Projected (\\euro) & Real/proj. & Mean latency (s) & Tokens in & Tokens out \\\\');
for (const p of pilots) {
  for (const mo of p.models) {
    tex.push('\\midrule');
    tex.push(`\\multicolumn{8}{@{}l}{\\texttt{${p.id}} $\\cdot$ \\texttt{${mo.model}} $\\cdot$ output limit ${thousands(p.outLimit)} tokens per call} \\\\`);
    for (const l of mo.levels) {
      tex.push(`${l.level} & ${l.attempts} & ${l.cost.toFixed(3)} & ${l.projected.toFixed(3)} & ${(l.cost / l.projected).toFixed(2)} & ${l.latency.toFixed(1)} & ${thousands(l.tin)} & ${thousands(l.tout)} \\\\`);
    }
  }
}
tex.push('\\bottomrule');
tex.push('\\end{tabular}');
tex.push(`\\caption{Cost, projection error, latency and token usage of the two preregistered cost pilots (40 public cases, one attempt per case and model, temperature 0). Output limit per call: ${thousands(pilots[0].outLimit)} tokens in \\texttt{${pilots[0].id}}, ${thousands(pilots[1].outLimit)} in \\texttt{${pilots[1].id}}. Cost is the provider-reported cost, converted at 1 EUR per USD. Both preregistrations exclude pass rates and comparisons between models; rows are listed per model only because each run file is. Source: \\texttt{runs/pilot-1.0-cost*/}.}`);
tex.push('\\label{tab:pilotcost}');
tex.push('\\end{table}}');
writeFileSync(outTex, `${tex.join('\n')}\n`);

const md = [];
md.push('<!-- GENERATED by docs/paper/scripts/paper-pilots.mjs. Do not edit by hand. -->');
md.push('# Cost pilots (generated)');
md.push('');
md.push('Cost, projection error, latency and tokens of the preregistered cost pilots. No pass rates and no comparison between models, as both preregistrations require.');
md.push('');
for (const p of pilots) {
  md.push(`- **${p.id}**: output limit ${thousandsMd(p.outLimit)} tokens per call; ${p.attempts} attempts; spent ${p.total.toFixed(2)} € (projected ${p.projected.toFixed(2)} €); replies truncated at the output limit: ${p.truncated}; tokens in ${thousandsMd(p.tin)}, out ${thousandsMd(p.tout)}.`);
}
md.push('');
md.push('| Pilot | Model | Level | Attempts | Cost € | Projected € | Real/proj. | Mean latency s | Tokens in | Tokens out |');
md.push('|---|---|---|---|---|---|---|---|---|---|');
for (const p of pilots) for (const mo of p.models) for (const l of mo.levels) {
  md.push(`| ${p.id} | ${mo.model} | ${l.level} | ${l.attempts} | ${l.cost.toFixed(3)} | ${l.projected.toFixed(3)} | ${(l.cost / l.projected).toFixed(2)} | ${l.latency.toFixed(1)} | ${thousandsMd(l.tin)} | ${thousandsMd(l.tout)} |`);
}
md.push('');
md.push('Source: `runs/pilot-1.0-cost*/`.');
writeFileSync(outMd, `${md.join('\n')}\n`);
console.log(`paper-pilots: wrote ${outTex} and ${outMd}`);
