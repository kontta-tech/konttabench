import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, extname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { sha256Hex } from './manifest';
import type { Summary } from './report';

export const SHA256_HEX = /^[0-9a-f]{64}$/;

/** A preregistration document: the sha256 of its bytes and the path it was given as. */
export interface Preregistration {
  sha256: string;
  path: string;
}

export class PreregistrationError extends Error {}

/** `<path>.sha256`, or the repository convention `<path without extension>.sha256` (`runs/v0.1/PREREGISTRO.sha256`). */
function companionHashFile(path: string): string | undefined {
  const stem = join(dirname(path), basename(path, extname(path)));
  return [`${path}.sha256`, `${stem}.sha256`].find((p) => existsSync(p));
}

/**
 * Reads the preregistration, computes its sha256 and, when a companion hash file exists, checks that they match.
 * The hash is always the one computed from the bytes: the companion file can only confirm it, never replace it.
 */
export function loadPreregistration(path: string): Preregistration {
  if (!existsSync(path)) throw new PreregistrationError(`--preregistration ${path} not found`);
  const sha256 = sha256Hex(readFileSync(path));
  const companion = companionHashFile(path);
  if (companion !== undefined) {
    const declared = /^[0-9a-f]{64}/.exec(readFileSync(companion, 'utf8').trim())?.[0];
    if (declared !== sha256) throw new PreregistrationError(`--preregistration ${path}: sha256 ${sha256} does not match ${companion} (${declared ?? 'no hash found'})`);
  }
  return { sha256, path };
}

const sidecarPath = (runFile: string): string => runFile.replace(/\.jsonl$/, '.prereg.json');

/**
 * `<run>.prereg.json` next to a run file: where the preregistration lives (the rows carry only its hash).
 * Informational: the hash in the rows is authoritative.
 */
export function writePreregistrationSidecar(runFile: string, edition: string, p: Preregistration): void {
  writeFileSync(sidecarPath(runFile), `${JSON.stringify({ run_file: basename(runFile), edition, preregistration_sha256: p.sha256, preregistration_file: repoPath(p.path) }, null, 2)}\n`);
}

/**
 * Ola 1c: a file inside a git repository by its path from the repository root (forward slashes), never an absolute path
 * of the machine. A file outside any repository keeps the path it was given.
 */
export function repoPath(path: string): string {
  const abs = resolve(path);
  for (let dir = dirname(abs); ; dir = dirname(dir)) {
    if (existsSync(join(dir, '.git'))) return relative(dir, abs).split(sep).join('/');
    if (dirname(dir) === dir) return isAbsolute(path) ? path : path.split(sep).join('/');
  }
}

function readSidecar(runFile: string): { sha256: string; path: string | null } | undefined {
  const file = sidecarPath(runFile);
  if (!existsSync(file)) return undefined;
  try {
    const j = JSON.parse(readFileSync(file, 'utf8')) as { preregistration_sha256?: unknown; preregistration_file?: unknown };
    if (typeof j.preregistration_sha256 !== 'string' || !SHA256_HEX.test(j.preregistration_sha256)) return undefined;
    return { sha256: j.preregistration_sha256, path: typeof j.preregistration_file === 'string' ? j.preregistration_file : null };
  } catch {
    return undefined;
  }
}

/**
 * Completes a summary's preregistration from the sidecar. Read-only: nothing on disk is written.
 * The rows' hash is authoritative: the sidecar only adds the path when it names the same hash. Rows from before
 * the field existed (harness < 0.1.2, v0.1 reports) take hash and path from their sidecar.
 */
export function withSidecar(summary: Summary, runFile: string): Summary {
  const side = readSidecar(runFile);
  if (side === undefined) return summary;
  const p = summary.preregistration;
  if (p.state === 'registered' && p.sha256 === side.sha256) return { ...summary, preregistration: { ...p, path: side.path } };
  if (p.state === 'unrecorded') return { ...summary, preregistration: { state: 'registered', sha256: side.sha256, path: side.path, source: 'sidecar' } };
  return summary;
}
