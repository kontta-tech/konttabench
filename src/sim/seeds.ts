import { createHash } from 'node:crypto';
import { SIM_GENERATOR } from './company';
import { canonicalJson } from './generate';
import { RULE_PACKS } from './rules/territories';

/**
 * Seeds for KonttaBench 1.0.
 *
 * - Public set: seed = first 8 bytes of sha256("konttabench/v1.0/public/<generator>/<territory>/<index>").
 *   Anyone can recompute it; the public set is a pure function of the published code.
 * - Hidden set: seed = first 8 bytes of sha256(beaconRandomness ‖ salt ‖ "<generator>/<territory>" ‖ index),
 *   where beaconRandomness is the drand round's randomness (32 bytes, announced in advance and unknown
 *   until it is published) and salt is the edition's secret, whose sha256 is published before the round
 *   (commit-reveal). Nobody, Kontta included, knows a hidden company before the round is published;
 *   once the salt is revealed, anyone can regenerate and audit the hidden set.
 */
export const PUBLIC_SEED_PREFIX = 'konttabench/v1.0/public';

function first8(hash: Buffer): bigint {
  return hash.readBigUInt64BE(0);
}

export function publicSeed(generator: string, territory: string, index: number): bigint {
  return first8(createHash('sha256').update(`${PUBLIC_SEED_PREFIX}/${generator}/${territory}/${index}`).digest());
}

export function hexToBytes(hex: string): Buffer {
  if (!/^([0-9a-f]{2})+$/i.test(hex)) throw new RangeError('randomness must be an even-length hex string');
  return Buffer.from(hex, 'hex');
}

export function hiddenSeed(randomnessHex: string, salt: Uint8Array, generator: string, territory: string, index: number): bigint {
  if (salt.length < 16) throw new RangeError('the edition salt must have at least 16 bytes');
  const idx = Buffer.alloc(4);
  idx.writeUInt32BE(index);
  return first8(createHash('sha256').update(hexToBytes(randomnessHex)).update(salt).update(`${generator}/${territory}`).update(idx).digest());
}

export function sha256Bytes(b: Uint8Array | string): string {
  return createHash('sha256').update(b).digest('hex');
}

/** sha256 of the canonical JSON of every rule pack (published before an edition). */
export function rulesSha256(): string {
  return sha256Bytes(canonicalJson(RULE_PACKS));
}

export interface EditionCommitment {
  edition: string;
  generator: { id: string; version: number };
  rules_sha256: string;
  salt_sha256: string;
  public_manifest_sha256: string | null;
  beacon: { chain: string; round: number } | null;
}

/** What is published before the hidden set exists: hashes only, never the salt. */
export function editionCommitment(salt: Uint8Array, publicManifestSha256: string | null, beacon: EditionCommitment['beacon'] = null): EditionCommitment {
  return { edition: 'v1.0', generator: { ...SIM_GENERATOR }, rules_sha256: rulesSha256(), salt_sha256: sha256Bytes(salt), public_manifest_sha256: publicManifestSha256, beacon };
}
