# KonttaBench Conflict-of-Interest Policy

Version 1.0 (2026-12-12). Modelled on METR's Conflict of Interest Policy v1.1 (https://metr.org/coi-policy-v1-1.pdf), adapted to a benchmark owned and funded by a company that builds accounting software and also competes in it.

## 1. The test

For every decision, ask: **if this conflict were published in full, would a reasonable outsider trust the result materially less?** If yes, the conflict is handled under this policy. When in doubt, disclose.

## 2. The structural conflict, acknowledged publicly

Kontta owns and funds KonttaBench, builds accounting and tax software with AI, and **competes in KonttaBench**. Operational separation reduces this conflict; it is not legal independence. The conflict is handled by these rules:

1. **Equal treatment of Kontta's entries.** Kontta's entries run under the same limits, budgets, tools and rules as everyone else in their track; they are ranked like everyone else; they show their affiliation and full configuration (versions, model providers, tools); and they are published on the announced calendar whatever the result, including unfavourable ones. Kontta is never presented as having its own foundation model when its entry is built on third-party models.
2. **No privileged reading of the law.** Expected answers come from cited law and an independent oracle. Where the law is ambiguous and no official authority (DGT binding rulings, TEAC, Supreme Court, foral equivalents) settles it, the case is scored in the separate ambiguity-handling metric, which accepts every reading supported by a cited source. **No reading, Kontta's included, is privileged**: a system is never marked wrong for following a supported reading other than the one Kontta's product uses.
3. **Team separation.** The benchmark team and Kontta's product teams are separated in repositories, permissions, infrastructure, budget and owners. People who build Kontta's entries (product, models, prompts, tools, router) do not write, review, grade or adjudicate tasks, and have no access to hidden tasks, hidden expected answers, the edition salt, or unpublished results.
4. **No commercial access.** Nobody in sales, the router, the marketplace or any commercial role has access to the hidden set or to participants' private information (endpoints, credentials, unpublished results, logs).
5. **Logged access.** Every access to hidden material is logged with person, time and purpose; the log is open to the external committee.
6. **No veto.** Kontta has no veto over results, corrections or appeal decisions.
7. **Advertising.** Kontta may cite KonttaBench results only with the affiliation shown and a link to the methodology.

## 3. Commercial conflicts

- Sales, the Kontta router and the marketplace never decide or influence scores.
- Integration offers never condition results; inclusion in the benchmark is never conditioned on an integration with Kontta.
- The Kontta router may use only published KonttaBench metrics or separate production tests, never private benchmark data.
- Funding from an evaluated party is disclosed and never changes the rules.
- A KonttaBench result gives Kontta no rights over the evaluated technology; using it needs a licence from its owner.
- No favourable ranking is for sale.

## 4. Who this policy covers

The benchmark team, external committee members, reproducibility auditors, task authors and reviewers, bounty adjudicators, and jurisdiction partners' reviewers ("covered persons").

## 5. Tiers

| Tier | Examples | What happens |
|---|---|---|
| **Tier 3: recusal** | Employment, contract or paid consulting role with an organisation whose entry is being evaluated, or with a direct competitor of it; equity in such an organisation (other than broad index funds); a close family member employed there; gifts or hospitality from it above 100 € in total in the last 6 months | The person takes no part in any decision, review, grading or adjudication touching that organisation's entries. Disclosed in the edition's conflicts statement |
| **Tier 2: disclosure and independent re-check** | Past employment (last 24 months) with such an organisation; research funding or compute credits from it; co-authorship with its staff in the last 24 months | The person may take part, but the decision or grade is re-checked by an unconflicted person. Disclosed |
| **Tier 1: disclosure if contacted** | Close friendship with someone at such an organisation | Disclosed if that person contacts them about KonttaBench |

Every Kontta employee is Tier 3 for any discretionary decision about Kontta's entries (appeals, disqualification, corrections affecting them, certification). Those decisions belong to the external committee; until it exists, Kontta's entries are evaluated only in the Open phase, by the preregistered automatic pipeline.

## 6. Out of scope for recusal

Running predefined, preregistered evaluation code, building infrastructure, and publishing results already fixed by the protocol are not decisions and need no recusal, as long as the person cannot change the outcome.

## 7. Credits and sponsors

Compute credits or money from a model provider are a Tier 2 conflict for the organisation as a whole and are disclosed (`funding-transparency.md`). They never give the provider access to the hidden set, advance notice of results, or any say over rankings or methodology.

## 8. Process

1. Every covered person files a declaration when they start, within 30 days of any change, and before each edition.
2. Declarations are reviewed by the external committee; a conflict affecting a committee member is reviewed by the other members. Until the committee exists, the benchmark team reviews them under this policy, publishes each declaration and decision with the rule it rests on, and the committee reviews them once it is constituted.
3. Every edition report carries a conflicts statement, including the structural conflict in §2, listing Tier 3 and Tier 2 conflicts and how each was handled.
4. A breach is reported to the external committee and published with the action taken. A breach that may have affected a result leads to a re-check and, if needed, a correction or withdrawal.

## 9. Contributors

Anyone who contributes tasks, reviews or bug reports is told before they start who owns and funds KonttaBench, that Kontta competes in it, who can see which data, and how their contribution will be licensed and credited.
