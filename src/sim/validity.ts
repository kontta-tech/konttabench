/**
 * Rule validity windows (2027 readiness): which rules an oracle actually reads for a case, and which of
 * them are outside their `effective_from`..`effective_to` window on the case's effective law date.
 */
import type { FamilySpec } from './families/types';
import type { Rule, RulePack } from './rules/types';

/** Runs the oracle on a pack whose rule lookups are recorded; returns the rules that exist and were read. */
export function rulesUsed(spec: FamilySpec<any>, hidden: unknown, pack: RulePack): Rule[] {
  const seen = new Set<string>();
  const rules = new Proxy(pack.rules, {
    get(target, prop, receiver) {
      if (typeof prop === 'string') seen.add(prop);
      return Reflect.get(target, prop, receiver);
    },
  });
  spec.compute(hidden, { ...pack, rules });
  return [...seen].filter((id) => Object.prototype.hasOwnProperty.call(pack.rules, id)).map((id) => pack.rules[id]!);
}

/** Rules whose validity window does not contain `date` (ISO). */
export function outOfWindow(rules: readonly Rule[], date: string): Rule[] {
  return rules.filter((r) => date < r.effective_from || date > r.effective_to);
}
