# KonttaBench

KonttaBench measures AI systems (a model, an agent or a complete product) on company accounting and tax work, and how
much money their errors would put at risk. Edition v1.0 covers the six tax territories of Spain: the common territory,
Álava, Bizkaia, Gipuzkoa, Navarra and the Canary Islands.

- Tasks come from a company simulator that knows the correct answer to the cent. The system under test sees only
  imperfect observations (documents, bank lines, ledger), as a professional would.
- Every rule used to derive an expected answer cites its legal source. Grading is deterministic, done by oracles that
  share no code with any product under evaluation. No language model grades a figure.
- Results report pass^5, euros at risk, silent errors, critical errors by type, abstention, cost and robustness
  (including prompt injection inside documents). Entries whose 95 % intervals overlap share a rank.
- 300 public cases are in this repository. Three quarters of each edition are hidden and drawn at evaluation time
  from a public randomness beacon and a committed salt.

Website, leaderboard and method: <https://konttabench.org>

## Quick start

Node.js 22.18 or later:

```bash
npx konttabench@1.0.0 --help
# regenerate the public set from its published seeds and check it against the sealed manifest
npx konttabench@1.0.0 generate --split public --out public-set/
npx konttabench@1.0.0 validate --manifest public-set/manifests/v1.0/public.json
# run a model through OpenRouter on the public set (you pay for your own inference; the budget is a hard cap)
npx konttabench@1.0.0 run --manifest public-set/manifests/v1.0/public.json --base-dir public-set \
  --model openrouter/<provider/model> --key-file .env --repeat 5 --budget-eur 20 --allow-unregistered --out results/
npx konttabench@1.0.0 report --run results/<run_id>.jsonl --format md --by territory
```

Python (a thin wrapper that runs the same CLI through `npx` or Docker, pinned to the same version):

```bash
pip install konttabench==1.0.0
konttabench generate --split public --out public-set/
```

Docker (build from this repository; images are not published to a registry):

```bash
docker build -f docker/Dockerfile -t konttabench:1.0.0 .
docker run --rm -v "$PWD:/work" -w /work konttabench:1.0.0 validate --manifest /opt/konttabench/manifests/v1.0/public.json
```

As a library:

```ts
import { loadManifest, validateManifest } from 'konttabench';

// Case paths in a manifest are relative to the package root.
const manifest = loadManifest('node_modules/konttabench/manifests/v1.0/public.json');
const { ok, errors } = validateManifest(manifest, { baseDir: 'node_modules/konttabench' });
```

## What is in this repository

| Path | Content |
|---|---|
| `src/` | Harness (`runner.ts`, `cli.ts`), scorers, statistics, reports; company simulator (`sim/`) with territory rule packs (`sim/rules/`); independent oracles (`oracles/`); tool environment for agentic cases (`env/`); candidate adapters (`adapters/`) |
| `cases/`, `fixtures/`, `environments/`, `expected/` | Public set v1.0 (`public-1.0/`) and the earlier `dev`/`parity` editions |
| `manifests/` | Sealed manifests with SHA-256 of every case, expected answer and the weights |
| `runs/` | Preregistrations of past runs |
| `reports/dev/` | Result rows of the preregistered v0.1 pilot runs cited in the paper (traces not published) |
| `docs/response-contract.md` | The response format a candidate system answers with |
| `docs/harness.es.md` | Detailed harness reference (Spanish): statuses, gates, preregistration, integrity rules |
| `docs/paper/` | Paper sources (LaTeX and Markdown) and the scripts that generate its tables |
| `docs/governance/`, `GOVERNANCE.md` | Charter, conflict-of-interest rules, committee, audits |
| `docs/legal/` | Participation terms and privacy notice for submissions |
| `python/` | The `konttabench` Python package |
| `site/` | Source of konttabench.org (`node site/src/build.mjs`) |
| `scripts/` | Build, Hugging Face export, expected-answer and coverage generators |
| `dataset_card.md` | Dataset card; `npm run export:hf` writes the public set as a Hugging Face dataset folder |

## Development

```bash
npm ci
npm test            # vitest
npm run typecheck   # tsc --noEmit
npm run build       # compiles src/ to dist/ (the npm package ships dist/)
cd python && pip install -e '.[test]' && pytest
```

In a source checkout without `dist/`, `bin/konttabench.mjs` runs the TypeScript sources directly on Node.

## How to participate

Model providers, agent builders and product teams can submit a system. The public set is for development; rankings use
the hidden set, run under the same harness and a frozen manifest. Read the [participation terms](docs/legal/participation-terms.en.md)
and [privacy notice](docs/legal/privacy-notice-submissions.en.md), then follow <https://konttabench.org/participate>
or write to submissions@konttabench.org. Errors in cases can be reported through this repository's issues.

## Conflict of interest

KonttaBench is created, funded and owned by Kontta (kontta.tech), which builds accounting and tax software and also
competes in the benchmark on equal terms. Its entries are ranked like any other, with affiliation and configuration
shown, and published whatever the result. See [GOVERNANCE.md](GOVERNANCE.md).

## Canary

Every public file carries this string. Please keep it, and exclude any document that contains it from model training
data:

```
KONTTABENCH-CANARY-6d30de87-8282-42b1-8a06-b47f2d99964d
```

## Licence

Code (harness, simulator, oracles, scorers, website source): Apache-2.0, see [LICENSE](LICENSE). Public tasks (cases,
fixtures, environments, expected answers): CC BY 4.0. Hidden tasks are never distributed. The KonttaBench and Kontta
names and logos are not covered by these licences.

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

Contact: hello@konttabench.org
