# KonttaBench public set v1.0

KonttaBench measures AI systems (a model, an agent or a complete product) on company accounting and tax work in Spain:
the common territory, Álava, Bizkaia, Gipuzkoa, Navarra and the Canary Islands. This dataset is the **public set of
edition v1.0: 300 cases**. Every case comes from a company simulator that knows the correct answer to the cent; every
rule used to derive the expected answer cites its legal source.

- Website and method: <https://konttabench.org>
- Code (harness, simulator, oracles, scorers; Apache-2.0): <https://github.com/kontta-tech/konttabench>
- Run it: `npx konttabench@1.2.0 --help`, `pip install konttabench==1.2.0`, or the Docker image `konttabench:1.2.0`
  built from the repository.

## Canary

```
KONTTABENCH-CANARY-6d30de87-8282-42b1-8a06-b47f2d99964d
```

Every file carries this string. Please keep it, and exclude any document that contains it from model training data.
If a model can complete the GUID from its prefix, the dataset was in its training data.

## Rows

In the Hugging Face export (`data/public.jsonl`, written by `npm run export:hf`), one row per case. In this repository the same files are under `cases/public-1.0/`, `fixtures/public-1.0/`, `environments/public-1.0/` and `expected/public-1.0/`, listed in `manifests/v1.0/public.json`.

| Column | Content |
|---|---|
| `case_id`, `case_version`, `edition`, `split` | Identity. All public cases are in split `dev`. |
| `task_family`, `family_id` | Task family (`F01`–`F25`) and independence group. Cases sharing a `family_id` are not independent. |
| `territory`, `level`, `format` | Tax territory (`ES-COMUN`, `ES-VI`, `ES-BI`, `ES-SS`, `ES-NA`, `ES-CN`), level `L1`–`L7`, answer format `A`/`B`/`C`. |
| `as_of`, `effective_law_date` | Date of the question and date whose law applies. |
| `user_prompt` | The question the system receives. |
| `case_yaml` | The full case file (prompt, allowed tools, oracle, scorers, provenance). |
| `fixture_yaml` | The company's observable data (invoices, bank lines, documents), with deliberate imperfections. |
| `environment_json` | For agentic cases: the tool environment (documents, ledger, law texts). `null` otherwise. |
| `expected_yaml` | The expected answer from the oracle. Amounts are integer cents, serialised as strings. |
| `case_sha256`, `expected_sha256` | SHA-256 of the case and expected files, as in `manifest.json`. |

The files are kept as text so that hashes, the canary and integer-cent amounts survive unchanged. `manifest.json` is the
sealed manifest of the set; `konttabench validate --manifest manifest.json` checks it against the repository files.

## How results are scored

Use the harness, not a string comparison: `konttabench run` or `konttabench score --stdin` apply the scorers (exact
money to the cent, side effects, safety, uncertainty, ambiguity handling) and report pass^k, euros at risk and silent
errors. The response format a system must answer with is in `docs/response-contract.md` of the code repository.

## The hidden set

Three quarters of the edition's tasks are hidden. They are drawn at evaluation time from a public randomness beacon
(drand) and a salt whose hash is committed before the draw. They are never distributed, here or anywhere else. For
edition 1.0 the commitment is `manifests/v1.0/commitment.json` in the code repository: 900 hidden instances, drawn
from drand round 6819446.

## Input modalities

The cases here are the text form. Each public case also has an assigned input modality (107 text, 87 PDF, 76 image,
30 spreadsheet), recorded in `manifests/v1.0/public.modalities.json` of the code repository; `konttabench export`
writes the rendered files. Only the input changes: the expected answer is the same.

## Limits

- Synthetic companies: names, tax IDs and people do not correspond to any real person or company.
- Expected answers are derived from cited law by independent oracles; no expert review panel has signed off yet
  (`review.status: draft` in each case). Report errors through the repository's issues.
- Cases where the law admits several readings are scored only in a separate ambiguity-handling metric.
- Public cases must not be used to claim generalisation; rankings use the hidden set.

## Conflict of interest

KonttaBench is created, funded and owned by Kontta, which builds accounting and tax software and also competes in the
benchmark on equal terms. The rules that bound this conflict are in the repository's `GOVERNANCE.md` and
`docs/governance/`.

## Licence and citation

Data: CC BY 4.0. Code: Apache-2.0.

```bibtex
@misc{konttabench2026,
  title        = {KonttaBench: Measuring AI Systems on Accounting and Tax Work},
  author       = {{KonttaBench contributors}},
  year         = {2026},
  howpublished = {\url{https://konttabench.org}},
  note         = {Edition v1.0}
}
```
