# KonttaBench Reproducibility Audit Procedure

Version 1.0 (2026-12-12). One audit per edition, by a university research group with no Tier 3 conflict (see `conflict-of-interest.md`).

## 1. Goal

An outside group checks that the published results of an edition follow from the published code, the committed inputs and the beacon, and that the expected answers follow from the cited rules.

## 2. What the auditor receives

- The public repository at the edition's tag; the SHA-256 commitments published before the edition.
- The salt (revealed at the close of the edition) and the beacon round used.
- Under a confidentiality agreement, read access to the hidden instances and expected answers of the sampled tasks, and to the execution logs of the sampled entries.
- The run reports (JSONL rows and report JSON) of every published entry.

## 3. Checks

| # | Check | Pass condition |
|---|---|---|
| A1 | Commitments | The published hashes match the rules, code, generator version and public set at the tag; `SHA256(salt)` matches the commitment |
| A2 | Instance derivation | Re-deriving the hidden instances from the salt, the beacon output and the generator reproduces the hidden set byte for byte |
| A3 | Oracle re-run | Re-running the oracle on a random sample of at least 50 hidden instances reproduces the expected answers exactly |
| A4 | Rule sources | For a random sample of at least 20 rules used by the sampled tasks, the cited legal source exists, is in force on the task's date, and supports the rule as coded |
| A5 | Scoring re-run | Re-scoring the stored outputs of every published entry reproduces every row status and every headline number |
| A6 | Log review | For a random sample of execution logs of Verified and Certified entries, no access to the grader, the expected answers or the network outside the allowed tools |
| A7 | Exclusions | Every excluded or invalid instance is listed with its reason, and none was excluded after seeing results |
| A8 | Preregistration | Every published entry ran under the preregistration it cites; anything else is labelled exploratory |

Samples are drawn with a seed published in the audit report, derived from the beacon output of a round announced in the audit plan.

## 4. Outcome

- The auditor writes a public report: checks run, samples, findings, and a verdict per check (pass, pass with findings, fail).
- A finding that changes a published number leads to a corrected release, logged in the changelog with the auditor credited.
- A failed check suspends the edition's leaderboard until the external committee accepts a fix.

## 5. Independence and cost

The auditor is chosen by the external committee (by the benchmark team until the external committee is seated, with the choice published). Any payment or research collaboration with the auditing group is disclosed in the yearly cost report, and the auditor's conclusions are published whatever they are.
