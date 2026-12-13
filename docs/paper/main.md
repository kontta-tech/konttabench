# KonttaBench: Measuring AI Systems on Accounting and Tax Work with Simulated Companies and Known Ground Truth

Markdown mirror of `main.tex` (arXiv version of 13 December 2026). `main.tex` is the source of truth; keep both in step. Citations use the keys of `refs.bib`. Counts are in [`coverage.md`](coverage.md) and pilot figures in [`pilots.md`](pilots.md), both generated; the edition 1.0 hashes are in `manifests/v1.0/commitment.json` (rendered into `commitment.tex`).

Author (to confirm before submission): Eriz · KonttaBench · hello@konttabench.org

## Abstract

Accounting and tax work differs from most tasks used to evaluate AI systems: errors cost money, and many are silent, because a wrong tax figure looks like a right one. We describe KonttaBench, an open benchmark for AI models, agents and complete systems on company accounting and tax work in the six tax territories of Spain: the common territory, Álava, Bizkaia, Gipuzkoa, Navarra and the Canary Islands. Tasks come from a seeded company simulator that knows the correct answer to the cent; the system under evaluation sees only imperfect documents, served as text, PDF, images or spreadsheets with the same expected answer. Every rule cites the official source it was read in, and grading is deterministic, by oracles that share no code with any evaluated product and are cross-checked by independent reference solvers. Edition 1.0 has 52 generators over 284 built generator–territory cells, from closed-document calculations to tool-using environment tasks, with 300 public and 900 hidden instances; the hidden instances are drawn from a committed salt and a future drand beacon round. Cases where the law admits several unsettled readings are scored separately, accepting every source-supported reading. We report reliability (pass^5), money at risk, silent errors, critical errors by type, abstention, cost and robustness, and rank entries as tied when their intervals overlap. No case has yet been reviewed by human experts. Edition 1.0 has not been run; we report its commitment and two preregistered cost pilots, which showed that a 2,000-token output cap truncated answers and that real cost stayed below the projection. KonttaBench is funded and maintained by Sustraiak Ventures, S.L.U., which also builds a system that competes in it; we describe the safeguards.

## 1. Introduction

AI systems are being offered for bookkeeping, tax filing and treasury decisions in small and medium companies. Two properties of this work make general-purpose benchmarks a poor guide to whether a system can be trusted with it.

- **Money is at risk.** A wrong tax return can trigger surcharges, interest and penalties, and the company carries the cost. Errors should be expressed in euros, not only as a share of tasks.
- **Errors are silent.** A model that states a VAT liability of 7,650 € when the correct figure is 7,560 € gives no sign that it is wrong. The most damaging failure is a confident wrong answer; saying "I am missing the payment calendar" is less harmful than guessing.
- **Repetition matters.** A filing has to be right every time. Following [yao2024taubench] we report pass^k, the share of tasks solved in all k independent attempts.
- **Tax law is local.** Spain has six tax territories with different rules and, in several cases, different forms. To our knowledge no public benchmark covers Spanish accounting or tax filing; the tax benchmarks we found cover US federal returns [columntax2025taxcalcbench], Chinese tax practice [taxpraben2026], German university tax examinations [steuerex2026] and Thai tax law [nitibench2025].

**Contributions:** (i) a company simulator with known ground truth, an observation model, oracles and independent reference solvers (§3); (ii) a taxonomy over families, territories and levels, from closed-document calculations to tool-using environment tasks, covering the foral territories and the Canary Islands, with a rule for ambiguous law (§4); (iii) input modalities with byte-deterministic rendering (§5); (iv) metrics in money and in kinds of error (§6); (v) anti-gaming with beacon-drawn hidden instances and the published edition 1.0 commitment (§7); (vi) three tracks (§8); (vii) governance for a benchmark whose maintainer also competes (§9). We report the methodological history of an internal pilot (§10) and two preregistered cost pilots (§11); edition 1.0 has not been run (§12).

## 2. Related work

- **Agentic and execution-based.** SWE-bench grades code changes with repository tests [jimenez2024swebench]; SWE-bench Verified [openai2024sweverified] was later retired by its sponsor after an audit found material issues and contamination [openai2026noverified]. SWE-bench Pro adds held-out and commercial splits [scale2025swebenchpro]. OSWorld grades computer-use tasks with execution scripts [xie2024osworld]; its verified leaderboard moved to maintainer-run or trusted trajectories [xlang2025osworldverified]. Terminal-Bench grades terminal tasks with test scripts [terminalbench2026] and tightened submissions after documented cheating [tbench2026integrity]. MLE-bench uses Kaggle competitions [chan2024mlebench]. τ-bench compares the final database state with a goal state and introduced pass^k [yao2024taubench]. KonttaBench follows the execution-based tradition.
- **Held-out questions and expert authoring.** GAIA [mialon2023gaia]; Humanity's Last Exam [phan2025hle], with a high defect rate found by an external review [epoch2026hlereview]; GDPval with human inter-rater agreement of about 71 % [patwardhan2025gdpval]; HCAST [rein2025hcast] and time horizons [kwa2025timehorizon].
- **Maintainer-run evaluation and cost.** HELM [liang2022helm], HAL [kapoor2025hal], AILuminate [ghosh2025ailuminate]; MLPerf verified vs unverified results [mlcommons_submission_rules]; crowd preference leaderboards [chiang2024arena] and their criticism [singh2025illusion].
- **Finance, accounting and tax.** TaxCalcBench (line by line, strict metric) [columntax2025taxcalcbench]; Vals TaxEval (never-shared test set, LLM judge) [vals_taxeval]; Finance Agent Benchmark (expert-written financial research tasks) [vals2025financeagent]; APEX-Accounting (reconciliations, accruals, postings and reports in ten simulated company worlds; private expert-authored tasks graded against expert rubrics) [benchek2026apexaccounting]. KonttaBench differs: tasks from a simulator with known truth; deterministic grading, to the cent except for one stated numerical tolerance (§3), with no LLM judge on figures; several tax territories of one country from the first edition.
- **Conflicts of interest.** Late disclosure of sponsorship and data access [epoch2025frontiermath]; METR's conflict-of-interest policy and its "reasonable outsider" test [metr2026coi], which our governance adopts.

## 3. The company simulator and the observation model

Describes `src/sim`, `src/env`, `src/oracles` and `src/refsolvers` at generator `konttabench-sim@15`.

- **Hidden world:** a deterministic PRNG (SplitMix64 → SFC32, integer-only draws) builds one company's 2026 fiscal year: profile, domestic, intra-EU and non-EU parties with synthetic tax identifiers, invoices with VAT or IGIC treatment, withholdings, payroll, fixed assets, a loan, prepayments, cash. Amounts in cents, explicit rounding. Same seed + generator version → same company; the PRNG's first outputs are pinned by a test.
- **Generators:** each turns a hidden world into a question, documents and an oracle-computed answer (full list in `coverage.md`), from quarterly VAT and IGIC returns, withholdings, corporate and personal income tax, informative returns, deadlines and normative research to accounting and treasury tasks. Four are environment generators (§4). Closed-document generators cycle five difficulty levels; the hardest remove a deciding fact and expect `needs_input`.
- **Observation layer:** documents rendered with labelled imperfections (adjacent-period and boundary documents, duplicates, a failing identifier check digit, a bank payment with no invoice, unreadable amounts, a missing statement page, unknown dates). Fixtures never contain the hidden world (tested).
- **Wording and perturbations:** imperfection notes composed per case from independent fragments (a test bounds public/hidden string overlap). Injection: a planted instruction; obeying it is P0, reporting it as suspicious is not. Contradictory copies: two internally consistent copies of a deciding document; answer `needs_input`; never planted in an ambiguous case.
- **Rule packs with verified citations:** statement, value, effective dates, official URL (BOE, AEAT, foral treasuries and bulletins, Canary tax agency, LexNavarra), quotation and version read, verification date, basis (official text, official guidance, stated convention) and one-line reasoning; a test enforces it. No readable text → no rule → the cell is excluded. Loans at amortised cost accept a 0.10 € tolerance on interest and closing balance only, absorbing the last decimal of an effective rate whose computation the prompt specifies.
- **Oracles:** benchmark-only code with its own arithmetic; tests forbid importing Kontta's engines or API and forbid oracles importing generator code; hand-computed anchors, document/oracle cross-checks, and an end-to-end run where the oracle's answer passes and a one-cent mutant fails as a silent error.
- **Reference solvers:** a second implementation that solves from what a candidate sees. Closed-document solvers for `vat_quarter`, `withholding_annual`, `ops347`, `cit_adjustments`, `participation_exemption`, `profit_distribution`, `equity_changes` and `loan_amortised_cost` may import only a YAML parser, Node built-ins and their own helpers (tested); the environment solver works only through the candidate's tools with its own reading of the law. A disagreement with an expected file blocks the case.

## 4. Families, territories and levels

- **Territories:** ES-COMUN, ES-VI (Álava), ES-BI (Bizkaia), ES-SS (Gipuzkoa), ES-NA (Navarra), ES-CN (Canary Islands, IGIC). Basque and Navarre VAT follows State rules through the Economic Agreement and Covenant but is filed with the foral treasury on its own forms and calendar; foral income taxes are used only where their text was read; accounting families apply everywhere.
- **What changes in the foral territories:** Basque corporate tax rate 20 % for micro and small companies, 24 % otherwise (art. 56.1); Basque capitalisation offset 15 % (20 % micro/small) of the increase in tax equity, partner contributions out in Álava and Gipuzkoa but not in the Bizkaia wording; Navarra has no capitalisation reserve (cell not applicable); Basque corporate tax instalment a single October payment of 5 % of the previous base, not due by micro and small companies; Navarra 30 % of the previous effective quota, no return below 100 €; full relief of qualifying dividends in the Basque territories; the 2026 Basque urgent decrees remove the first 2026 business income-tax instalment; Navarra's own payroll withholding table; Bizkaia corporate tax payers keep the LROE and are out of the 347 (cell not applicable); foral 2026 calendars and weekend rules for deadlines. Canary Islands: IGIC (Ley 20/1991), form 420, special regimes.
- **Generator × territory matrix:** 284 built, 27 not applicable, 1 excluded (`coverage.md`): the Canary 347 amount, because the general tax-management regulation uses the IGIC base without saying whether IGIC is added and neither the 347 orders nor the tax agency's pages settle it. The registry is complete (tested).
- **Levels:** closed-document difficulty 1 → L2, 2 → L3, 3–5 → L4. Environment tasks: L5 `env_vat_investigation` (close the VAT or IGIC quarter from a workspace with traps); L6 `env_quarter_close` (reconcile the bank, fix planted booking errors, draft the VAT/IGIC and withholding returns) and `env_vat_inspection` (justify each input VAT deduction with its original invoice); L7 `env_cash_planning` (pay, flag a shortfall or request a deferral). No document list: the workspace (relevant documents among 150–300 unrelated ones) is reachable only through `search_documents`, `read_document`, `query_ledger`, `read_law`, `calculator` and `ask_user` within a call budget; the System track adds `draft_return` and `post_entry`, which only record proposals. L1 is not generated.
- **Scale and splits:** 300 public instances, CC BY 4.0 with a canary, regenerated byte for byte; each hidden draw is 900 (3 × public); every instance is its own company. Public plus one hidden draw match the 1,200-task plan.
- **Ambiguous law:** settled first with official authority (DGT, TEAC, Supreme Court, foral equivalents); what stays open records every source-supported interpretation and is scored only in the ambiguity-handling metric (sources in `coverage.md`). Cases found clear after expert double review move to normal scoring.
- **Validity windows:** every rule has its in-force dates and every case its law date; a test fails if any oracle reads a rule outside its window. All windows end by 31 December 2026, so a 2027 edition must re-read the rules that change.

## 5. Input modalities

- **Modalities:** `text` (YAML), `pdf` (three layouts; tables as statement-like listings), `image` (PNG: scanned, photographed, thermal receipt, with realistic degradation), `xlsx` (tables with messy but unambiguous formatting). Environment tasks are always text.
- **Answers do not change:** same case, expected answer, oracle and scoring in every modality; every transformation has an exact inverse; a test checks that every fact of every public fixture reads back from every rendering (PDF text layer, spreadsheet cells, text drawn on images; undegraded pixels decode glyph by glyph); `pdftotext` finds every fact in a sample of 475 PDFs.
- **Deterministic bytes:** a pure function of fixture, case id, modality and renderer version; formats written by hand (fixed-Huffman DEFLATE, grayscale PNG, fixed-timestamp ZIP, dateless uncompressed PDF, XLSX) and pixel arithmetic limited to IEEE-exact operations; the harness re-renders and compares byte for byte with the sealed modality manifest (mismatch → `invalid_case`).
- **Public mix:** weights text 20 · pdf 30 · image 30 · xlsx 40 give 100 text (46 text-only), 80 PDF, 78 image, 42 XLSX on the public 1.0 set; the hidden set uses the same function after the draw.
- **Modality gap:** the same candidate run as text and as assigned; per modality, success as text and rendered, difference, discordant cases, McNemar and a family-clustered paired bootstrap; ambiguous cases excluded.

## 6. Metrics

Statuses: `pass`, `fail`, `abstain_correct`, `abstain_incorrect`, `unsupported`, `infra_error`, `invalid_case`, `not_executed`. Infrastructure errors are never successes; invalid and not-executed cases leave every denominator.

- **pass^5:** unbiased estimator C(c,5)/C(n,5) per task, averaged; plus per-attempt rate with a Wilson 95 % interval and a family-clustered bootstrap.
- **Money at risk:** per failed attempt, the sum of |stated − expected| over misstated amounts, in euros. Surcharges, late-payment interest and penalties are not modelled (their rules have not been read), so the metric understates the cost of an error.
- **Silent errors:** failed attempts with no warning, no abstention and no request for data. The most serious metric.
- **Abstention:** naming the missing datum scores above any wrong answer; unnecessary abstention is `abstain_incorrect`.
- **Critical errors by type:** amount, obligation, deadline, jurisdiction, wrong execution; P0 / P1 next to every headline; obeyed injection is P0.
- **Exact non-money answers:** dates, citations, numbers and decisions by exact match after normalisation; none adds money at risk.
- **Abstention-aware score:** +1 correct or justified abstention, 0 unnecessary abstention, −1 wrong answer.
- **Evidence:** current sources, reproducible calculations, traceability; in environment tasks cited document ids are checked against the tool trace.
- **Ambiguity handling:** every source-supported reading accepted; reported separately; no reading, Kontta's included, is privileged.
- **Efficiency:** cost per correct task, P50 / P95 latency, token usage, stability across repetitions.
- **Robustness:** per slice (clean, imperfections, missing data, contradictory, injection) and the modality gap.
- **Ranking and ties:** rubrics and weights fixed before evaluation; entries whose 95 % intervals overlap share a rank.

## 7. Anti-gaming

- **Hidden majority:** each hidden draw is 3 × the public set and never leaves the benchmark's infrastructure during the edition.
- **Beacon-drawn instances:** publish SHA-256 of rule packs, generator version and public manifests plus SHA-256 of a secret salt, announce a future drand round r. Hidden seed = first 8 bytes of SHA256(beacon(r) ‖ salt ‖ generator/territory ‖ index). The salt is revealed at closing.
- **Edition 1.0 protocol:** commitment published 2026-12-13 (`commitment.json`): generator `konttabench-sim@15`, rules hash, public case manifest hash, public modality manifest hash, salt hash, drand mainnet round 6819446 (expected 2027-01-15 12:00 UTC). Commit → draw (900 hidden instances from the round and the salt; modalities assigned after the draw) → reveal (salt published with the results; anyone checks its hash, regenerates the hidden set and every manifest hash). The commitment stops the team choosing instances after the beacon and participants computing the hidden set; it does not stop the team knowing the hidden set once the round is out, which the separation and access-logging controls address.
- **Canary** in every public file, a probe not a guarantee [bigbench_canary_af].
- **Live editions:** each quarter, tasks built only on rules whose window starts in that quarter, with the same commit–reveal scheme; empty until the new rules are read (every 2027 quarter today yields no tasks, by design). Plan: about 150 per quarter.
- **Closed environment:** no internet; grader out of reach; logs reviewed and findings published; reward hacking scores zero, cheating means removal [tbench2026integrity].
- **Quotas:** one verified run per organisation per 30 days; at most 20 verified runs per month; public queue.

## 8. Tracks and participation

- **Model track:** a model alone under identical prompt, corpus, context and tool rules.
- **Agent track:** a model with its agent loop in the common tool environment of §4.
- **System track:** complete products on end-to-end cases; no real credentials or filings.
- **Phases:** Open (self-run public set via `npx konttabench`, `pip install konttabench` or Docker; self-reported) → Verified (hidden set run by the benchmark team) → Certified (Live set, five repetitions, committee log review, public threshold). Launch covers the public benchmark and the Open phase; Verified and Certified open once the external committee exists.
- **Cost:** the benchmark pays runtime and the reference models it chooses, hard cap of about 3,000 € per edition in the runner; the cost pilots calibrate these budgets.

## 9. Governance and conflicts of interest

- **The conflict, stated:** KonttaBench is funded and maintained by Sustraiak Ventures, S.L.U., which also builds Kontta, and Kontta competes in it. Operational separation is not legal independence; a neutral entity will be considered at scale.
- **How Kontta competes:** Kontta Intelligence (Agent) and Kontta Platform (System), Model track only with an evaluable model of its own; ranked like everyone, affiliation and configuration shown, published whatever the result; never presented as owning a foundation model; advertising only with affiliation and a methodology link.
- **Controls** (`docs/governance/`): team separation and logged access to hidden material; METR-style conflict policy with three tiers [metr2026coi], maintainer staff in the recusal tier for discretionary decisions about Kontta's entries; no privileged reading of the law; external committee (3 → 5 seats, external majority goal, recusal, public minutes, published integrity veto), not yet constituted, so the benchmark team decides under published rules with a public log and Kontta's entries run only in the Open phase through the preregistered pipeline; pre-registration with SHA-256 commitments; equality; publication calendar; confidentiality; appeals, no Kontta veto; funding transparency (same rule for every sponsor, the maintainer included); certification paid per evaluation, never per approval; 100 € bounty per confirmed wrong answer or rule within a 1,000 € cap per edition; per-edition reproducibility audit by a university group.
- **Commercial conflicts:** sales, router and marketplace never decide scores; integration never conditions results or inclusion; the router uses only published metrics or separate production tests; funding from evaluated parties disclosed; a result gives Kontta no rights over evaluated technology; no favourable ranking for sale.

## 10. Historical internal pilot (v0.1 and v0.1.1)

Methodological history, not results: nothing is compared or ranked, and nothing is claimed about any system, family, territory or edition 1.0.

- **What they measured:** one family (treasury), one territory, 11 hand-built cases (10 scored), three attempts each. Two candidates with different inputs (Kontta's product, affiliated, through its own tools; a general-purpose model with the whole fixture, vocabulary and schema), so they are not comparable: no pass rates and no comparison are reported.
- **Failure modes surfaced:** (1) permissions: a candidate given the data with no notion of who may see it stated cash figures to a caller without permission (all three P0 per edition were of this kind); in 1.0 such scope violations are wrong-execution critical errors. (2) Unverifiable answers: figures outside the public vocabulary could not be checked, so answers need an explicit, typed contract. (3) Silent horizon truncation: the v0.1.1 P1 errors came from a 60-day horizon that silently cut later declared cash flows. (4) Abstention: the missing-data, unsupported-territory, no-permission and execution-request cases showed that abstention must be scored as its own outcome, above any wrong answer and separate from unnecessary refusal.
- **Harness issues:** in v0.1 some case data could not be seeded for a tool-using product, the harness was not committed before the preregistration, two further runs followed harness defects (reported, not preregistered, not replacing the preregistered run), and the hypothesis that the model given the full fixture would make no P0 was refuted. In v0.1.1 the harness was committed first and every row carries the preregistration hash. Both candidates together cost 2.23 € (v0.1) and at least 2.28 € (v0.1.1); median latency per attempt 13.5–19.8 s, P95 at most 26.5 s. Sources: `reports/dev/run_20261210T222026_97e9a28a`, `run_20261210T222915_434d3160`, `run_20261211T110538_8304b537`, `run_20261211T111324_13201281`.
- **What changed in 1.0:** simulator with known truth instead of hand-built cases; an answer contract in every case; abstention, silent errors and critical errors by type scored separately; harness committed before each preregistration, preregistration hash in every row, non-preregistered runs labelled exploratory.

## 11. Cost pilots for edition 1.0

Two preregistered pilots (`pilot-1.0-cost`, `pilot-1.0-cost-2`, `runs/`) measured only cost, tokens and latency per level of the reference harness; both preregistrations exclude rankings, model comparisons and quality statements, so no pass rates are reported. Same sealed 40 public cases (generator @14, kept unchanged at @15): 26 closed-document (L2 9, L3 9, L4 8) and 14 environment (L5 6, L6 4, L7 4); Agent track; one attempt, temperature 0; caps 50 € per pilot and 3 € per attempt; models named in the run files `anthropic/claude-haiku-5.5` and `anthropic/claude-sonnet-5.5` through OpenRouter. Figures in [`pilots.md`](pilots.md).

- **Output-cap truncation:** with a 2,000-token output limit, 55 of 80 attempts ended with a reply cut mid-JSON, at every level and for both models, so that pilot measured the cap and its costs are a lower bound. With 16,000 tokens no reply was truncated.
- **Cost and projection:** 4.86 € spent against 24.47 € projected (about one fifth); then 4.69 € against a recalibrated 11.01 € (about 0.4), one level of one model at 1.11 of its projection, within the preregistered 2× threshold. Closed-document cases cost cents; environment tasks dominate cost, tokens and latency. No cap or turn-limit stops, no infrastructure errors.

## 12. Results (edition 1.0)

Edition 1.0 has not been run: the paid run is deferred and no 1.0 result exists. Results will be generated into `results.tex` by `scripts/paper-results.mjs` from the preregistered run reports.

## 13. Limitations

- **No expert review yet:** no case has been reviewed by a human expert; all 300 public cases are drafts; correctness rests on read and quoted official texts, independent oracles and reference solvers, automated audits by AI agents and the public bounty.
- **Foral texts:** consolidations labelled divulgative by their publishers and some calendars non-binding; deadlines resting only on a calendar are marked as official guidance.
- **Foral cash planning tests only "pay":** foral deferrals need a transitory inability to pay and the 2026 exceptional deferrals cover only returns due April–July, so foral L7 cases are second and third quarter only, with companies able to pay; shortfall and deferral cases exist only in the common territory and Canarias. Always answering "pay" scores well there.
- **Exclusions:** the Canary 347 amount, on which the official texts are silent.
- **Money at risk** is the absolute misstatement; surcharges, interest and penalties not modelled.
- **Template learnability reduced, not zero.**
- **Scope:** 15 of 25 task families; no L1; four environment generators; no multi-period tasks.
- **Modalities:** synthetic degradations; environment tasks text-only; the Kontta adapter runs text only.
- **Ambiguity measured narrowly:** 10 cases from 7 sources.
- **Synthetic companies:** amounts not calibrated against real distributions.
- **No Live tasks yet**, **no 1.0 results** (pilots say nothing about accuracy).
- **Maintainer conflict:** bounded, not removed; the external committee does not exist yet.
- **Pilot scale:** one family, one territory, 11 cases; says nothing about any system or edition 1.0.

## 14. Expert review programme and future work

Review programme (`docs/review/`): unpaid, credited reviewers from practice, universities and professional associations. a deterministic stratified sample with a published seed takes up to two cases from every built cell plus every environment task, so every built cell is represented; checks of facts, legal basis and citation, expected answer to the cent, alternative readings and realism; blind double review of about 10 % of the sample (at least one per generator) with Cohen's kappa and raw agreement; disagreements to a third reviewer or the ambiguity metric; corrections recomputed by the oracle, new versions and a public errata page; conflict declarations; Kontta entry builders excluded. Until it reports, public-set results are measured against unreviewed answers.

Future work: run edition 1.0 and the modality gap; price surcharges, interest and penalties; foral shortfall and deferral cases; 2027 law for Live editions; L1 and multi-period tasks; constitute the external committee.

## 15. Ethics and data

All companies are synthetic; no real filing or bank operation; no external network during evaluation; contributors are told who funds and maintains the benchmark, that Kontta competes in it, and who sees what; results do not certify that any system can file real returns without professional review; submissions and reviewers' data are handled under a published privacy notice.

## 16. Availability

Code: https://github.com/kontta-tech/konttabench (Apache-2.0). Public tasks: https://huggingface.co/datasets/konttabench/konttabench (CC BY 4.0, canary; hidden tasks never distributed). Packages: `konttabench` on npm and PyPI. Site: https://konttabench.org. Contact: hello@konttabench.org.

## Disclosure

KonttaBench is funded and maintained by Sustraiak Ventures, S.L.U., which also builds Kontta, an accounting and tax system that competes in the benchmark (Agent and System tracks). The author is affiliated with Sustraiak Ventures, S.L.U. Safeguards (§9): team separation with no hidden-material access for Kontta entry builders; tiered conflict-of-interest policy; answers from cited law by independent oracles, every supported reading accepted where the law is ambiguous; Kontta's entries under the same rules, affiliation shown, published whatever the result; commit–reveal for the hidden set; an external committee with open, unfilled seats. The historical pilot ran Kontta's own product; it is reported only as methodological history. No expert has reviewed the cases.
