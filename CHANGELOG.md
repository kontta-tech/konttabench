# Changelog

Versions of the harness and packages (npm `konttabench`, PyPI `konttabench`, Docker image `konttabench`). The data
edition (`v1.0`) is versioned separately in the sealed manifests; no case, expected answer or manifest changed in
these releases.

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
