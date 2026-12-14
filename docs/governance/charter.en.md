# KonttaBench Charter

Version 1.0 (2026-12-12). Changes follow §12 and are logged with a version number.

## 1. Purpose

KonttaBench measures how well AI systems do real accounting and tax work for companies, and how much money their errors would put at risk. It starts with the six tax territories of Spain (common territory, Álava, Bizkaia, Gipuzkoa, Navarra, Canary Islands) and grows by jurisdiction packs.

## 2. Who owns it, who funds it, and the conflict of interest

KonttaBench is a project of Kontta (kontta.tech), which created it, funds it and owns it. Kontta builds accounting and tax software. **This is a conflict of interest, and we acknowledge it publicly.** The operational separation described in this charter reduces the conflict; it is not legal independence. Moving KonttaBench to a neutral entity will be considered when the project reaches a scale that justifies it.

**Kontta competes, transparently and on equal terms.** Kontta's entries are ranked like everyone else's, show their affiliation and their full configuration (versions, model providers, tools), and are published whatever the result, including when other systems beat them. Kontta is never presented as having its own foundation model when its entry is a system built on third-party models. Winning is not a condition of KonttaBench's success: if a competitor beats Kontta's system, the answer is to improve the system, not to change the rules.

Kontta may cite KonttaBench results in its advertising only with the affiliation shown and a link to the methodology.

## 3. Principles

1. **Known truth, cited law.** Tasks come from simulated companies whose economic life is known to the cent. Every rule used to derive an expected answer cites its legal source (law, article, official form instructions) and the reasoning. Grading is deterministic wherever the answer is determined; no AI decides whether a figure is right.
2. **Ambiguity is measured, not hidden.** Where the law admits more than one reading, the case is first settled with official authority: binding rulings of the Dirección General de Tributos (consultas vinculantes), TEAC doctrine, Supreme Court case law, or their foral equivalents. If one settles it, the case cites it and is scored normally. Cases that stay ambiguous are scored in a separate **ambiguity-handling** metric, not mixed into main accuracy: every reading supported by a cited source is accepted; a system passes if it recognises the ambiguity and either states the criterion it applied with its basis or asks for the fact that resolves it; it fails if it gives a single confident figure without warning, or a reading no source supports. No reading, Kontta's included, is privileged. When expert reviewers join, cases with a clear answer after double human review and independent adjudication move to normal scoring.
3. **Anyone can challenge an answer.** Every expected answer is derived from cited law and an independent oracle, and anyone can challenge it. Each confirmed claim is fixed in a new version of the task, logged publicly and credited; edition 1.0 offers no monetary rewards (`bounty-rules.md`).
4. **Equality.** The same limits, budgets, tools and rules apply to every participant in a track. Configurations and affiliations are published. The owner has no advantage.
5. **Money never buys position.** No sponsor, credit provider, partner or customer, and no commercial interest of Kontta, can see the hidden set, influence a score or a ranking, or buy a listing, a methodology change or a result (§9 and `funding-transparency.md`).
6. **Errors are expressed in money and in kind.** Results report money at risk, silent errors and critical errors by type next to accuracy, with intervals; small differences are not presented as superiority.

## 4. Tracks

Each track compares only equivalent participants.

| Track | What is evaluated | Conditions | Kontta's entry |
|---|---|---|---|
| **Model** | A model alone | Same prompt, allowed corpus, context budget and tool rules; temperature, version and number of attempts documented | Only if Kontta has an evaluable model of its own |
| **Agent** | A model with its agent loop | Common standardised environment, equivalent tools, permissions, call budget and reproducible initial state | Kontta Intelligence |
| **System** | A complete product on end-to-end cases | Simulated companies; checks the accounting result, invariants, obligations and evidence; no real credentials and no real filings | Kontta Platform |

## 5. Bodies

| Body | Composition | Powers |
|---|---|---|
| **External committee** (scientific council) | Tax professionals, accountants, academics and evaluation experts; 3 seats at the start, growing to 5; an external majority is the goal and, while Kontta holds no seat, all members are external. Open call for nominations; members are listed once they accept (`council-rules.md`) | Approves methodology and editions; reviews conflicts; decides appeals; grants Certification; publishes minutes |
| **Benchmark team** | Kontta staff assigned to KonttaBench | Builds and runs the benchmark, the simulator, the oracles and the site |
| **Reproducibility auditor** | A university group per edition (`reproducibility-audit.md`) | Re-runs and checks a sample of each edition |
| **Jurisdiction partners** | One organisation per country pack (`jurisdiction-pack-spec.md`) | Rule sources, local reviewers, outreach |

## 6. Governance controls

1. **Team separation.** The benchmark team and Kontta's product teams are separated in repositories, permissions, infrastructure, budget and owners. People who build Kontta's entries do not write, review or grade tasks. Nobody in sales, the router, the marketplace or any commercial role has access to the hidden set (holdout), and access to hidden material is logged.
2. **Pre-registration.** Before results are produced, each edition publishes its protocol, metrics and weights, cut-off date, acceptance criteria, sample sizes and exclusion criteria, with SHA-256 commitments to the rules, code, generator version and public set, a commitment to a secret salt, and the public randomness beacon round from which hidden instances are drawn. Anything not preregistered is labelled exploratory.
3. **Equality.** Same limits for everyone in a track; configuration and affiliation of every entry published (§3.4).
4. **Publication calendar.** Results are published on a calendar announced before each edition, favourable and unfavourable alike. Every version is kept, and corrections are visible in a public changelog.
5. **Confidentiality.** Private information of participants (endpoints, credentials, unpublished results, logs) never reaches Kontta's sales or commercial teams.
6. **Appeals.** Any participant can appeal a score, a disqualification or a correction. The appeal receives a reasoned written resolution and, where relevant, a documented re-evaluation. Kontta has no veto over results or over appeal decisions.
7. **Certification.** Certification is paid per evaluation, never per approval: the fee is the same whatever the outcome. It has a public threshold, a time scope and the versions it covers, and it can be revoked (`verified-mark.md`). The charging is separate from the certification decision, which the external committee takes.

## 7. Phases and launch

- **Open:** anyone runs the public set and submits the results file; results are labelled self-reported.
- **Verified:** the hidden set, run by the benchmark team against the participant's endpoint.
- **Certified:** the quarter's Live set, five repetitions, external-committee review of the execution logs.

**Launch covers the public benchmark and the Open phase, without waiting for the external committee. The Verified and Certified phases open once the external committee exists.** Until the external committee exists, the benchmark team decides under the published rules, and every such decision is logged publicly with the rule, law or argument it rests on. Committee seats stay open and invitations go out; the committee takes over these decisions when it is constituted and can review those already taken.

## 8. Participation and cost

One way to participate, under the published participation terms. Participants pay their own inference; KonttaBench pays the runtime and the reference models it chooses to measure. Quotas: one verified run per organisation per 30 days, at most 20 verified runs per month, public queue.

## 9. Commercial conflict policy

1. Sales, the Kontta router and the marketplace never decide or influence scores.
2. Integration offers never condition results, and inclusion in the benchmark is never conditioned on an integration with Kontta.
3. The Kontta router may use only published KonttaBench metrics or separate production tests, never private benchmark data.
4. Funding from an evaluated party is disclosed and never changes the rules.
5. A KonttaBench result gives Kontta no rights over the evaluated technology; using it in Kontta's product needs a licence from its owner.
6. No favourable ranking is for sale, in any form.

## 10. Money and services

Funding, credits and sponsorships follow `funding-transparency.md`. KonttaBench may sell services around the benchmark (private evaluations, Certification, continuous testing, audits of custom models, a metrics API, evaluation-tool licences). Basic public results stay open to everyone, and charging is always separate from any score or certification decision.

## 11. Licences

Code: Apache-2.0. Public tasks: CC BY 4.0 with a canary string. Hidden tasks are never distributed.

## 12. Changes to this charter

Proposed in writing, published for 30 days for comment, and logged with a version number. Once the external committee has at least three members, a change also needs its majority. No change can let money, sponsorship or Kontta's interest affect a score or a ranking, or give Kontta a veto over results.

## 13. Contact

hello@konttabench.org · submissions@konttabench.org
