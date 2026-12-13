# KonttaBench expert review protocol

Version 1.0 (2026-12-13). Complements `../governance/conflict-of-interest.md`, `../governance/bounty-rules.md` and `../legal/privacy-notice-submissions.en.md`. Figures come from `coverage.json` (generator `konttabench-sim@15`) and the public 1.0 set.

## 1. Purpose

No KonttaBench case has been reviewed by a human expert yet. All 300 public cases carry `review.status: draft` and `reviewer_count: 0`. Behind them are official texts that were read and quoted, independent oracles and audits done by AI agents. This protocol describes how a sample of those cases goes to tax and accounting professionals (universities, professional associations, practising professionals), how their agreement is measured, and how their corrections become a new version.

Review is voluntary and carries no financial payment. In return, reviewers receive public credit (section 9).

## 2. The sample

**Cell** = a case type (generator) × a territory. KonttaBench 1.0 has 52 generators and 6 territories: 312 cells, of which 284 are built, 27 are not applicable and 1 is excluded (`coverage.md`). Only built cells are sampled.

**Sampling rule (deterministic):**

1. Closed-document cells (levels L2 to L4): up to 2 cases per cell, chosen by ranking the cell's cases by `sha256(seed|case_id)` and taking the first two. That is 261 cells and 263 cases (some cells have a single public case).
2. Environment tasks (levels L5 to L7): all of them. That is 23 cells and 35 tasks (12 at L5, 11 at L6, 12 at L7).
3. Total: **298 of the 300 public cases**, with all 284 built cells represented.

The default seed is `konttabench-review-1.0`. The same seed and the same public set always give the same sample, so anyone can reproduce it (section 10). If the public set changes version, the sample is drawn again and the seed used is published.

**Blind double review subset:** for each generator, 10 % of its sampled cases (rounded up, minimum 1), ranked by `sha256(seed|double|case_id)`. That is **54 cases**, at least one for each of the 52 generators.

**Batches.** A reviewer receives one batch, sized for 1 to 2 hours:

| Batch type | Size | First-review batches | Second-review batches |
|---|---|---|---|
| Closed document (`B`, `D`) | up to 10 cases | 27 | 5 |
| Environment (`E`, `DE`) | up to 4 tasks | 9 | 2 |

In total, 43 batches and 352 case reviews (298 + 54). Batches group adjacent cases of the same generator and territory so each reviewer works in their own field. One person may take more than one batch, but never the second-review batch of a case they already reviewed.

**Priority.** First the 35 environment tasks (the longest work with the most money at stake), then the foral and Canary cells (Álava, Bizkaia, Gipuzkoa, Navarra, Canarias), then the rest.

## 3. What the reviewer checks

For each case the reviewer receives a page with the task statement, the documents, the expected answer and the cited legal basis, and fills in one row of the workbook (`workbook.csv`). Five checks:

| Check | Question | Field |
|---|---|---|
| Facts | Are the documents consistent with each other and with the simulated company's policy? | `facts_ok` |
| Legal basis and citation | Is the cited rule the one that applies in that territory at the case's date of effect? Does the article say what it is credited with? | `legal_basis_ok` |
| Expected answer to the cent | Recomputed from the documents and the rule, does each amount, box, entry or status (`completed` / `needs_input`) match? | `expected_ok` |
| Ambiguity | Is there another defensible reading of the rule or the statement that would give a different result? Which one, and with what source? | `ambiguity` |
| Realism | Is this work found in practice? (1 = not realistic, 5 = routine) | `realism` |

Plus: `modality` (pre-filled; see section 3 bis), `verdict` (agree if facts, legal basis and expected answer are all «yes»; disagree otherwise), `corrected_value` (the value the reviewer proposes and its source), `comment` and `minutes`.

Working rules:

- The reviewer does not need to run any AI system or see any system's results. The kit contains no results.
- If a check cannot be done with what is on the page (for example, a document is missing), the reviewer marks «unsure» and explains; nothing is assumed.
- A disagreement must carry a source (law, article, official form instructions, binding ruling or foral treasury criterion). An opinion without a source is recorded as a comment, not as a correction.

**Input modality (section 3 bis).** Every public case has an assigned input modality (`manifests/v1.0/public.modalities.json`): what an AI system would receive. In the sample: text 99 cases, PDF 79, image 78, spreadsheet (xlsx) 42. The workbook's `modality` column states it and, when it is not text, the batch's `files/<case>/` folder holds the rendered files (PDFs, images or spreadsheets). The reviewer must open them: besides the checks above, they confirm that the content of the files matches the case page (figures, dates, names) and that a document a person reads in that format would be as legible to a professional (for example, no data is missing that the page does show). Discrepancies between file and page are recorded as class C.

**Finding classes** (assigned by the benchmark team when consolidating):

| Class | What it is | Effect |
|---|---|---|
| A | The expected answer or the rule is wrong | Correction and new version |
| B | Another defensible reading with a source | The case moves to the ambiguity metric, which accepts every reading with a cited source |
| C | Citation, wording or fact defect that does not change the answer | Minor correction |
| D | Realism observation | Recorded for future editions |

## 4. Blind double review and agreement

The 54 cases in the subset go to two different people, in different batches (`B`/`E` and `D`/`DE`). During the review:

- they do not communicate about the cases, and neither is told who the other is;
- neither sees the other's workbook;
- the benchmark team does not reveal one's answers to the other until both are closed.

**Agreement measure.** Over the 54 cases, Cohen's kappa (κ) is computed for the `verdict` (agree/disagree) between the two people, and the same for `expected_ok`. Raw agreement (the share of cases with the same verdict) and the 2×2 counts are published too, because when almost every verdict is «agree» kappa can be low even if raw agreement is high. Results are reported with a confidence interval and no hidden threshold.

**Action threshold.** If the verdict κ is below 0.6 (our own criterion, for the external committee to review once it exists), the review is not accepted as is: the checklist instructions are revised, the specific cases are explained to both people, and the affected batches get a third review.

## 5. Resolving disagreements

1. **Between two reviewers.** A third reviewer (from another batch, no conflict) sees only the disputed fields and the sources each one gave, and decides by majority of three.
2. **Between a reviewer and the oracle.** The benchmark team checks the source the reviewer cites and re-runs the oracle, as in the bounty rules (§3). If the source supports the reviewer, it is corrected. If not, the reply cites the opposing source and the reviewer may ask the external committee to decide.
3. **Ambiguous law with no official authority settling it.** The case moves to the ambiguity metric (class B) or leaves main scoring. No reading, Kontta's included, is privileged.
4. **Who does not decide.** People who build Kontta's entries do not review, grade or adjudicate (conflict-of-interest policy §2.3). When the external committee exists it settles appeals; until then the benchmark team decides and publicly logs each decision with the rule or source it rests on.

## 6. From corrections to a new version

1. **Record.** Each A, B or C finding is opened as an entry with a public id: case, what changes, source, who raised it (with consent) and decision.
2. **Correction.** If a rule changes, the rule is corrected together with every case that depends on it. The generator recomputes the expected answer with the oracle (`konttabench generate`); it is never edited by hand.
3. **Version.** `case_version` rises (1.0.0 → 1.0.1 for a citation or wording fix; 1.1.0 when the facts or an expected value change). The public manifest is sealed again and `dataset_version` rises. Results are always reported per data version.
4. **Review status.** `review` is updated in each case: `single_reviewed` with `reviewer_count: 1` when one person agreed; `gold` with `reviewer_count: 2` and `agreement` when two blind reviews coincide (or the third resolves) and no correction is open; unreviewed cases stay `draft`.
5. **Publication.** An errata page and the public changelog list, per version: affected cases, old and new value, source and credit. No correction is made silently, and earlier versions are kept.
6. **Hidden set.** If a confirmed error affects a rule shared with hidden tasks, those are corrected too, without revealing which they are.

## 7. Conflicts of interest

Reviewers are «covered persons» under the conflict-of-interest policy. Before receiving a batch they sign the declaration in Annex A.

| Tier | What is declared | Consequence |
|---|---|---|
| 3 | Employment, contract or paid consulting with Sustraiak Ventures, S.L.U. (Kontta) or with an organisation whose system is evaluated in KonttaBench or with its direct competitor; equity (other than index funds); a close family member there; gifts or hospitality above 100 € in 6 months | Does not review |
| 2 | Employment in the last 24 months with those organisations; research funding or compute credits from them; co-authorship with their staff in the last 24 months | May review; the whole batch also goes to a second reviewer with no conflict |
| 1 | Close friendship with someone at those organisations | Declared if that person contacts them about KonttaBench |

KonttaBench is promoted and funded by Sustraiak Ventures, S.L.U. (brand Kontta), which builds accounting and tax software and competes in the benchmark. This is stated in the first letter and on every review page.

## 8. Data protection

- All cases use synthetic companies and data. Tax ids are random and only syntactically valid. No real data is sent to reviewers or asked of them.
- Reviewers' personal data (name, email, organisation, role, conflict declaration, workbook with their name or pseudonym, and credit consent) is handled by Sustraiak Ventures, S.L.U. (hello@konttabench.org) under the current privacy notice (`../legal/privacy-notice-submissions.en.md`): access, rectification, erasure, objection and withdrawal of consent by writing to hello@konttabench.org (subject «Privacy»). Erasure does not remove corrections already published; the name is replaced by «anonymous reviewer».
- Nobody's data is published without express consent (Annex A).
- The workbook must not contain third parties' personal data. If a comment would need it, it is left out.

## 9. Credit

- **Paper:** name and organisation in the edition's acknowledgements, or «anonymous reviewers» if preferred.
- **Website:** a reviewers page with name, organisation and the batches reviewed (not individual verdicts), or anonymous.
- **Changelog:** each correction is credited to whoever raised it, under the name they choose.
- A signed thank-you letter can be requested.
- Only with consent, which can be withdrawn at any time; the effect on what is already published is explained in Annex A.
- Corrections raised inside the programme are credited but do not earn a monetary bounty (bounty rules), so that nobody is paid, or tempted, by the number of findings. The programme pays no one.

## 10. The review kit

The kit (`scripts/review-kit.ts`) draws the sample and writes, per batch, a CSV workbook, one page per case (HTML and Markdown) with documents, statement, expected answer, citations and fields to fill, and the files a system receives for each case (generated with the CLI `export` command, about 20 seconds). For environment tasks it includes the evidence documents, the ledger and, collapsed, every document in the workspace.

```bash
npm run review-kit -- --out <dir>
# options: --seed <text> --per-cell 2 --batch-size 10 --env-batch-size 4 --double-share 0.1 --lang es|en --delimiter ';' --no-render
```

Without `--out` it writes to `reports/review-kit/` (ignored by git). Output: `sample.csv` (the full sample with batch and second batch), `summary.json`, `index.html` and `batches/<batch>/{workbook.csv,index.html,cases/,files/}` (`--no-render` omits `files/`). Each person receives only their batch folder, never `sample.csv`, to keep the review blind.

## 11. Timeline of a round

1. Letters go out (see `letters.en.md`) and acceptances and conflict declarations are collected.
2. One batch is assigned to each person and their folder is generated.
3. Suggested return time: 4 weeks from sending the batch.
4. Workbooks are consolidated, κ is computed, disagreements are resolved, and errata and credits are published.

---

## Annex A. Reviewer declaration

Full name / organisation and role / contact email (not published).

1. Do you have, or have you had in the last 24 months, employment, a contract, paid consulting, research funding or compute credits with Sustraiak Ventures, S.L.U. (Kontta) or another organisation whose system may be evaluated in KonttaBench? Yes / No. If yes, which and when.
2. Do you hold equity in them (other than index funds) or does a close family member work there? Yes / No.
3. Have you received gifts or hospitality from them above 100 € in the last 6 months? Yes / No.
4. Have you co-authored with their staff in the last 24 months? Yes / No.
5. I declare that I will review with my own judgement and with sources, that I will not share my batch's material, and that I will not use generative AI systems to decide my verdicts.
6. Credit consent (tick one): ☐ Name and organisation in acknowledgements and website · ☐ Name only · ☐ Anonymous. I can withdraw it by writing to hello@konttabench.org; withdrawal does not require editions already published to be redone, but my name will be removed from web pages and from future editions.
7. My data is handled under the KonttaBench privacy notice. ☐ I have read it.

Date and signature.
