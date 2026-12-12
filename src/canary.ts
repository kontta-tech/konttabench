/**
 * KonttaBench canary. Generated once (random UUID v4) when the package was created and
 * published in the dataset card. It must NEVER change: it marks every public file so that
 * training-data filters can exclude them and memorisation can be probed (07 §4).
 */
export const CANARY = 'KONTTABENCH-CANARY-6d30de87-8282-42b1-8a06-b47f2d99964d';

export function hasCanary(text: string): boolean {
  return text.includes(CANARY);
}
