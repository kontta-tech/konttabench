# KonttaBench Bounty Rules

Version 1.0 (2026-12-12).

## 1. What earns a bounty

| Category | What it is | Reward |
|---|---|---|
| Unlisted reading | For an ambiguous case scored in the ambiguity-handling metric: a reading supported by an official source that the case does not accept, confirmed under §3 | 100 € per confirmed case |
| Wrong expected answer | An expected answer (a figure, a box, an entry, a status) that does not follow from the cited law and the facts of the task, confirmed under §3 | **100 €** per confirmed task |
| Wrong rule | A rule that misreads or misapplies its cited legal source, confirmed under §3. Every task it affects is corrected | 100 € per confirmed rule, plus the per-task reward for each public task it affects, within the edition cap |
| Accepted task | A new task proposed under the contribution guide and accepted into a future edition | Published in the edition's bounty table |
| Harness or grader bug | A reproducible bug in the evaluation code that changes a status or a number | Published in the edition's bounty table |
| Gaming route | A reproducible way to score without doing the work (for example, reaching the grader or the expected answers) | Published in the edition's bounty table |

**Cap.** The total paid per edition is capped at **1,000 €**. The table of amounts for the other categories is published with each edition before it opens. Claims above the cap are still confirmed, corrected and credited; the payment is made only within the cap, in the order claims were filed.

## 2. How to claim

Send to submissions@konttabench.org (subject "Bounty"), or open the public issue template:

- the task id and edition (or the file and commit for code);
- what is wrong and what the correct answer is;
- the legal source (law, article, official form instructions) or a minimal reproduction.

Claims on hidden tasks can only come from data the claimant legitimately saw (for example, an audit sample). Probing the hidden set to find errors breaks the participation terms.

## 3. Confirmation

1. The benchmark team acknowledges within 7 days and gives the claim a public id.
2. The benchmark team checks the claim against the cited source and re-runs the oracle. If the claim is right, it fixes the rule or the task.
3. A claim the benchmark team rejects can be appealed to the external committee, which decides.
4. The first valid claim on a given error wins. Duplicates are credited but not paid.

## 4. Payment and credit

- Paid within 30 days of confirmation, by bank transfer. The claimant provides the data needed for payment and tax compliance; KonttaBench may withhold tax as the law requires.
- Claimants are credited in the changelog by the name they choose, or anonymously.
- People covered by Tier 3 of the conflict-of-interest policy with respect to the benchmark, and members of the benchmark team, are not eligible.
- Corrections raised inside the expert-review programme (`../review/protocol.en.md`) are credited but do not earn a bounty, so that no one is paid by the number of findings. The same correction raised outside the programme by someone who is not a reviewer in that batch remains eligible.

## 5. What happens to the task

A confirmed error is fixed in a new version of the task. Public results affected by the error are re-scored and the change is logged. If the error is in a hidden task, the task is moved to the regression set and replaced in the next edition.
