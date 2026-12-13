# Changelog

Versions of the harness and packages (npm `konttabench`, PyPI `konttabench`, Docker image `konttabench`). The data
edition (`v1.0`) is versioned separately in the sealed manifests.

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
