#!/usr/bin/env node
// Renders docs/paper/results.tex from KonttaBench report JSON files
// (the output of `konttabench report --run <file> --format json`).
//
// Rule: this script never invents a number. Every value printed comes from a field of a
// report; a field the report does not carry is printed as "n/a" and listed in a comment.
// The 1.0 metrics (money at risk, silent errors) are read only if the report has them.
//
// Usage:
//   node paper-results.mjs --report a.json [--report b.json ...] [--track <candidate>=Model|Agent|System ...]
//                          [--affiliated <candidate>] --out results.tex
//   node paper-results.mjs --empty --out results.tex          (placeholder before 1.0 runs exist)
//   node paper-results.mjs ... --allow-unregistered           (include non-preregistered reports, marked exploratory)
import { readFileSync, writeFileSync } from 'node:fs';
import { basename } from 'node:path';

const HELP = `paper-results.mjs --report <json> [--report <json> ...] [--track <candidate>=Model|Agent|System ...] [--affiliated <candidate>] [--allow-unregistered] --out <file>
paper-results.mjs --empty --out <file>`;

export function parseArgs(argv) {
  const opts = { reports: [], affiliated: [], tracks: {}, out: null, empty: false, allowUnregistered: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const next = () => {
      const v = argv[++i];
      if (v === undefined) throw new Error(`${a} needs a value`);
      return v;
    };
    if (a === '--report') opts.reports.push(next());
    else if (a === '--affiliated') opts.affiliated.push(next());
    else if (a === '--track') {
      const v = next();
      const i = v.lastIndexOf('=');
      const track = v.slice(i + 1);
      if (i < 1 || !TRACKS.includes(track)) throw new Error(`--track needs <candidate>=${TRACKS.join('|')}`);
      opts.tracks[v.slice(0, i)] = track;
    }
    else if (a === '--out') opts.out = next();
    else if (a === '--empty') opts.empty = true;
    else if (a === '--allow-unregistered') opts.allowUnregistered = true;
    else if (a === '--help' || a === '-h') opts.help = true;
    else throw new Error(`unknown argument ${a}`);
  }
  return opts;
}

export function tex(s) {
  return String(s)
    .replace(/\\/g, '\\textbackslash{}')
    .replace(/([#$%&_{}])/g, '\\$1')
    .replace(/~/g, '\\textasciitilde{}')
    .replace(/\^/g, '\\textasciicircum{}');
}

const NA = 'n/a';
const TRACKS = ['Model', 'Agent', 'System'];
const pct = (x) => (typeof x === 'number' && Number.isFinite(x) ? `${(x * 100).toFixed(1)}\\%` : NA);
const eur = (x) => (typeof x === 'number' && Number.isFinite(x) ? `${x.toFixed(2)}\\,EUR` : NA);
const sec = (ms) => (typeof ms === 'number' && Number.isFinite(ms) ? (ms / 1000).toFixed(1) : NA);
const int = (x) => (Number.isInteger(x) ? String(x) : NA);

/** Fields the 1.0 table wants. `path` is where the report carries it; absent means n/a. */
const OPTIONAL_FIELDS = ['eur_at_risk', 'silent_error_rate', 'ambiguity_handling_rate', 'robustness_rate', 'critical_by_type', 'abstention_rate', 'pass_hat_k', 'k', 'cost_per_resolved_eur'];

export function row(report, { affiliated, track, rank }) {
  const missing = OPTIONAL_FIELDS.filter((f) => !(f in report) || report[f] === null);
  const reg = report.preregistration?.state === 'registered';
  const label = tex(report.candidate ?? 'unknown') + (affiliated ? ' (affiliated)' : '') + (reg ? '' : ' (exploratory)');
  const passK = typeof report.pass_hat_k === 'number' && Number.isInteger(report.cases)
    ? `${pct(report.pass_hat_k)} of ${report.cases}`
    : NA;
  const wil = report.success_wilson95
    ? `${pct(report.success_rate)} (${pct(report.success_wilson95.lower)}--${pct(report.success_wilson95.upper)})`
    : pct(report.success_rate);
  const cells = [
    rank === undefined ? NA : String(rank),
    tex(track ?? NA),
    label,
    tex(report.edition ?? NA),
    int(report.k),
    passK,
    wil,
    `${int(report.p0)} / ${int(report.p1)}`,
    eur(report.eur_at_risk),
    pct(report.silent_error_rate),
    pct(report.ambiguity_handling_rate),
    pct(report.robustness_rate),
    pct(report.abstention_rate),
    eur(report.cost_per_resolved_eur),
    `${sec(report.latency_p50_ms)} / ${sec(report.latency_p95_ms)}`,
  ];
  return { cells, missing, reg };
}

/**
 * Rank within each track by per-attempt success rate. Entries whose Wilson 95 % intervals overlap
 * share a rank: rank = 1 + number of entries in the same track whose lower bound is above this
 * entry's upper bound. Entries without a track or without an interval get no rank.
 */
export function rankWithTies(reports, tracks) {
  return reports.map((r) => {
    const t = tracks[r.candidate];
    const w = r.success_wilson95;
    if (!t || !w) return undefined;
    return 1 + reports.filter((o) => tracks[o.candidate] === t && o.success_wilson95 && o.success_wilson95.lower > w.upper).length;
  });
}

export function render(reports, opts = {}) {
  const affiliated = new Set(opts.affiliated ?? []);
  const lines = [
    '% GENERATED by docs/paper/scripts/paper-results.mjs. Do not edit by hand.',
  ];
  if (reports.length === 0) {
    lines.push(
      '% No edition 1.0 report has been rendered yet.',
      'Edition 1.0 results will be generated here from the preregistered run reports. This draft contains no 1.0 results.',
      '',
    );
    return lines.join('\n');
  }
  const tracks = opts.tracks ?? {};
  const ranks = rankWithTies(reports.map(({ report }) => report), tracks);
  const rendered = [];
  for (const [idx, { file, report }] of reports.entries()) {
    const r = row(report, { affiliated: affiliated.has(report.candidate), track: tracks[report.candidate], rank: ranks[idx] });
    if (!r.reg && !opts.allowUnregistered) {
      throw new Error(`${file}: not a preregistered run (preregistration.state = ${report.preregistration?.state ?? 'missing'}); pass --allow-unregistered to include it as exploratory`);
    }
    rendered.push({ file, report, ...r });
  }
  lines.push(
    '\\begin{table}[t]',
    '\\centering',
    '\\scriptsize',
    '\\begin{tabular}{@{}rllllrlllrrrrrl@{}}',
    '\\toprule',
    'Rank & Track & Entry & Edition & $k$ & pass$^k$ (cases) & Per attempt (Wilson 95\\%) & P0 / P1 & EUR at risk & Silent errors & Ambiguity & Robustness & Abstention & Cost per pass & P50 / P95 (s) \\\\',
    '\\midrule',
    ...rendered.map((r) => `${r.cells.join(' & ')} \\\\`),
    '\\bottomrule',
    '\\end{tabular}',
    '\\caption{Edition results rendered from the run reports. Sources: ' +
      rendered.map((r) => `\\texttt{${tex(r.report.run_id ?? basename(r.file))}}`).join(', ') +
      '. ``n/a\'\' means the report does not carry the field. Ranks are within a track; entries whose Wilson 95\\% intervals overlap share a rank. Latency: wall clock per attempt, over scored attempts, linear interpolation.}',
    '\\label{tab:results}',
    '\\end{table}',
    '',
  );
  for (const r of rendered) {
    lines.push(
      `% ${r.report.run_id ?? r.file}: manifest ${r.report.manifest_sha256 ?? NA}; preregistration ${r.report.preregistration?.sha256 ?? NA}` +
        (r.missing.length ? `; fields not in report: ${r.missing.join(', ')}` : ''),
    );
  }
  lines.push('');
  return lines.join('\n');
}

export function main(argv) {
  const opts = parseArgs(argv);
  if (opts.help || !opts.out || (!opts.empty && opts.reports.length === 0)) {
    process.stderr.write(`${HELP}\n`);
    return 2;
  }
  const reports = opts.empty
    ? []
    : opts.reports.map((file) => ({ file, report: JSON.parse(readFileSync(file, 'utf8')) }));
  writeFileSync(opts.out, render(reports, opts));
  return 0;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  try {
    process.exitCode = main(process.argv.slice(2));
  } catch (err) {
    process.stderr.write(`${err.message}\n`);
    process.exitCode = 1;
  }
}
