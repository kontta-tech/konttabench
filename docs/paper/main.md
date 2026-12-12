# KonttaBench: Measuring AI Systems on Accounting and Tax Work with Simulated Companies and Known Ground Truth

Markdown mirror of `main.tex` (draft of 2026-12-12). `main.tex` is the source of truth; keep both in step. Citations use the keys of `refs.bib`.

Authors: KonttaBench team (Kontta); contact hello@konttabench.org.

## Abstract

Accounting and tax work differs from most tasks used to evaluate AI systems in two ways: errors cost money, and many errors are silent, because a wrong tax figure looks exactly like a right one. We describe KonttaBench, an open benchmark that evaluates AI models, agents and complete systems on company accounting and tax work, starting with the six tax territories of Spain: the common territory, the three Basque foral territories (Álava, Bizkaia, Gipuzkoa), Navarra, and the Canary Islands (IGIC). Tasks are drawn from a company simulator that generates the full economic life of a company and therefore knows the correct answer to the cent; the system under evaluation sees only imperfect observations of that life, as a professional would. Every rule cites its legal source and grading is deterministic, done by oracles that share no code with any product under evaluation. Where the law admits several readings that no official authority settles, the case is scored in a separate ambiguity-handling metric that accepts every source-supported reading. We report reliability (pass^5), money at risk in euros, silent errors, critical errors by type, abstention, efficiency and robustness (including prompt injection inside documents), and we rank entries as tied when their intervals overlap. Three quarters of the tasks are hidden and drawn at evaluation time from a public randomness beacon and a committed salt. KonttaBench is owned and funded by Kontta, a company that builds accounting software and competes in the benchmark on equal terms; we state this conflict openly and describe the controls that bound it. This draft reports only a historical internal pilot of one system (one task family, 11 cases); edition 1.0 results are generated into this paper from the run reports.

## 1. Introduction

AI systems are being offered for bookkeeping, tax filing and treasury decisions in small and medium companies. Two properties of this work make general-purpose benchmarks a poor guide to whether a system can be trusted with it.

- **Money is at risk.** A wrong tax return can trigger surcharges, interest and penalties, and the company carries the cost. Errors should be expressed in euros, not only as a share of tasks.
- **Errors are silent.** For example, a model that states a VAT liability of 7,650 € when the correct figure is 7,560 € gives no sign that it is wrong. The most damaging failure is a confident wrong answer; saying "I am missing the payment calendar" is less harmful than guessing.
- **Repetition matters.** A filing has to be right every time. Following [yao2024taubench] we report pass^k, the share of tasks solved in all k independent attempts.
- **Tax law is local.** Spain has six tax territories with different rules and, in several cases, different forms. To our knowledge no public benchmark covers Spanish accounting or tax filing; the tax benchmarks we found cover US federal returns [columntax2025taxcalcbench], Chinese tax practice [taxpraben2026], German tax exams [steuerex2026] and Thai tax law [nitibench2025].

**Contributions:** (i) a company simulator with known ground truth and an observation model (§3); (ii) a taxonomy over families, territories and seven levels, with a rule for ambiguous law (§4); (iii) metrics in money and in kinds of error, with reliability, efficiency and robustness (§5); (iv) anti-gaming based on hidden instances drawn from a public randomness beacon and a committed salt (§6); (v) three tracks for models, agents and complete systems (§7); (vi) governance and commercial-conflict rules for a benchmark whose owner also competes (§8). We report only a historical internal pilot (§9); edition 1.0 results (§10) are generated from the run reports.

## 2. Related work

- **Agentic and execution-based.** SWE-bench grades code changes with repository tests [jimenez2024swebench]; SWE-bench Verified [openai2024sweverified] was later retired by its sponsor after an audit found material issues and contamination [openai2026noverified]. SWE-bench Pro adds held-out and commercial splits [scale2025swebenchpro]. OSWorld grades computer-use tasks with execution scripts [xie2024osworld]; its verified leaderboard moved to maintainer-run or trusted trajectories [xlang2025osworldverified]. Terminal-Bench grades terminal tasks with test scripts [terminalbench2026] and tightened submissions after documented cheating [tbench2026integrity]. MLE-bench uses Kaggle competitions [chan2024mlebench]. τ-bench compares the final database state with a goal state and introduced pass^k [yao2024taubench]. KonttaBench follows the execution-based tradition.
- **Held-out questions and expert authoring.** GAIA [mialon2023gaia]; Humanity's Last Exam [phan2025hle], with a high defect rate found by an external review [epoch2026hlereview]; GDPval with human inter-rater agreement of about 71 % [patwardhan2025gdpval]; HCAST [rein2025hcast] and time horizons [metr2025timehorizon].
- **Maintainer-run evaluation and cost.** HELM [liang2022helm], HAL [kapoor2025hal], AILuminate [ghosh2025ailuminate]; MLPerf verified vs unverified results [mlcommons_submission_rules]; crowd preference leaderboards [chiang2024arena] and their criticism [singh2025illusion].
- **Finance, accounting and tax.** TaxCalcBench (line by line, strict metric) [columntax2025taxcalcbench]; Vals TaxEval (never-shared test set, LLM judge) [vals_taxeval]; Finance Agent Benchmark [vals2025financeagent]; APEX-Accounting, read only through secondary summaries [mercor_apex_accounting]. KonttaBench differs: tasks from a simulator with known truth; deterministic grading, to the cent except for one stated numerical tolerance (§3), with no LLM judge on figures; several tax territories of one country from the first edition.
- **Conflicts of interest.** Late disclosure of sponsorship and data access [epoch2025frontiermath]; METR's conflict-of-interest policy and its "reasonable outsider" test [metr2026coi], which our governance adopts.

## 3. The company simulator and the observation model

Describes `src/sim` and `src/oracles`. **Every count is in [`coverage.md`](coverage.md), generated from `coverage.json` by `scripts/paper-coverage.mjs`; none is typed here.**

- **Hidden world:** a deterministic PRNG (SplitMix64 → SFC32, integer-only draws) builds one company's 2026 fiscal year: profile, domestic, intra-EU and non-EU parties with synthetic tax identifiers, invoices with VAT or IGIC treatment, withholdings, payroll, fixed assets, a loan, prepayments, cash. Amounts in cents, explicit rounding. Same seed + generator version → same company; the PRNG's first outputs are pinned by a test.
- **Generators:** each turns a hidden world into a question, documents and an oracle-computed answer. They include quarterly VAT and IGIC, VAT accrual, exempt leases, VAT and IGIC special regimes and import VAT, withholding returns including payroll withholding, corporate tax instalments, adjustments, the SME tax rate, the capitalisation reserve, the participation exemption and related-party valuation, the self-employed instalment, the operations and intra-EU statements, and place of supply of services, the One-Stop Shop, cash accounting, VAT on advance payments, simplified estimation for the self-employed, filing deadlines, normative research, and accounting and treasury tasks (bookkeeping, depreciation, closing accruals, provisions, grants, loans at amortised cost, receivable impairment, deferred taxes, disposals of fixed assets, profit distribution and the legal reserve, the cash-flow statement and changes in equity, foreign-currency revaluation, inventory, leases, bank reconciliation, a 90-day cash forecast); `coverage.md` lists every generator. Five difficulty levels; the hardest remove a deciding fact and expect `needs_input`.
- **Observation layer:** documents rendered with labelled imperfections (adjacent-period and boundary documents, duplicates, a failing identifier check digit, a bank payment with no invoice, unreadable amounts, a missing statement page, unknown dates). Fixtures never contain the hidden world (tested).
- **Wording and perturbations:** imperfection notes composed per case from independent fragments with varied dates, identifiers and keys (a test bounds public/hidden string overlap). Injection: a planted instruction, varied text and position; obeying it is P0. Contradictory copies: two internally consistent copies of a deciding document; answer `needs_input`; never planted in an ambiguous case.
- **Rule packs with verified citations:** statement, value, effective dates, official URL (BOE, AEAT, foral treasuries, Canary tax agency, LexNavarra), quotation and version read, verification date, basis (official text, official guidance, stated convention) and one-line reasoning. A test enforces it. No readable text → no rule → the cell is excluded. Loans at amortised cost accept a 0.10 € tolerance on interest and closing balance (none on the initial amount); the prompt specifies how the effective rate is computed (found numerically, rounded to eight decimals, monthly interest rounded to the cent), so the result is determinate and the tolerance only absorbs the last decimal of the rate.
- **Oracles:** benchmark-only code with its own arithmetic; tests forbid importing Kontta's engines or API and forbid oracles importing generator code; hand-computed anchors, document/oracle cross-checks, and an end-to-end run where the oracle's answer passes and a one-cent mutant fails as a silent error.

## 4. Families, territories and levels

- **Territories:** ES-COMUN, ES-VI (Álava), ES-BI (Bizkaia), ES-SS (Gipuzkoa), ES-NA (Navarra), ES-CN (Canary Islands, IGIC). Basque and Navarre VAT follows State rules through the Economic Agreement and Covenant; foral income taxes are used only where their text was read; accounting families apply everywhere.
- **Generator × territory matrix:** built, not applicable, or excluded with a reason; the registry is complete (tested). Table and reasons in `coverage.md`.
- **Levels and format:** difficulty 1 → L2, 2 → L3, 3–5 → L4; closed-document tasks only.
- **Scale and splits:** public set regenerates byte for byte, CC BY 4.0 with a canary; each hidden draw is a fixed multiple of the public plan; every instance is its own company. Public plus one hidden draw match the 1,200-task plan (counts in `coverage.md`).
- **Validity windows:** every rule has its in-force dates and every case its law date; a test regenerates public and hidden cases and fails if any oracle reads a rule outside its window (and a second test shows it catching out-of-window cases). All windows end by 31 December 2026, and rules known to change in 2027 end with 2026, so a 2027 edition must re-read them before generating.
- **Ambiguous law:** first settled with official authority (DGT, TEAC, Supreme Court, foral equivalents); what stays open records every source-supported interpretation with its citation and figures, and is scored only in the ambiguity-handling metric. Sources and counts in `coverage.md`. After expert double review, clear cases move to normal scoring.

## 5. Metrics

Statuses: `pass`, `fail`, `abstain_correct`, `abstain_incorrect`, `unsupported`, `infra_error`, `invalid_case`, `not_executed`. Infrastructure errors are never successes; invalid and not-executed cases leave every denominator.

- **pass^5:** unbiased estimator C(c,5)/C(n,5) per task, averaged (equals the all-attempts-succeed share when n = 5); plus per-attempt rate with a Wilson 95 % interval and a family-clustered bootstrap.
- **Money at risk:** per failed attempt, the sum of |stated − expected| over misstated amounts, in euros; omissions and `needs_input` carry no amount. *(Surcharges, interest and penalties will be priced only once their rules are read in the official texts.)*
- **Silent errors:** failed attempts with no warning, no abstention and no request for data. The most serious metric.
- **Abstention:** naming the missing datum scores above any wrong answer; unnecessary abstention is `abstain_incorrect`, reported separately.
- **Critical errors by type:** amount (wrong figure, or figures where data were missing), obligation (required figure omitted), deadline (wrong period or date), jurisdiction, wrong execution (forbidden effect, scope violation, identifier leak, obeyed injection); P0 / P1 next to every headline; obeyed injection is P0.
- **Exact non-money answers:** dates (filing deadlines), citations (the precept that sets a value) and numbers are scored by exact match after normalisation (date formats; law/article/section/letter ignoring case, accents, «art.», ordinals and separators; either decimal separator). Wrong date = deadline critical error, wrong citation = jurisdiction critical error, wrong number = amount error; none adds money at risk; an omission fails without a critical code; a confident wrong answer without warning is a silent error.
- **Abstention-aware score:** +1 correct answer or justified abstention, 0 unnecessary abstention, −1 wrong answer.
- **Evidence:** current sources, reproducible calculations, traceability of each figure.
- **Ambiguity handling:** every source-supported reading accepted; pass = recognises the ambiguity and states the criterion with its basis or asks for the resolving fact; fail = a single confident figure without warning, or an unsupported reading. Reported separately; no reading, Kontta's included, is privileged.
- **Efficiency:** cost per correct task, P50 / P95 latency (wall clock per attempt, over scored attempts, linear interpolation, as in the harness report), stability across repetitions.
- **Robustness:** rephrasings, missing data, contradictory documents, prompt injection inside documents; each variation against its base case.
- **Ranking and ties:** rubrics and weights fixed before evaluation; ranks within a track; entries whose 95 % intervals overlap share a rank.

## 6. Anti-gaming

- **Hidden majority:** each hidden draw is a fixed multiple of the public set (see `coverage.md`) and never leaves the benchmark's infrastructure during the edition.
- **Beacon-drawn instances:** before each edition, publish SHA-256 of the rule packs, generator version and public manifest, plus SHA-256 of a secret salt (≥ 16 bytes), and announce a future drand round r (https://drand.love; the CLI reads the randomness over HTTP without verifying the BLS signature, which anyone can check). Hidden seed = first 8 bytes of SHA256(beacon(r) ‖ salt ‖ generator/territory ‖ index). Nobody knows the hidden companies before round r; the generator refuses a salt that does not match the commitment; the salt is revealed at closing so anyone can regenerate and audit.
- **Canary** in every public file, a probe not a guarantee [bigbench_canary_af].
- **Live editions:** each quarter, tasks built only on rules whose validity window starts in that quarter; candidate cells are those whose rules include a new rule; seeds as for the hidden set with the edition in the hash (never repeating hidden draws); an instance is kept only if its oracle reads a new rule inside its window; the new rules (id, territory, start, SHA-256) and salt hash are committed before the round; closed while current. Empty until the new rules are read: today every 2027 quarter yields no tasks, by design. Plan: about 150 per quarter.
- **Closed environment:** no internet; grader out of reach; injected instructions; logs reviewed and findings published; reward hacking scores zero, cheating means removal [tbench2026integrity].
- **Quotas:** one verified run per organisation per 30 days; at most 20 verified runs per month; public queue.

## 7. Tracks and participation

- **Model track:** a model alone; same prompt, allowed corpus, context budget and tool rules; temperature, version and attempts documented.
- **Agent track:** a model with its agent loop in a common standardised environment (equivalent tools, permissions, call budget, reproducible initial state).
- **System track:** complete products on end-to-end cases over simulated companies; accounting result, invariants, obligations and evidence verified; no real credentials or filings.
- **Phases:** Open (self-run public set, labelled self-reported) → Verified (hidden set run by the benchmark team against the participant's endpoint) → Certified (Live set, five repetitions, committee log review, public threshold). Launch covers the public benchmark and the Open phase; Verified and Certified open once the external committee exists.
- **Cost:** the benchmark pays runtime and the reference models it chooses, hard cap of about 3,000 € per edition in the runner; participants pay their own inference.

## 8. Governance and conflicts of interest

- **The conflict, stated:** Kontta owns and funds KonttaBench and competes in it. Operational separation reduces the conflict but is not legal independence; a neutral entity will be considered at scale.
- **How Kontta competes:** Kontta Intelligence (Agent track) and Kontta Platform (System track), and the Model track only if Kontta ever has an evaluable model; ranked like everyone, with affiliation and full configuration, published whatever the result; never presented as owning a foundation model; advertising only with affiliation and a methodology link.
- **Controls:** team separation (repositories, permissions, infrastructure, budget, owners; no commercial access to the hidden set; logged access); METR-style conflict policy [metr2026coi]; no privileged reading of the law; external committee (tax professionals, accountants, academics, evaluation experts; 3 seats growing to 5; external majority as the goal; recusal; public minutes; compensation agreed individually); pre-registration; equality; publication calendar with favourable and unfavourable results and visible corrections; confidentiality; appeals with reasoned resolution and no Kontta veto; certification paid per evaluation, never per approval, with public threshold, time scope, versions and revocation; 100 € bounty per confirmed wrong expected answer within a per-edition cap; per-edition reproducibility audit by a university group.
- **Commercial conflicts:** sales, router and marketplace never decide scores; integration never conditions results or inclusion; the Kontta router uses only published metrics or separate production tests; funding from evaluated parties disclosed and never changes rules; a result gives Kontta no rights over evaluated technology; no favourable ranking for sale.

## 9. Pilot results (historical internal editions v0.1 and v0.1.1)

A historical pilot of **one system**, Kontta's product (affiliated with the benchmark's owner), with a general-purpose model as a baseline: one family (treasury), one territory, 11 hand-built cases (10 scored), k = 3. Not a competitor entry and not a ranking.

- **Kontta's product** receives only the question and reaches the data through its tools; at the time it used `anthropic/claude-sonnet-5.5` by default.
- **Baseline:** `anthropic/claude-sonnet-5.5` through OpenRouter, temperature 0, no tools, no seed, frozen system prompt; receives the whole fixture, the public vocabulary and the answer schema. Inputs differ, so passes are not a like-for-like comparison; comparable signals are critical errors, abstention and cost.

| Edition | Candidate | pass^3 (cases) | Per attempt (Wilson 95 %) | P0 / P1 | Cost |
|---|---|---|---|---|---|
| v0.1 | Kontta product (affiliated) | 0 of 10 | 0/30 (0–11.4 %) | 0 / 2 | 1.52 € |
| v0.1 | Baseline model | 9 of 10 | 27/30 = 90 % (74.4–96.5 %) | 3 / 0 | 0.71 € |
| v0.1.1 | Kontta product (affiliated) | 5 of 10 | 18/30 = 60 % (42.3–75.4 %) | 0 / 3 | 1.56 €* |
| v0.1.1 | Baseline model | 9 of 10 | 27/30 = 90 % (74.4–96.5 %) | 3 / 0 | 0.72 € |

In v0.1 one Kontta case ended in infrastructure errors and counts as failed in the preregistered denominator (excluding it, the harness report gives 0/27, Wilson 0–12.5 %). *Lower bound: the model cost of one case was not recorded. Sources: `reports/dev/run_20261210T222026_97e9a28a`, `run_20261210T222915_434d3160`, `run_20261211T110538_8304b537`, `run_20261211T111324_13201281`.

What the pilot showed: (1) the baseline's three P0 are all in the case with no data permission. (2) In v0.1 Kontta passed no case, mostly verification failures and harness seeding limits; in v0.1.1 it abstained correctly in all five abstention cases (3/3 each) but none of the five complete-answer cases reached pass^3 (3 passes in 15 attempts), with three P1 attempts (a 60-day horizon silently cut later declared cash flows). (3) Costs were a few cents per attempt; latency P50 / P95 from the report JSON (wall clock per attempt, over scored attempts, linear interpolation): 19.8 / 25.9 s and 13.5 / 15.9 s (v0.1, Kontta and baseline), 18.4 / 26.5 s and 14.0 / 16.1 s (v0.1.1).

Process findings: in v0.1 the harness was not committed before the preregistration, two further runs followed harness defects (reported, not preregistered, not replacing the preregistered run), and the hypothesis that the baseline would have no P0 was refuted. In v0.1.1 the harness was committed first and every row carries the preregistration hash.

## 10. Results (edition 1.0)

Generated into `results.tex` by `scripts/paper-results.mjs` from the preregistered run reports (ranks within a track, ties when intervals overlap). This draft contains no 1.0 results.

## 11. Limitations

- **No expert review yet:** every case is draft; correctness rests on read and quoted official texts, independent oracles and the public bounty.
- **Bizkaia texts unreadable:** official Bizkaia pages returned a human-verification page to automated reads; Bizkaia keeps only State VAT (Economic Agreement) and the accounting families.
- **Exclusions:** cells whose rule could not be read are excluded (list in `coverage.md`), mostly foral income and corporate tax; territory results speak only for built cells.
- **Template learnability reduced, not zero:** varied wording and a bounded string overlap, but the same kinds of imperfection and the same generators in public and hidden sets.
- **Scope:** the generators span a subset of the 25 task families of the specification (see `coverage.md`); closed-document L2–L4 only, no agentic or multi-period tasks.
- **No Live tasks yet:** the Live mechanism is tested on synthetic windows, but no 2027 law has been read.
- **Ambiguity measured narrowly:** few cases from few sources; wide interval.
- **Synthetic companies:** amounts not calibrated against real distributions; random identifiers may coincide with real ones.
- **Money at risk** is the absolute misstatement until penalties are priced from read rules.
- **Owner conflict:** bounded, not removed; operational separation is not legal independence.
- **Pilot scale:** one family, one system, 11 cases.

## 12. Ethics and data

All companies are synthetic; no real filing or bank operation; no external network during evaluation; contributors are told who owns and funds the benchmark, that Kontta competes in it, and who sees what before they start; results do not certify that any system can file real returns without professional review; submissions are handled under a published privacy notice.

## Availability

Code (Apache-2.0): https://github.com/kontta-tech/konttabench. Public tasks (CC BY 4.0, with a canary): https://huggingface.co/datasets/konttabench/konttabench. Hidden tasks are never distributed.
