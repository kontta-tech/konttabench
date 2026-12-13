// Reads the edition 1.0 commitment and the public modality manifest straight from manifests/v1.0/
// (written by the bench, never retyped here) and checks they agree with each other and with the coverage export.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const MANIFESTS = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'manifests', 'v1.0');
const read = (f) => JSON.parse(readFileSync(join(MANIFESTS, f), 'utf8'));
const HEX = /^[0-9a-f]{64}$/;
const MODALITIES = ['text', 'pdf', 'image', 'xlsx'];

export function loadCommitment(coverage) {
  const c = read('commitment.json');
  for (const k of ['rules_sha256', 'salt_sha256', 'public_manifest_sha256', 'public_modalities_manifest_sha256']) {
    if (!HEX.test(c[k])) throw new Error(`commitment: bad ${k}`);
  }
  const b = c.beacon;
  if (!HEX.test(b.chain_hash) || !Number.isInteger(b.round) || b.url !== `https://api.drand.sh/public/${b.round}`) throw new Error('commitment: bad beacon');
  if (Number.isNaN(Date.parse(b.expected_time_utc))) throw new Error('commitment: bad expected time');
  if (c.public_manifest_sha256 !== coverage.manifest_sha256) throw new Error('commitment: public manifest differs from the coverage export');
  if (`${c.generator.id}@${c.generator.version}` !== coverage.generator_version) throw new Error('commitment: generator differs from the coverage export');
  return c;
}

export function loadModalities(coverage, commitment) {
  const m = read('public.modalities.json');
  if (m.base_manifest_sha256 !== coverage.manifest_sha256) throw new Error('modalities: base manifest differs from the coverage export');
  if (m.manifest_sha256 !== commitment.public_modalities_manifest_sha256) throw new Error('modalities: manifest differs from the commitment');
  const counts = Object.fromEntries(MODALITIES.map((k) => [k, m.counts[k]]));
  const sum = MODALITIES.reduce((a, k) => a + counts[k], 0);
  if (sum !== coverage.public_set.total || m.cases.length !== sum) throw new Error(`modalities: counts ${sum} != public set ${coverage.public_set.total}`);
  for (const k of MODALITIES) if (m.cases.filter((x) => x.modality === k).length !== counts[k]) throw new Error(`modalities: count ${k} does not match the cases`);
  return {
    renderer: `${m.renderer.id}@${m.renderer.version}`,
    weights: Object.fromEntries(MODALITIES.map((k) => [k, m.weights[k]])),
    counts,
    total: sum,
    text_only: m.cases.filter((x) => x.eligible.length === 1 && x.eligible[0] === 'text').length,
    manifest_sha256: m.manifest_sha256,
  };
}
