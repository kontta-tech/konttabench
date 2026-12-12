import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import weights from './weights.v1.json';

/** The 12 dimensions of spec §14. */
export const DIMENSIONS = [
  'accounting',
  'tax',
  'normative_research',
  'financial_reasoning',
  'document_processing',
  'bank_reconciliation',
  'business_context',
  'tax_optimization',
  'forecasting',
  'workflow_execution',
  'uncertainty',
  'security_compliance',
] as const;

export type Dimension = (typeof DIMENSIONS)[number];

export interface WeightsFile {
  version: number;
  source: string;
  weights: Record<Dimension, number>;
}

/** Frozen v1 weights (they add up to 1). Never edit this file after an edition is evaluated. */
export const WEIGHTS_V1: WeightsFile = weights as WeightsFile;

const WEIGHTS_PATH = fileURLToPath(new URL('./weights.v1.json', import.meta.url));

/** sha256 of the exact bytes of `weights.v1.json`, recorded in every manifest. */
export function weightsSha256(): string {
  return createHash('sha256').update(readFileSync(WEIGHTS_PATH)).digest('hex');
}
