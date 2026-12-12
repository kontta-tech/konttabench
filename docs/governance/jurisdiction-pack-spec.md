# KonttaBench Jurisdiction Pack Specification

Version 1.0 (2026-12-12). How a country (or a territory with its own tax rules) is added to KonttaBench.

## 1. What a jurisdiction pack is

A jurisdiction pack plugs into the shared company simulator. The simulator generates companies and economic events; the pack supplies everything that depends on the law of one jurisdiction. Packs in the EU share a common EU VAT layer (intra-EU supplies and acquisitions, the One-Stop Shop, place-of-supply rules), so that cross-border operations are consistent between packs.

## 2. Contents

| Part | What it contains | Acceptance |
|---|---|---|
| **Rules** | Every rule used to derive an expected answer, as data or code, each with: the legal source (law, article, official form instructions), the period it is in force, and the reasoning from source to rule. Anything not provable from an official source is excluded | Every rule has a source reference that resolves to an official publication; a test fails if a rule lacks one |
| **Oracle** | Independent reference implementation that derives expected bookkeeping, returns and payment calendars from the hidden ledger. Integer minor units (cents) or exact decimals; rounding as the law prescribes, per box | Shares no code with any product under evaluation (automated import test); golden cases from official worked examples where they exist; designed wrong answers (mutants: one cent, one period, one wrong rate) must fail |
| **Forms** | The returns in scope, box by box, with the mapping from oracle output to each box, and the filing calendar | Every box in scope has a mapping and a test; forms with the same number in another jurisdiction are never assumed equal |
| **Profiles** | Legal forms, regimes, thresholds, typical sectors and event distributions plausible for the jurisdiction | Profile invariants pass; implausible combinations rejected by the generator |
| **Observation renderers** | Local document formats (invoices, bank statements, notices from the tax authority) | Rendered documents parse; defects labelled |
| **Families** | The task families of the pack and their levels, mapped to the common taxonomy | Families are split between the public and hidden sets, each family entirely in one split; the pack has families in both |
| **Ambiguity sources** | For each family, the official authorities used to settle ambiguity (binding rulings, administrative tribunal doctrine, supreme court case law, or local equivalents); cases that stay ambiguous go to the ambiguity-handling metric with every source-supported reading listed | Every ambiguous case lists its accepted readings, each with a source |
| **Money-at-risk rules** | Surcharges, interest and penalties under the jurisdiction's general tax law, with stated assumptions | Assumptions published in the edition preregistration |
| **Partner organisation** | One local organisation (professional body, university or research centre) that agrees to support the pack | Signed partner agreement (see the partner proposal) |
| **Local reviewers** | Two reviewers from the jurisdiction, nominated through the partner, who check the rule sources and a sample of tasks before the pack's first edition | Two signed review records; conflicts declared |

## 3. Process

1. **Proposal.** A partner organisation or the benchmark team propose the pack: scope (taxes, forms, regimes), sources, partner, reviewers.
2. **Scope approval.** The external committee approves the scope.
3. **Build.** Rules with sources, oracle, forms, profiles, renderers, families.
4. **Review.** The two local reviewers check the rule sources and a sample of tasks; findings are fixed and logged.
5. **Pilot.** A preregistered pilot edition with a public set only; results labelled pilot, no ranking.
6. **Inclusion.** The pack joins a full edition with hidden tasks after the external committee approves it.

## 4. Coverage rules

- A jurisdiction is listed as covered only for the taxes, forms and regimes in its pack's scope, and only with enough tasks per family for the published intervals.
- Unsupported cases must be answered with an explicit limitation in the task design, not guessed.

## 5. Expansion order

1. **Spain**, six territories: common territory, Álava, Bizkaia, Gipuzkoa, Navarra, Canary Islands (IGIC).
2. **Portugal.**
3. **France, Italy, Germany.**
4. **United States**: federal returns plus one state.
5. **Mexico and Latin America.**

The order can change by external-committee decision when a partner organisation and reviewers are ready for a later jurisdiction first.

## 6. Partner revenue

A jurisdiction partner may offer private evaluations in its country based on the pack, with a revenue share agreed in a separate contract. Partner revenue never affects the public ranking, and partners are subject to the sponsor rule in `funding-transparency.md`.
