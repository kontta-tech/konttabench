# Changelog

Versions of the harness and packages (npm `konttabench`, PyPI `konttabench`, Docker image `konttabench`). The data
edition (`v1.0`) is versioned separately in the sealed manifests.

## 1.2.0 (2026-12-14)

- **Generator `konttabench-sim@16`.** Corrections after the first three external claims and the adversarial audit of
  every generator that they prompted. The public set of edition v1.0 (300 cases), its sealed manifests and
  `coverage.json` are regenerated. Every case file records the new generator version. The expected-answer files of 60
  public cases change: in 11 only the hash of the case inputs (the case text changed); 24 have new expected values
  (claims, answers, status or determinable claims); the other 25 change only the oracle version, its generation date or
  the required evidence. Where a case allowed more than one legal reading, its text now pins one;
  where an oracle was wrong, the oracle is corrected and its version bumped.
- **Claims credited.** KB-1.0-C001 (`KB-F16-FC-NA-P0001`, wrong expected answer): every collection from a customer in
  insolvency proceedings is excluded, not only the annotated invoice. KB-1.0-C002 (`KB-F02-RECC-SS-P0001`, wrong
  expected answer): cash-accounting VAT is rounded cumulatively per invoice, so the parts add up to the invoice VAT.
  KB-1.0-C003 (`KB-F01-VAT-BI-P0001`, `KB-F01-VAT-NA-P0001`, supported reading not accepted): the deduction period of
  the quarter's ordinary invoices is pinned; only the late invoice stays open, with both treatments accepted. Log:
  `docs/governance/claims-1.0.md`.
- **VAT and IGIC (F01, F02, F21).** Deduction timing of earlier and missing invoices pinned, and a duplicate copy
  carries its reception date; the cash-accounting backstop counts only collections and payments up to it
  (`cashAccounting@3`, `@4`); prorrata rounds the annual deductible VAT once; the stated bad-debt period applies to
  every credit and insured credits are fully covered; OSS domestic consumers are in the Peninsula or the Balearics;
  an unreadable import freight makes the base and the VAT `needs_input`.
- **Income tax and withholding (F04, F05, F06).** Simplified-estimation expense documents are distinct; CIT
  adjustments: the global bad-debt allowance is closed, hospitality rounding, capitalisation reserve truncated,
  related-party cases generate sales only, holdings dated after the new subsidiary; withholding: a consistent
  December 2025 payroll, the payment year and the state withholding stated in the prompt, rounding stated in the 130
  and 202.
- **Accounting (F13, F14).** Provisions unwinding pinned; legal reserve at the cap; a lease with an unreadable fair
  value states no rate; finished warehouse rental; extra-pay policy; no duplicate January in journals; contradictory
  FX, provision and grant copies accept their alternative.
- **Cash planning (F16).** Environment cash planning counts accrued salaries and rent up to the deadline, keeps
  shortfalls beyond the deferrable VAT of uncollected sales and pins the deferral prompt; the cash forecast hides the
  date or amount only of a payable listed once.
- **Deadlines (F17) and all families.** The 369 of 2026-Q3, whose printed deadline falls on a Saturday, is no longer
  asked; party names are unique across each simulated world; Spanish wording and contractions.
- **Commitment amended before the draw.** `manifests/v1.0/commitment.json` was amended on 2026-12-14, before drand
  round 6819446, so nobody, the benchmark team included, could know the hidden set when it was made. The salt and its
  sha256, the beacon round and the hidden-set rule are unchanged. New values: rules
  `d9549ad32e7992ebe22a21cc94ea2401363bddb2dc5f15a8d69ad98ccf6d2a34`, public manifest
  `5b0c82fe891fc88f69dd26e3100a9a921bc220d4a55a4694644e07a0f62dfee8`, public modality manifest
  `686bcc4555459c77260f4fce4daf4cd8db70e05c52bb40996589d20021179483`. Superseded (`konttabench-sim@15`, recorded in the
  file's `amendments`): rules `0e3be57efdb8172f578cba9d4e2e6d18ab8d458306a3c4bb020a10c8bcc87ca6`, public manifest
  `a28290abccdf664f25d33d8da8a37d7b044baadfb55187a9e2853136892bcf4c`, public modality manifest
  `662b6c5bb7eafda04e17bf4bc8fd8b0f91de3e86e78787e25035cc3b4289000e`.
- **Documents.** Paper (`docs/paper/`) at generator 16: claims section, amendment in the commitment table, modality
  mix of the regenerated set (text 107, PDF 87, image 76, XLSX 30), regenerated coverage, design and power tables,
  affiliation (Sustraiak Ventures, S.L.U.) and a generative-AI disclosure. New journal edition of the paper
  (`docs/paper/edition/`, HTML and print PDF, served by the site at `/paper/edition`). Review protocol and modality
  notes updated to generator 16; claims log in `docs/governance/claims-1.0.md`; site governance and paper pages show
  the claims and the amendment.

## 1.1.0 (2026-12-13)

- **Generator `konttabench-sim@15`.** Rules read in the official texts of Álava, Bizkaia, Gipuzkoa and Navarra
  (corporate tax quota, adjustments, dividend relief, capitalisation offset and instalment; IRPF instalments and
  simplified direct estimation; payroll withholding; 347 and 349; filing deadlines; import VAT and OSS; foral cash
  planning) and Canarias IGIC environment tasks. Coverage: 284 built generator-territory cells, 27 not applicable, 1
  excluded (the Canarias 347), from 222 / 25 / 65. The public set of edition v1.0 (300 cases) and its sealed manifest
  are regenerated; `coverage.json` follows.
- **Input modalities.** `src/render/` renders the documents and tables of a fixture as PDF, PNG images or XLSX,
  deterministically and without new dependencies. Each public case has a seeded modality, recorded in
  `manifests/v1.0/public.modalities.json` and bound to the case manifest by its sha256. New commands: `modalities`,
  `export` and `modality-gap`; `run` takes `--modalities` and `--modality`, and `report` groups by modality. Method
  note: `docs/modalities.md` (English: `docs/modalities.en.md`).
- **Edition 1.0 commitment.** `manifests/v1.0/commitment.json` publishes the sha256 of the salt, the rules and the
  public manifests, and drand round 6819446, from which the 900 hidden instances will be drawn. The salt is revealed
  with the edition 1.0 results.
- **Frozen pilot bundles.** The 40 cases sealed by the `pilot-1.0-cost` preregistration were generated at @14; they are
  kept unchanged in `runs/pilot-1.0-cost/frozen-sim-14/` (identical to release 1.0.1) and the pilot reads them from
  there.
- **Hidden draw fix.** Drawing the hidden set no longer fails when no invoice is available to make unreadable; every
  instance that had one is unchanged, and the public manifest and `rules_sha256` stay identical.
- **Expert review kit.** `scripts/review-kit.ts` (`npm run review-kit`) draws the review sample and writes reviewer
  workbooks; protocol, letters and paper snippet in `docs/review/`.
- **Documents.** Privacy notice updated for reviewers; bounty rules credit review-programme corrections without a
  bounty; the paper updated for the arXiv version (`docs/paper/`, with `arxiv/` packaging script and guide).

## 1.0.1 (2026-12-12)

- **Output limit as a parameter.** `konttabench pilot` takes `--pilot-id` (`pilot-1.0-cost-2` by default, 16,000
  output tokens per call; `pilot-1.0-cost`, 2,000) and `--max-output-tokens`. Rows of pilot runs record `pilot_id` and
  `max_output_tokens`.
- **Truncation accounting.** A model reply cut at the output limit (`finish_reason: length`) now stops the attempt with
  `harness_stop: output_truncated` (warning `OUTPUT_TRUNCATED`) instead of showing up only as a schema failure; the
  pilot summary counts it in an `output_truncated` column.
- **Recalibrated cost projection.** Projection v2, recalibrated from the pilot-1.0-cost traces, is used for
  pilot-1.0-cost-2; v1 is kept for pilot-1.0-cost so its preregistered projection still reproduces.
- **Pilot results added.** `runs/pilot-1.0-cost/` and `runs/pilot-1.0-cost-2/`: preregistrations with their hashes,
  result rows, preregistration sidecars, cost projections, `RESULTADOS.md` and per-attempt traces (model input and
  output on public cases only). Traces are not shipped in the npm package.

## 1.0.0 (2026-12-12)

Initial public release: harness, company simulator with territory rule packs, independent oracles and scorers, the
public set of edition v1.0 (300 cases) with its sealed manifest, the earlier `v0.1` editions, preregistered v0.1 pilot
reports, paper sources, governance and legal texts, the konttabench.org source, the Python wrapper and the Docker image.
