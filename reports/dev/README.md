# Preregistered v0.1 pilot runs

Result rows (`run_*.jsonl`) and preregistration sidecars (`*.prereg.json`) of the pilot runs cited in the paper
(`docs/paper/`). `probes/` holds two single-case probe runs.

The per-attempt traces are not published: every row's `trace_ref` reads «trace not published». The scores, statuses,
critical failures, costs and tool-call summaries in the rows are unchanged, and `konttabench report --run <file>`
reproduces the paper's figures from them.
