import { sha256Hex } from '../manifest';
import type { Candidate, CandidateCard, CandidateOutput, PublicCaseView, SandboxEnv } from '../types';
import { InfraError, MissingOutputError } from '../types';

/** Per case: one output for every attempt, a list (one per attempt), or a function of the view. */
export type Script = Record<string, CandidateOutput | CandidateOutput[] | ((c: PublicCaseView, env: SandboxEnv) => CandidateOutput)>;

/**
 * Replays fixed outputs: harness tests, CI smoke and `score --stdin`. A case missing from the
 * script is a harness configuration error (`InfraError`), or with `missing: 'missing_output'` a
 * scored failure (a submission cannot pick its cases). Never a pass.
 */
export function scripted(script: Script, opts: { id?: string; onRun?: (c: PublicCaseView, env: SandboxEnv) => void; missing?: 'infra' | 'missing_output' } = {}): Candidate {
  const card: CandidateCard = {
    model_id: 'scripted',
    provider: 'konttabench',
    prompt_sha256: sha256Hex(JSON.stringify(Object.keys(script).sort())),
    tools: [],
    budget_eur_per_case: 0,
  };
  return {
    id: opts.id ?? 'scripted',
    track: 'reference',
    // A replay does not read its input: it can stand in for any modality.
    modalities: ['text', 'pdf', 'image', 'xlsx'],
    free: true,
    describe: () => card,
    async run(c, env) {
      opts.onRun?.(c, env);
      const s = script[c.case_id];
      if (s === undefined) {
        if (opts.missing === 'missing_output') throw new MissingOutputError(c.case_id);
        throw new InfraError(`scripted: no response for ${c.case_id}`);
      }
      if (typeof s === 'function') return s(c, env);
      if (Array.isArray(s)) {
        const o = s[env.attempt - 1] ?? s[s.length - 1];
        if (o === undefined) throw new InfraError(`scripted: empty script for ${c.case_id}`);
        return o;
      }
      return s;
    },
  };
}
