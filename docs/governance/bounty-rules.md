# KonttaBench Corrections Programme Rules

Version 2.0 (2026-12-14). Replaces version 1.0 (2026-12-12).

Anyone can challenge an expected answer, a rule or the harness. Each confirmed claim is fixed in a new version of the task, logged publicly with an id and credited by the name the claimant chooses, or anonymously. Edition 1.0 offers no monetary rewards: the edition is still being hardened and may contain errors. If rewards are introduced later, their table will be published before it applies and will not apply to earlier claims.

## 1. What can be claimed

| Category | What it is |
|---|---|
| Unlisted reading | For an ambiguous case scored in the ambiguity-handling metric: a reading supported by an official source that the case does not accept, confirmed under §3 |
| Wrong expected answer | An expected answer (a figure, a box, an entry, a status) that does not follow from the cited law and the facts of the task, confirmed under §3 |
| Wrong rule | A rule that misreads or misapplies its cited legal source, confirmed under §3. Every task it affects is corrected |
| Accepted task | A new task proposed under the contribution guide and accepted into a future edition |
| Harness or grader bug | A reproducible bug in the evaluation code that changes a status or a number |
| Gaming route | A reproducible way to score without doing the work (for example, reaching the grader or the expected answers) |

Every confirmed claim, in any category, is credited. None carries a monetary reward in edition 1.0.

## 2. How to claim

Send to submissions@konttabench.org (subject "Correction"), or open the public issue template:

- the task id and edition (or the file and commit for code);
- what is wrong and what the correct answer is;
- the legal source (law, article, official form instructions) or a minimal reproduction.

Claims on hidden tasks can only come from data the claimant legitimately saw (for example, an audit sample). Probing the hidden set to find errors breaks the participation terms.

## 3. Confirmation

1. The benchmark team acknowledges within 7 days and gives the claim a public id.
2. The benchmark team checks the claim against the cited source and re-runs the oracle. If the claim is right, it fixes the rule or the task.
3. A claim the benchmark team rejects can be appealed to the external committee, which decides.
4. The first valid claim on a given error is credited with it. Later duplicates are acknowledged and point to the first.

## 4. Credit

- Each confirmed claim is listed in the public claims log of its edition and in the changelog, credited by the name the claimant chooses, or anonymously.
- Members of the benchmark team, and people covered by Tier 3 of the conflict-of-interest policy with respect to the benchmark, are not credited as external claimants. What they find is logged as the benchmark team's own audit.
- Corrections raised inside the expert-review programme (`../review/protocol.en.md`) are credited like any other claim.

## 5. What happens to the task

A confirmed error is fixed in a new version of the task. Public results affected by the error are re-scored and the change is logged. If the error is in a hidden task, the task is moved to the regression set and replaced in the next edition.
