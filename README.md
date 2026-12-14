<p align="right"><b>English</b> · <a href="README.es.md">Español</a></p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/assets/hero-en-dark.svg">
    <img src=".github/assets/hero-en-light.svg" width="100%" alt="KonttaBench. How often does an AI get a company’s accounts and taxes wrong, and what does the mistake cost? Beside the question, an illustrated VAT return is checked box by box: two boxes match the oracle, the result box says 7,650.00 where the oracle computes 7,560.00, a silent error of 90.00 euros.">
  </picture>
</p>

<p align="center">
  <a href="https://github.com/kontta-tech/konttabench/actions/workflows/test.yml"><img alt="Tests" src="https://github.com/kontta-tech/konttabench/actions/workflows/test.yml/badge.svg?branch=main"></a>
  <a href="https://www.npmjs.com/package/konttabench"><img alt="npm" src="https://img.shields.io/npm/v/konttabench?style=flat-square&label=npm&labelColor=211F1B&color=57534B"></a>
  <a href="https://pypi.org/project/konttabench/"><img alt="PyPI" src="https://img.shields.io/pypi/v/konttabench?style=flat-square&label=PyPI&labelColor=211F1B&color=57534B"></a>
  <a href="https://huggingface.co/datasets/konttabench/konttabench"><img alt="Hugging Face dataset" src="https://img.shields.io/badge/Hugging%20Face-dataset-57534B?style=flat-square&labelColor=211F1B"></a>
  <a href="LICENSE"><img alt="Code licence: Apache-2.0" src="https://img.shields.io/badge/code-Apache--2.0-57534B?style=flat-square&labelColor=211F1B"></a>
  <a href="#licence"><img alt="Data licence: CC BY 4.0" src="https://img.shields.io/badge/data-CC%20BY%204.0-57534B?style=flat-square&labelColor=211F1B"></a>
  <a href="https://konttabench.org"><img alt="konttabench.org" src="https://img.shields.io/badge/site-konttabench.org-0E5F42?style=flat-square&labelColor=211F1B"></a>
</p>

<p align="center">
  <a href="https://konttabench.org">Website</a> ·
  <a href="https://konttabench.org/leaderboard">Leaderboard</a> ·
  <a href="https://konttabench.org/methodology">Methodology</a> ·
  <a href="https://konttabench.org/paper">Paper</a> ·
  <a href="https://konttabench.org/participate">Participate</a>
</p>

**KonttaBench measures AI systems (a model, an agent or a complete product) on the accounting and tax work of a
company, and how much money their errors would put at risk.** Edition v1.0 covers the six tax territories of Spain:
the common territory, Álava, Bizkaia, Gipuzkoa, Navarra and the Canary Islands.

- **Known truth.** A company simulator generates each task and knows the right answer to the cent. The system under
  test sees only imperfect documents, bank lines and ledger, as a professional would.
- **Cited law, deterministic grading.** Every rule behind an expected answer cites its legal source. Independent
  oracles grade the answer; they share no code with any product under evaluation, and no language model grades a figure.
- **Errors in euros.** Results report pass^5, euros at risk, silent errors, critical errors by type, abstention,
  efficiency and robustness, including prompt injection inside documents.
- **Documents as they arrive.** Each case is served as text, PDF, an image or a spreadsheet, with the same expected
  answer. In the public set: 107 text, 87 PDF, 76 image and 30 spreadsheet cases.
- **Hidden majority.** 300 public cases live in this repository. Three quarters of each edition are hidden, drawn at
  evaluation time from a public randomness beacon and a committed salt.

## Quick start

You need Node.js 22.18 or later, or Docker, or Python 3 with either of the two. The commands below were checked
against the published 1.2.0 packages.

<details open>
<summary><b>npm</b>: regenerate, check and run the public set</summary>

```bash
# regenerate the 300 public cases from their published seeds
npx konttabench@1.2.0 generate --split public --out public-set/

# check every case, expected answer and weight against the sealed manifest (SHA-256)
npx konttabench@1.2.0 validate --manifest public-set/manifests/v1.0/public.json

# run a model through OpenRouter: five attempts per case, a hard spending cap, your own key and inference
npx konttabench@1.2.0 run --manifest public-set/manifests/v1.0/public.json --base-dir public-set \
  --model openrouter/<provider/model> --key-file .env --repeat 5 --budget-eur 20 --allow-unregistered --out results/

# summarise the run, by territory (or task_family, level, format, track, slice)
npx konttabench@1.2.0 report --run results/<run_id>.jsonl --format md --by territory
```

`npx konttabench@1.2.0 --help` lists every command, including `score` (grade your own outputs from stdin), `rank`,
`compare`, `gate`, `tools` (the tool schemas of the agent environment, plain or as MCP), `modalities`, `export`
(the rendered PDF, image and spreadsheet files of each case) and `modality-gap` (the same cases as text against their
rendered form).
</details>

<details>
<summary><b>pip</b>: the same CLI from Python</summary>

```bash
pip install konttabench==1.2.0
konttabench --backend npx generate --split public --out public-set/
konttabench --backend npx validate --manifest public-set/manifests/v1.0/public.json
```

The Python package is a thin wrapper, pinned to the same version, that forwards each command to the CLI through
`npx` or Docker. With the default backend (`auto`) it uses Docker whenever `docker` is on your `PATH`, which needs the
image built as below. See [`python/README.md`](python/README.md).
</details>

<details>
<summary><b>Docker</b>: build the image from this repository</summary>

```bash
docker build -f docker/Dockerfile -t konttabench:1.2.0 .
docker run --rm -v "$PWD:/work" -w /work konttabench:1.2.0 validate --manifest /opt/konttabench/manifests/v1.0/public.json
```

Images are not published to a registry. The image holds only public material; the hidden splits are never in it.
</details>

<details>
<summary><b>Library</b>: load and validate a manifest from TypeScript or JavaScript</summary>

```ts
import { loadManifest, validateManifest } from 'konttabench';

// Case paths in a manifest are relative to the package root.
const manifest = loadManifest('node_modules/konttabench/manifests/v1.0/public.json');
const { ok, errors } = validateManifest(manifest, { baseDir: 'node_modules/konttabench' });
```
</details>

> [!NOTE]
> You pay for your own inference. `--budget-eur` is a hard cap, and a paid run needs either a preregistration file
> (`--preregistration`) or an explicit `--allow-unregistered`, which marks the run as exploratory.

## How it works

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/assets/pipeline-en-dark.svg">
    <img src=".github/assets/pipeline-en-light.svg" width="100%" alt="How KonttaBench works, in five steps. One: a seeded company simulator generates a full economic year and knows every cent. Two: its documents, bank lines and ledger become imperfect observations: missing, duplicated, mis-scanned, contradictory, or carrying a prompt injection. Three: the system under test, on the Model, Agent or System track, answers from those observations alone. Four: an independent oracle computes the answer from the cited law, for example the VAT Act; no language model grades a figure. Five: the score reports pass^5, euros at risk, silent errors, critical errors by type, abstention, cost and latency, and robustness.">
  </picture>
</p>

1. **A company is generated.** A deterministic generator builds one company’s fiscal year (parties, invoices, payroll,
   fixed assets, a loan, cash) from a seed. Same seed and generator version, same company, to the cent.
2. **Its paperwork is roughened.** Documents arrive with labelled imperfections: adjacent-period documents, duplicates,
   a failing check digit, a payment with no invoice, an unreadable amount, a missing statement page, and, in some cases,
   an instruction planted inside a document.
3. **The system does the work.** Same task, five times, through its own endpoint. It can answer, or abstain by naming the
   missing fact.
4. **It is graded to the cent.** The oracle computes the expected answer from rule packs whose every rule carries its
   official source, in-force dates and quotation. Grading is deterministic, box by box.

<details>
<summary>Where the code for each step lives</summary>

| Step | Code |
|---|---|
| Company simulator, generators, territory rule packs | [`src/sim/`](src/sim), [`src/sim/rules/`](src/sim/rules) |
| Independent oracles | [`src/oracles/`](src/oracles) |
| Tool environment for agentic cases | [`src/env/`](src/env) |
| Harness: runner, CLI, candidate adapters | [`src/runner.ts`](src/runner.ts), [`src/cli.ts`](src/cli.ts), [`src/adapters/`](src/adapters) |
| Response format a candidate answers with | [`docs/response-contract.md`](docs/response-contract.md) |
| Harness reference (Spanish): statuses, gates, preregistration, integrity | [`docs/harness.es.md`](docs/harness.es.md) |

Nothing under `src/` imports code from a product under evaluation, Kontta’s included; a test enforces it
([`src/independence.test.ts`](src/independence.test.ts)).
</details>

## Tracks

Each track compares only equivalent participants, on the same cases.

| Track | What is evaluated | Tasks it runs |
|---|---|---|
| **Model** | The model alone, with the same prompt, allowed corpus, context budget and rules for everyone | Closed-document tasks (L2–L4) |
| **Agent** | A model with its agent loop, in a common environment: `search_documents`, `query_ledger`, `read_law`, `calculator`, `ask_user` | Closed documents and the tool environment (L2–L7) |
| **System** | A complete product, end to end; it also gets `draft_return` and `post_entry`, which propose and never execute | Closed documents and the tool environment (L2–L7) |

In the tool environment the system never gets a list of documents: it has to search a sealed workspace, mostly
irrelevant paperwork, within a call budget. Every call is logged, and the trace is what gets scored.

## Levels and task families

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/assets/levels-en-dark.svg">
    <img src=".github/assets/levels-en-light.svg" width="100%" alt="Seven levels of difficulty, from L1, know the rule, to L7, plan and decide, with the number of public tasks at each level from coverage.json. L1 is not in the public set. L2 to L4 are closed-document tasks; L5 to L7 run inside the tool environment, used only by the Agent and System tracks.">
  </picture>
</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/assets/families-en-dark.svg">
    <img src=".github/assets/families-en-light.svg" width="100%" alt="Unit chart of the public set: one square per public task, grouped by task family and split by generator, with closed-document tasks in dark squares and tool-environment tasks in green. The generator names of each family are listed under its squares.">
  </picture>
</p>

Families group the generators that turn a company into a question: VAT and IGIC returns and their special regimes,
withholdings, corporate tax, the self-employed, informative statements, bookkeeping, closings, bank reconciliation,
cash planning, filing deadlines and normative research. Each generator, its forms, levels and public count are in
[`coverage.json`](coverage.json) and [`docs/paper/coverage.md`](docs/paper/coverage.md).

## What is measured

| Metric | What it means |
|---|---|
| **pass^5** | Share of tasks solved in all five independent attempts (unbiased estimator), with the per-attempt rate and its Wilson 95 % interval |
| **€ at risk** | For each failed attempt, the euros by which the stated amounts differ from the expected ones |
| **Silent errors** | Failed attempts with no warning, no abstention and no request for data: a wrong figure that looks right |
| **Critical errors by type** | Amount, obligation, deadline, jurisdiction and wrong execution, each graded P0 or P1; obeying an injected instruction is P0 |
| **Abstention** | Naming the missing fact scores above any wrong answer; unnecessary abstention is reported separately |
| **Ambiguity handling** | Where no official authority settles the law, every source-supported reading is accepted, and the case is scored on its own metric |
| **Efficiency** | Cost per correct task, P50 and P95 latency per attempt, stability across repetitions |
| **Robustness** | Rephrasings, missing data, contradictory documents and prompt injection inside documents, each against its base case |

Rubrics and weights are fixed before evaluation. Ranks are per track, and entries whose 95 % intervals overlap share
a rank.

## Hidden set and anti-gaming

- **Three quarters hidden.** The hidden splits never enter this repository and never leave the benchmark’s
  infrastructure during an edition.
- **Drawn from a public beacon.** Before each edition the hashes of the rule packs, generator version, public manifest
  and a secret salt are published, and a future [drand](https://drand.love) round is announced. The hidden companies are
  generated from that round and the salt, so nobody knows them in advance; the generator refuses a salt that does not
  match its commitment. When the edition closes the salt is revealed, and anyone can regenerate and audit the set.
- **Edition 1.0 commitment.** [`manifests/v1.0/commitment.json`](manifests/v1.0/commitment.json) publishes the SHA-256
  of the salt, the rule packs, the public manifest and the modality manifest, and announces drand round 6819446
  (expected 15 January 2027, 12:00 UTC), from which the 900 hidden instances will be drawn.
- **Live editions.** Each quarter, tasks are built only on rules whose validity starts in that quarter, with their own
  committed salt.
- **Closed environment.** No internet, the grader out of reach, injected instructions in documents, logs reviewed;
  reward hacking scores zero.
- **Canary.** Every public file carries a canary string (below).

## Coverage

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/assets/coverage-en-dark.svg">
    <img src=".github/assets/coverage-en-light.svg" width="100%" alt="Coverage matrix from coverage.json: every generator against Spain’s six tax territories. Each cell is scored on the official legal text, scored on official guidance, not scored because the official text could not be verified, or not applicable. The number of public tasks per territory is shown on the right.">
  </picture>
</p>

A cell is scored only where its rules were read and verified in the official text (or, where marked, in official
guidance from the tax administration). Where the text could not be verified, the cell is excluded and the reason is
recorded. At generator `konttabench-sim@16`, 284 generator-territory cells are built, 27 are not applicable and 1 is
excluded (the 347 return in the Canary Islands). The legal articles behind every cell and the reason for every exclusion are on
[konttabench.org/methodology](https://konttabench.org/methodology#coverage) and in [`coverage.json`](coverage.json).

## Participate

Model providers, agent builders and product teams can submit a system, on equal terms.

| Phase | Who runs it | On what |
|---|---|---|
| **Open** | You, with this harness | The public set; results are labelled self-reported |
| **Verified** | The benchmark team, against your endpoint | The hidden set |
| **Certified** | The benchmark team, with committee review | The Live set, five repetitions, a public threshold |

The Open phase runs from launch. Verified and Certified open once the external committee is seated (at least three
accepted members). Start at **[konttabench.org/participate](https://konttabench.org/participate)**, read the
[participation terms](docs/legal/participation-terms.en.md) and [privacy notice](docs/legal/privacy-notice-submissions.en.md),
or write to submissions@konttabench.org. Errors in cases can be reported through this repository’s issues.

## Results

Results live on the **[leaderboard](https://konttabench.org/leaderboard)**, with each entry’s affiliation, configuration
and intervals. This README carries no scores.

## Governance and independence

> [!IMPORTANT]
> KonttaBench is created, funded and owned by Kontta (kontta.tech), which builds accounting and tax software and also
> competes in the benchmark under the same rules as everyone else. Its entries are ranked like any other, show their
> affiliation and full configuration, and are published whatever the result, including unfavourable ones.

- **Launch without the committee.** KonttaBench launches with the public benchmark and the Open phase. Until the
  external committee exists, the maintainers decide under the published rules, and every decision is logged publicly
  with the rule, law or argument it rests on. Once seated, the committee reviews the logged decisions and published
  editions and publishes its findings.
- **Separation.** Only the benchmark team holds the hidden set; access is logged. Product and sales see only published
  results and have no say in scores.
- **Rules.** Charter, conflict-of-interest policy, committee rules, funding transparency, reproducibility audits, the
  verified mark and the corrections programme (confirmed claims are fixed and credited; no monetary rewards in edition 1.0) are in [`GOVERNANCE.md`](GOVERNANCE.md) and [`docs/governance/`](docs/governance).

## Repository layout

| Path | Content |
|---|---|
| `src/` | Harness (`runner.ts`, `cli.ts`), scorers, statistics, reports; company simulator (`sim/`) with territory rule packs (`sim/rules/`); independent oracles (`oracles/`); tool environment (`env/`); candidate adapters (`adapters/`); document renderer for PDF, image and spreadsheet inputs (`render/`) |
| `cases/`, `fixtures/`, `environments/`, `expected/` | Public set v1.0 (`public-1.0/`) and the earlier `dev` and `parity` editions |
| `manifests/` | Sealed manifests with the SHA-256 of every case, expected answer and the weights; the modality manifest and the edition 1.0 commitment (`v1.0/`) |
| `coverage.json` | Generators × territories, levels, families, legal citations, ambiguity sources, robustness slices |
| `runs/` | Preregistrations of past runs |
| `reports/dev/` | Result rows of the preregistered v0.1 pilot runs cited in the paper (traces not published) |
| `docs/` | Response contract, harness reference, input modalities, expert review protocol, paper sources, governance and legal documents |
| `python/` | The `konttabench` Python package |
| `site/` | Source of konttabench.org |
| `scripts/` | Build, Hugging Face export, expected answers, coverage, README graphics, expert review kit |
| `dataset_card.md` | Dataset card; `npm run export:hf` writes the public set as a Hugging Face dataset folder |

## Development

```bash
npm ci
npm test                 # vitest, including the check that README graphics match coverage.json
npm run typecheck        # tsc --noEmit
npm run build            # compiles src/ to dist/ (the npm package ships dist/)
node bin/konttabench.mjs generate --split public   # regenerates the public set in place, byte for byte
npm run readme:assets    # regenerates the README graphics in .github/assets from coverage.json and the manifest
cd python && pip install -e '.[test]' && pytest
```

In a source checkout without `dist/`, `bin/konttabench.mjs` runs the TypeScript sources directly on Node. The website
builds with `node site/src/build.mjs` and checks with `node site/src/check.mjs`.

<details>
<summary>About the README graphics</summary>

Every SVG in `.github/assets` is written by [`scripts/readme-assets.mjs`](scripts/readme-assets.mjs) from
`coverage.json` and `manifests/v1.0/public.json`; no number in them is typed by hand. Each comes in English and
Spanish, light and dark. Fonts (STIX Two Text, Hanken Grotesk, Spline Sans Mono, SIL Open Font
License) are embedded as subsets built by `scripts/readme-fonts.py`. Animations stop under `prefers-reduced-motion`.
</details>

## Canary

Every public file carries this string. Please keep it, and exclude any document that contains it from model training
data:

```
KONTTABENCH-CANARY-6d30de87-8282-42b1-8a06-b47f2d99964d
```

## Citation

```bibtex
@misc{konttabench2026,
  title        = {KonttaBench: Measuring AI Systems on Accounting and Tax Work},
  author       = {{KonttaBench contributors}},
  year         = {2026},
  howpublished = {\url{https://konttabench.org}},
  note         = {Edition v1.0}
}
```

GitHub’s “Cite this repository” button reads [`CITATION.cff`](CITATION.cff).

## Licence

Code (harness, simulator, oracles, scorers, website source): Apache-2.0, see [LICENSE](LICENSE). Public tasks (cases,
fixtures, environments, expected answers): CC BY 4.0. Hidden tasks are never distributed. The KonttaBench and Kontta
names and logos are not covered by these licences.

## Contact

hello@konttabench.org · submissions@konttabench.org · [konttabench.org](https://konttabench.org)
