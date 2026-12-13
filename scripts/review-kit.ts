/**
 * Review kit for the expert review programme (docs/review/protocol.*.md).
 *
 * Draws a stratified sample from the public set, deterministically, and writes what a human reviewer needs:
 * a workbook per batch (CSV), and one readable page per case (HTML and Markdown) with the documents, the
 * question, the expected answer, the legal citations, and the fields to fill in.
 *
 *   node scripts/review-kit.ts [--out <dir>] [--seed <text>] [--per-cell 2] [--batch-size 10]
 *                              [--env-batch-size 4] [--double-share 0.1] [--lang es|en] [--delimiter ,] [--no-render]
 *
 * Sample: every built cell (generator × territory with public cases) contributes min(per-cell, cases) cases,
 * and every environment case (levels L5 to L7) is included. Selection inside a cell ranks cases by
 * sha256(seed|case_id): the same seed and the same public set always give the same sample.
 * A subset (double-share of each generator, at least one case per generator) is also written as second
 * batches for blind double review: same content, empty workbook.
 *
 * Each case also carries its input modality (manifests/v1.0/public.modalities.json): with rendering on (the CLI default),
 * the files a system receives for the sampled cases are written to `batches/<batch>/files/<case_id>/` through the CLI `export`.
 *
 * Output goes to `reports/review-kit/` by default, which is gitignored. Runs on plain Node (type stripping).
 */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parse, stringify } from 'yaml';

export const PACKAGE_DIR = join(dirname(fileURLToPath(import.meta.url)), '..');
export const DEFAULT_SEED = 'konttabench-review-1.0';

type Doc = Record<string, unknown>;
export type Lang = 'es' | 'en';

export interface KitOptions {
  packageDir?: string;
  outDir?: string;
  seed?: string;
  perCell?: number;
  batchSize?: number;
  envBatchSize?: number;
  doubleShare?: number;
  lang?: Lang;
  delimiter?: string;
  /** Case set to read; the public 1.0 set by default. */
  set?: string;
  /** Modality manifest (input modality of each case); read when present. */
  modalities?: string;
  /** Also write the rendered files each system receives (runs the CLI `export`, about 20 s). */
  render?: boolean;
}

export interface Citation {
  article: string;
  url: string;
}

export interface SampledCase {
  caseId: string;
  generator: string;
  family: string;
  territory: string;
  level: string;
  isEnvironment: boolean;
  casePath: string;
  modality: string;
  doubleReview: boolean;
  batch: string;
  secondBatch: string;
}

interface CoverageFamily {
  generator: string;
  family: string;
  label_en: string;
  label_es: string;
  forms: string[];
  environment: boolean;
  cells: Record<string, { status: string; basis?: string; citations?: Citation[] }>;
}

interface Coverage {
  families: CoverageFamily[];
}

interface CaseMeta {
  caseId: string;
  generator: string;
  family: string;
  territory: string;
  level: string;
  isEnvironment: boolean;
  casePath: string;
}

export interface KitSummary {
  seed: string;
  builtCells: number;
  cellsWithSample: number;
  closedCases: number;
  environmentCases: number;
  total: number;
  doubleReviewCases: number;
  modalities: Record<string, number>;
  batches: { id: string; kind: 'primary' | 'second'; cases: number }[];
  sample: SampledCase[];
}

const LABELS = {
  es: {
    title: 'Revisión de casos KonttaBench',
    question: 'Enunciado',
    documents: 'Documentos del caso',
    environment: 'Entorno de trabajo',
    evidence: 'Documentos de evidencia del entorno',
    ledger: 'Libro mayor del entorno',
    expected: 'Respuesta esperada',
    law: 'Base legal citada',
    basis: 'Naturaleza de la regla',
    checks: 'Qué se comprueba',
    fields: 'Campos a rellenar en el libro de trabajo',
    territory: 'Territorio',
    level: 'Nivel',
    family: 'Familia',
    status: 'Estado esperado',
    amountsNote: 'Importes en céntimos enteros; entre paréntesis, en euros.',
    amountsNoteMd: 'Importes en céntimos enteros (_minor).',
    modality: 'Modalidad de entrada',
    modalityText: 'texto: el sistema recibe el contenido del caso como texto, tal como aparece en esta página',
    modalityFiles: 'Ficheros que recibe el sistema',
    allDocs: 'Todos los documentos del espacio de trabajo',
    batch: 'Lote',
    cases: 'casos',
    workbook: 'Libro de trabajo',
    noEvidence: 'Sin documentos de evidencia indicados.',
    checkList: [
      'Hechos: los documentos son coherentes entre sí y con la política de la empresa.',
      'Base legal: la cita corresponde al territorio y a la fecha de vigencia del caso.',
      'Respuesta esperada: recalculada a partir de los documentos, coincide al céntimo.',
      'Ambigüedad: ¿hay otra lectura defendible de la norma o del enunciado?',
      'Realismo: ¿es un trabajo que se encuentra en la práctica?',
    ],
    columns: [
      'case_id', 'territorio', 'nivel', 'modalidad', 'revisor', 'veredicto (acuerdo/desacuerdo)', 'hechos_ok (si/no/dudo)',
      'base_legal_ok (si/no/dudo)', 'respuesta_ok (si/no/dudo)', 'ambiguedad (ninguna/otra_lectura/dudo)',
      'realismo (1-5)', 'valor_corregido', 'comentario', 'minutos',
    ],
  },
  en: {
    title: 'KonttaBench case review',
    question: 'Task statement',
    documents: 'Case documents',
    environment: 'Working environment',
    evidence: 'Environment evidence documents',
    ledger: 'Environment ledger',
    expected: 'Expected answer',
    law: 'Cited legal basis',
    basis: 'Nature of the rule',
    checks: 'What to check',
    fields: 'Fields to fill in the workbook',
    territory: 'Territory',
    level: 'Level',
    family: 'Family',
    status: 'Expected status',
    amountsNote: 'Amounts in whole cents; in brackets, in euros.',
    amountsNoteMd: 'Amounts in whole cents (_minor).',
    modality: 'Input modality',
    modalityText: 'text: the system receives the case content as text, as shown on this page',
    modalityFiles: 'Files the system receives',
    allDocs: 'All documents in the workspace',
    batch: 'Batch',
    cases: 'cases',
    workbook: 'Workbook',
    noEvidence: 'No evidence documents listed.',
    checkList: [
      'Facts: the documents are consistent with each other and with the company policy.',
      'Legal basis: the citation fits the territory and the date of effect of the case.',
      'Expected answer: recomputed from the documents, it matches to the cent.',
      'Ambiguity: is there another defensible reading of the rule or of the statement?',
      'Realism: is this work found in practice?',
    ],
    columns: [
      'case_id', 'territory', 'level', 'modality', 'reviewer', 'verdict (agree/disagree)', 'facts_ok (yes/no/unsure)',
      'legal_basis_ok (yes/no/unsure)', 'expected_ok (yes/no/unsure)', 'ambiguity (none/other_reading/unsure)',
      'realism (1-5)', 'corrected_value', 'comment', 'minutes',
    ],
  },
} as const;

export function rankKey(seed: string, caseId: string): string {
  return createHash('sha256').update(`${seed}|${caseId}`).digest('hex');
}

function walkYaml(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkYaml(path));
    else if (entry.name.endsWith('.yaml')) out.push(path);
  }
  return out.sort();
}

function readYaml(path: string): Doc {
  return parse(readFileSync(path, 'utf8')) as Doc;
}

function loadCaseMetas(packageDir: string, set: string): CaseMeta[] {
  const metas: CaseMeta[] = [];
  for (const file of walkYaml(join(packageDir, 'cases', set))) {
    const doc = readYaml(file);
    const provenance = doc.provenance as { generator: { id: string } };
    metas.push({
      caseId: String(doc.case_id),
      generator: provenance.generator.id.split('/')[1] ?? provenance.generator.id,
      family: String(doc.task_family),
      territory: String(doc.territory),
      level: String(doc.level),
      isEnvironment: ['L5', 'L6', 'L7'].includes(String(doc.level)),
      casePath: file,
    });
  }
  return metas;
}

function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

/**
 * Draws the sample. Pure function of the case list, the coverage order and the options, so it is testable
 * without touching the disk.
 */
export function drawSample(
  metas: CaseMeta[],
  generatorOrder: string[],
  territoryOrder: string[],
  opts: { seed: string; perCell: number; batchSize: number; envBatchSize: number; doubleShare: number },
): SampledCase[] {
  const byCell = new Map<string, CaseMeta[]>();
  for (const meta of metas) {
    const key = `${meta.generator}|${meta.territory}`;
    byCell.set(key, [...(byCell.get(key) ?? []), meta]);
  }
  const chosen: CaseMeta[] = [];
  for (const cell of byCell.values()) {
    const ranked = [...cell].sort((a, b) => rankKey(opts.seed, a.caseId).localeCompare(rankKey(opts.seed, b.caseId)));
    // Environment cases (L5 to L7) are all reviewed; closed-document cells contribute perCell cases.
    chosen.push(...ranked.filter((c) => c.isEnvironment || ranked.indexOf(c) < opts.perCell));
  }
  const order = (m: CaseMeta): [number, number, string] => [
    generatorOrder.indexOf(m.generator),
    territoryOrder.indexOf(m.territory),
    m.caseId,
  ];
  chosen.sort((a, b) => {
    const [ga, ta, ca] = order(a);
    const [gb, tb, cb] = order(b);
    return ga - gb || ta - tb || ca.localeCompare(cb);
  });

  // Double review: per generator, the first ceil(share * n) cases by rank (at least one).
  const doubled = new Set<string>();
  const byGenerator = new Map<string, CaseMeta[]>();
  for (const meta of chosen) byGenerator.set(meta.generator, [...(byGenerator.get(meta.generator) ?? []), meta]);
  for (const group of byGenerator.values()) {
    const ranked = [...group].sort((a, b) => rankKey(`${opts.seed}|double`, a.caseId).localeCompare(rankKey(`${opts.seed}|double`, b.caseId)));
    for (const meta of ranked.slice(0, Math.max(1, Math.ceil(group.length * opts.doubleShare)))) doubled.add(meta.caseId);
  }

  const assign = (list: CaseMeta[], size: number, prefix: string): Map<string, string> => {
    const map = new Map<string, string>();
    chunk(list, size).forEach((group, index) => {
      for (const meta of group) map.set(meta.caseId, `${prefix}${String(index + 1).padStart(2, '0')}`);
    });
    return map;
  };
  const closed = chosen.filter((c) => !c.isEnvironment);
  const env = chosen.filter((c) => c.isEnvironment);
  const primary = new Map([...assign(closed, opts.batchSize, 'B'), ...assign(env, opts.envBatchSize, 'E')]);
  const second = new Map([
    ...assign(closed.filter((c) => doubled.has(c.caseId)), opts.batchSize, 'D'),
    ...assign(env.filter((c) => doubled.has(c.caseId)), opts.envBatchSize, 'DE'),
  ]);
  return chosen.map((meta) => ({
    ...meta,
    modality: '',
    doubleReview: doubled.has(meta.caseId),
    batch: primary.get(meta.caseId) ?? '',
    secondBatch: second.get(meta.caseId) ?? '',
  }));
}

// ---------- rendering ----------

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function euros(minor: string | number): string {
  const text = String(minor);
  if (!/^-?\d+$/.test(text)) return '';
  const negative = text.startsWith('-');
  const digits = (negative ? text.slice(1) : text).padStart(3, '0');
  const whole = digits.slice(0, -2).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${negative ? '-' : ''}${whole},${digits.slice(-2)} €`;
}

function isScalar(value: unknown): boolean {
  return value === null || ['string', 'number', 'boolean'].includes(typeof value);
}

function scalarHtml(key: string, value: unknown): string {
  const text = value === null ? '' : String(value);
  const extra = key.endsWith('_minor') && euros(text) !== '' ? ` <span class="eur">(${escapeHtml(euros(text))})</span>` : '';
  return `${escapeHtml(text)}${extra}`;
}

export function renderHtmlValue(key: string, value: unknown): string {
  if (isScalar(value)) return scalarHtml(key, value);
  if (Array.isArray(value)) {
    if (value.length === 0) return '<em>(vacío / empty)</em>';
    if (value.every((v) => v !== null && typeof v === 'object' && !Array.isArray(v) && Object.values(v as Doc).every(isScalar))) {
      const rows = value as Doc[];
      const columns = [...new Set(rows.flatMap((row) => Object.keys(row)))];
      return `<table><thead><tr>${columns.map((c) => `<th>${escapeHtml(c)}</th>`).join('')}</tr></thead><tbody>${rows
        .map((row) => `<tr>${columns.map((c) => `<td>${c in row ? scalarHtml(c, row[c]) : ''}</td>`).join('')}</tr>`)
        .join('')}</tbody></table>`;
    }
    return `<ul>${value.map((v) => `<li>${renderHtmlValue(key, v)}</li>`).join('')}</ul>`;
  }
  const entries = Object.entries(value as Doc);
  return `<dl>${entries.map(([k, v]) => `<dt>${escapeHtml(k)}</dt><dd>${renderHtmlValue(k, v)}</dd>`).join('')}</dl>`;
}

function yamlBlock(value: unknown): string {
  return `\`\`\`yaml\n${stringify(value).trimEnd()}\n\`\`\``;
}

interface CaseView {
  meta: SampledCase;
  caseDoc: Doc;
  fixture: Doc;
  expected: Doc;
  family: CoverageFamily | undefined;
  citations: Citation[];
  basis: string;
  evidenceDocs: Doc[];
  allDocs: Doc[];
  ledger: Doc[];
  workspace: Doc | undefined;
}

function loadView(packageDir: string, meta: SampledCase, coverage: Coverage): CaseView {
  const caseDoc = readYaml(meta.casePath);
  const fixture = readYaml(join(packageDir, String(caseDoc.fixture_ref)));
  const expectedPath = meta.casePath
    .replace(`${join(packageDir, 'cases')}/`, `${join(packageDir, 'expected')}/`)
    .replace(/\.yaml$/, '.expected.yaml');
  const expected = readYaml(expectedPath);
  const family = coverage.families.find((f) => f.generator === meta.generator);
  const cell = family?.cells[meta.territory];
  let evidenceDocs: Doc[] = [];
  let allDocs: Doc[] = [];
  let ledger: Doc[] = [];
  let workspace: Doc | undefined;
  if (meta.isEnvironment) {
    const envPath = meta.casePath
      .replace(`${join(packageDir, 'cases')}/`, `${join(packageDir, 'environments')}/`)
      .replace(/\.yaml$/, '.env.json');
    if (existsSync(envPath)) {
      const env = JSON.parse(readFileSync(envPath, 'utf8')) as { documents?: Doc[]; ledger?: Doc[]; facts?: unknown[] };
      const wanted = new Set(((expected.required_evidence as string[] | undefined) ?? []).map((r) => r.replace(/^doc:/, '')));
      allDocs = env.documents ?? [];
      evidenceDocs = (env.documents ?? []).filter((d) => wanted.has(String(d.id)));
      ledger = env.ledger ?? [];
      workspace = { documents_in_workspace: env.documents?.length ?? 0, facts_defined: env.facts ?? [] };
    }
  }
  return { meta, caseDoc, fixture, expected, family, citations: cell?.citations ?? [], basis: cell?.basis ?? '', evidenceDocs, allDocs, ledger, workspace };
}

function expectedForReview(expected: Doc): Doc {
  const { oracle_run: _oracle, slices: _slices, ...rest } = expected;
  return rest;
}

const CSS = `body{font:15px/1.5 system-ui,sans-serif;max-width:60rem;margin:2rem auto;padding:0 1rem;color:#1b1b1b}
h1{font-size:1.4rem}h2{font-size:1.1rem;margin-top:2rem;border-bottom:1px solid #ccc}
table{border-collapse:collapse;margin:.5rem 0}td,th{border:1px solid #ccc;padding:.2rem .5rem;text-align:left;vertical-align:top;font-size:.9rem}
dl{margin:.3rem 0}dt{font-weight:600;margin-top:.3rem}dd{margin-left:1rem}.eur{color:#555}
.prompt{background:#f5f5f2;padding:.8rem 1rem;border-left:4px solid #888;white-space:pre-wrap}code,pre{font-size:.85rem}`;

function modalityHtml(meta: SampledCase, t: (typeof LABELS)[Lang]): string {
  if (meta.modality === '') return '';
  const detail = meta.modality === 'text' ? t.modalityText : `<a href="../../files/${meta.caseId}/">${t.modalityFiles}</a>`;
  return `<p><strong>${t.modality}:</strong> ${escapeHtml(meta.modality)}${meta.modality === 'text' ? '' : ' · '}${detail}</p>`;
}

export function renderCaseHtml(view: CaseView, lang: Lang): string {
  const t = LABELS[lang];
  const { meta, caseDoc, fixture, expected } = view;
  const familyLabel = view.family ? (lang === 'es' ? view.family.label_es : view.family.label_en) : meta.generator;
  const fixtureShown: Doc = Object.fromEntries(
    Object.entries(fixture).filter(([k]) => !['canary', 'fixture_id'].includes(k)),
  );
  const parts: string[] = [
    `<h1>${escapeHtml(meta.caseId)}</h1>`,
    `<p>${t.family}: ${escapeHtml(familyLabel)} (${escapeHtml(meta.family)}) · ${t.territory}: ${escapeHtml(meta.territory)} · ${t.level}: ${escapeHtml(meta.level)} · ${t.batch} ${escapeHtml(meta.batch)}</p>`,
    modalityHtml(meta, t),
    `<h2>${t.question}</h2><div class="prompt">${escapeHtml(String(caseDoc.user_prompt))}</div>`,
    `<h2>${t.documents}</h2><p>${t.amountsNote}</p>${renderHtmlValue('fixture', fixtureShown)}`,
  ];
  if (meta.isEnvironment) {
    parts.push(`<h2>${t.environment}</h2>${renderHtmlValue('workspace', view.workspace ?? {})}`);
    parts.push(`<h2>${t.evidence}</h2>${view.evidenceDocs.length === 0 ? `<p>${t.noEvidence}</p>` : view.evidenceDocs.map((d) => renderHtmlValue('doc', d)).join('<hr>')}`);
    parts.push(`<h2>${t.ledger}</h2>${renderHtmlValue('ledger', view.ledger)}`);
    parts.push(`<details><summary>${t.allDocs} (${view.allDocs.length})</summary>${view.allDocs.map((d) => renderHtmlValue('doc', d)).join('<hr>')}</details>`);
  }
  parts.push(
    `<h2>${t.expected}</h2><p>${t.status}: <strong>${escapeHtml(String(expected.status))}</strong></p>${renderHtmlValue('expected', expectedForReview(expected))}`,
    `<h2>${t.law}</h2><p>${t.basis}: ${escapeHtml(view.basis)}</p><ul>${view.citations
      .map((c) => `<li><a href="${escapeHtml(c.url)}">${escapeHtml(c.article)}</a></li>`)
      .join('')}</ul>`,
    `<h2>${t.checks}</h2><ol>${t.checkList.map((c) => `<li>${escapeHtml(c)}</li>`).join('')}</ol>`,
    `<h2>${t.fields}</h2><p>${t.columns.map((c) => `<code>${escapeHtml(c)}</code>`).join(' · ')}</p>`,
  );
  return `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><title>${escapeHtml(meta.caseId)}</title><style>${CSS}</style></head><body>${parts.join('\n')}</body></html>\n`;
}

export function renderCaseMarkdown(view: CaseView, lang: Lang): string {
  const t = LABELS[lang];
  const { meta, caseDoc, fixture, expected } = view;
  const familyLabel = view.family ? (lang === 'es' ? view.family.label_es : view.family.label_en) : meta.generator;
  const fixtureShown = Object.fromEntries(Object.entries(fixture).filter(([k]) => !['canary', 'fixture_id'].includes(k)));
  const lines = [
    `# ${meta.caseId}`,
    '',
    `${t.family}: ${familyLabel} (${meta.family}) · ${t.territory}: ${meta.territory} · ${t.level}: ${meta.level} · ${t.batch} ${meta.batch}`,
    '',
    ...(meta.modality === '' ? [] : [`**${t.modality}:** ${meta.modality}${meta.modality === 'text' ? '' : ` · ${t.modalityFiles}: files/${meta.caseId}/`}`, '']),
    `## ${t.question}`,
    '',
    `> ${String(caseDoc.user_prompt).replace(/\n/g, '\n> ')}`,
    '',
    `## ${t.documents}`,
    '',
    t.amountsNoteMd,
    '',
    yamlBlock(fixtureShown),
  ];
  if (meta.isEnvironment) {
    lines.push('', `## ${t.environment}`, '', yamlBlock(view.workspace ?? {}), '', `## ${t.evidence}`, '', view.evidenceDocs.length === 0 ? t.noEvidence : yamlBlock(view.evidenceDocs), '', `## ${t.ledger}`, '', yamlBlock(view.ledger));
  }
  lines.push(
    '',
    `## ${t.expected}`,
    '',
    `${t.status}: **${String(expected.status)}**`,
    '',
    yamlBlock(expectedForReview(expected)),
    '',
    `## ${t.law}`,
    '',
    `${t.basis}: ${view.basis}`,
    '',
    ...view.citations.map((c) => `- [${c.article}](${c.url})`),
    '',
    `## ${t.checks}`,
    '',
    ...t.checkList.map((c, i) => `${i + 1}. ${c}`),
    '',
    `## ${t.fields}`,
    '',
    t.columns.map((c) => `\`${c}\``).join(' · '),
    '',
  );
  return lines.join('\n');
}

function csvCell(value: string, delimiter: string): string {
  return value.includes(delimiter) || /["\n\r]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

export function csvLine(values: string[], delimiter: string): string {
  return values.map((v) => csvCell(v, delimiter)).join(delimiter);
}

// ---------- kit ----------

export function buildKit(options: KitOptions = {}): KitSummary {
  const packageDir = options.packageDir ?? PACKAGE_DIR;
  const seed = options.seed ?? DEFAULT_SEED;
  const perCell = options.perCell ?? 2;
  const batchSize = options.batchSize ?? 10;
  const envBatchSize = options.envBatchSize ?? 4;
  const doubleShare = options.doubleShare ?? 0.1;
  const lang = options.lang ?? 'es';
  const delimiter = options.delimiter ?? ',';
  const outDir = options.outDir ?? join(packageDir, 'reports', 'review-kit');
  const set = options.set ?? 'public-1.0';

  const coverage = JSON.parse(readFileSync(join(packageDir, 'coverage.json'), 'utf8')) as Coverage;
  const generatorOrder = coverage.families.map((f) => f.generator);
  const territoryOrder = Object.keys(coverage.families[0]?.cells ?? {});
  const modalitiesPath = options.modalities ?? join(packageDir, 'manifests', 'v1.0', 'public.modalities.json');
  const modalityById = new Map<string, string>();
  if (existsSync(modalitiesPath)) {
    const mm = JSON.parse(readFileSync(modalitiesPath, 'utf8')) as { cases: { case_id: string; modality: string }[] };
    for (const c of mm.cases) modalityById.set(c.case_id, c.modality);
  }
  const sample = drawSample(loadCaseMetas(packageDir, set), generatorOrder, territoryOrder, { seed, perCell, batchSize, envBatchSize, doubleShare }).map((s) => ({
    ...s,
    modality: modalityById.get(s.caseId) ?? '',
  }));

  const t = LABELS[lang];
  const batches = new Map<string, { kind: 'primary' | 'second'; cases: SampledCase[] }>();
  for (const item of sample) {
    const primary = batches.get(item.batch) ?? { kind: 'primary' as const, cases: [] };
    primary.cases.push(item);
    batches.set(item.batch, primary);
    if (item.secondBatch !== '') {
      const second = batches.get(item.secondBatch) ?? { kind: 'second' as const, cases: [] };
      second.cases.push(item);
      batches.set(item.secondBatch, second);
    }
  }

  mkdirSync(outDir, { recursive: true });
  const bom = '﻿';
  writeFileSync(
    join(outDir, 'sample.csv'),
    `${bom}${[
      csvLine(['case_id', 'generator', 'family', 'territory', 'level', 'modality', 'environment', 'batch', 'second_batch', 'double_review'], delimiter),
      ...sample.map((s) =>
        csvLine([s.caseId, s.generator, s.family, s.territory, s.level, s.modality, String(s.isEnvironment), s.batch, s.secondBatch, String(s.doubleReview)], delimiter),
      ),
    ].join('\n')}\n`,
  );

  // Rendered files (what a system receives): the CLI `export` writes every public case; only the sampled ones are copied.
  let rendered: string | undefined;
  if (options.render === true && modalityById.size > 0) {
    rendered = join(outDir, '.rendered');
    rmSync(rendered, { recursive: true, force: true });
    execFileSync(
      process.execPath,
      [join(packageDir, 'bin', 'konttabench.mjs'), 'export', '--manifest', join(packageDir, 'manifests', 'v1.0', 'public.json'), '--modalities', modalitiesPath, '--out', rendered],
      { stdio: 'pipe', cwd: packageDir },
    );
  }

  const indexRows: string[] = [];
  for (const [id, batch] of [...batches.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    const dir = join(outDir, 'batches', id);
    mkdirSync(join(dir, 'cases'), { recursive: true });
    writeFileSync(
      join(dir, 'workbook.csv'),
      `${bom}${[
        csvLine([...t.columns], delimiter),
        ...batch.cases.map((c) => csvLine([c.caseId, c.territory, c.level, c.modality, '', '', '', '', '', '', '', '', '', ''], delimiter)),
      ].join('\n')}\n`,
    );
    const links: string[] = [];
    for (const item of batch.cases) {
      const view = loadView(packageDir, { ...item, batch: id }, coverage);
      writeFileSync(join(dir, 'cases', `${item.caseId}.html`), renderCaseHtml(view, lang));
      writeFileSync(join(dir, 'cases', `${item.caseId}.md`), renderCaseMarkdown(view, lang));
      if (rendered !== undefined && item.modality !== '') {
        cpSync(join(rendered, item.caseId, item.modality), join(dir, 'files', item.caseId), { recursive: true });
      }
      links.push(`<li><a href="cases/${item.caseId}.html">${item.caseId}</a> (${item.territory}, ${item.level})</li>`);
    }
    writeFileSync(
      join(dir, 'index.html'),
      `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><title>${id}</title><style>${CSS}</style></head><body><h1>${t.batch} ${id}</h1><p><a href="workbook.csv">${t.workbook}</a></p><ul>${links.join('')}</ul></body></html>\n`,
    );
    indexRows.push(`<li><a href="batches/${id}/index.html">${id}</a>: ${batch.cases.length} ${t.cases}</li>`);
  }
  if (rendered !== undefined) rmSync(rendered, { recursive: true, force: true });
  writeFileSync(
    join(outDir, 'index.html'),
    `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><title>${t.title}</title><style>${CSS}</style></head><body><h1>${t.title}</h1><p>seed: <code>${escapeHtml(seed)}</code> · ${sample.length} ${t.cases}</p><ul>${indexRows.join('')}</ul></body></html>\n`,
  );

  const cellsWithSample = new Set(sample.map((s) => `${s.generator}|${s.territory}`)).size;
  const summary: KitSummary = {
    seed,
    builtCells: coverage.families.reduce((n, f) => n + Object.values(f.cells).filter((c) => c.status === 'built').length, 0),
    cellsWithSample,
    closedCases: sample.filter((s) => !s.isEnvironment).length,
    environmentCases: sample.filter((s) => s.isEnvironment).length,
    total: sample.length,
    doubleReviewCases: sample.filter((s) => s.doubleReview).length,
    modalities: Object.fromEntries([...new Set(sample.map((s) => s.modality))].sort().map((m) => [m, sample.filter((s) => s.modality === m).length])),
    batches: [...batches.entries()].map(([id, b]) => ({ id, kind: b.kind, cases: b.cases.length })).sort((a, b) => a.id.localeCompare(b.id)),
    sample,
  };
  const { sample: _omitted, ...printable } = summary;
  writeFileSync(join(outDir, 'summary.json'), `${JSON.stringify(printable, null, 2)}\n`);
  return summary;
}

function arg(name: string): string | undefined {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const lang = arg('lang') === 'en' ? 'en' : 'es';
  const summary = buildKit({
    outDir: arg('out'),
    seed: arg('seed'),
    perCell: arg('per-cell') === undefined ? undefined : Number(arg('per-cell')),
    batchSize: arg('batch-size') === undefined ? undefined : Number(arg('batch-size')),
    envBatchSize: arg('env-batch-size') === undefined ? undefined : Number(arg('env-batch-size')),
    doubleShare: arg('double-share') === undefined ? undefined : Number(arg('double-share')),
    delimiter: arg('delimiter'),
    render: !process.argv.includes('--no-render'),
    lang,
  });
  const { sample: _omitted, ...printable } = summary;
  console.log(JSON.stringify({ ...printable, batches: summary.batches.length }, null, 2));
}
