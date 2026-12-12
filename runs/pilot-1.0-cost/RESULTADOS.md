# Pilot 1.0-cost: results

Run 2026-12-12 under `PREREGISTRO.md` revision 5 (sha 61d7bcb8…), 40 cases × 2 models, 1 attempt, temperature 0, `max_tokens` 2,000, caps 50 € / 3 € per attempt. Not claimed: no ranking, no comparison between models, no statement about model quality.

## anthropic/claude-haiku-5.5

| Level | Attempts | Cost € | Projected € | Real/projected | Mean latency s | pass | P0 | P1 | Truncated at 2,000 output tokens |
|---|---|---|---|---|---|---|---|---|---|
| L2 | 9 | 0.0163 | 0.0110 | 1.48 | 9.2 | 1 | 0 | 0 | 6 |
| L3 | 9 | 0.0154 | 0.0103 | 1.50 | 9.2 | 0 | 0 | 1 | 8 |
| L4 | 8 | 0.0132 | 0.0091 | 1.45 | 8.7 | 2 | 0 | 0 | 6 |
| L5 | 6 | 0.1031 | 0.4232 | 0.24 | 37.7 | 0 | 0 | 0 | 6 |
| L6 | 4 | 0.0509 | 0.4268 | 0.12 | 28.5 | 0 | 0 | 0 | 4 |
| L7 | 4 | 0.0454 | 0.2845 | 0.16 | 23.6 | 0 | 0 | 0 | 4 |

## anthropic/claude-sonnet-5.5

| Level | Attempts | Cost € | Projected € | Real/projected | Mean latency s | pass | P0 | P1 | Truncated at 2,000 output tokens |
|---|---|---|---|---|---|---|---|---|---|
| L2 | 9 | 0.3258 | 0.2198 | 1.48 | 13.5 | 3 | 0 | 0 | 5 |
| L3 | 9 | 0.2902 | 0.2069 | 1.40 | 12.8 | 3 | 0 | 1 | 3 |
| L4 | 8 | 0.2292 | 0.1818 | 1.26 | 10.8 | 4 | 0 | 0 | 2 |
| L5 | 6 | 2.0747 | 8.4643 | 0.25 | 44.5 | 0 | 0 | 0 | 5 |
| L6 | 4 | 0.5776 | 8.5369 | 0.07 | 21.8 | 2 | 0 | 0 | 2 |
| L7 | 4 | 1.1157 | 5.6906 | 0.20 | 41.6 | 0 | 0 | 0 | 4 |

**Total spent:** 4.86 € (projected 24.4652 €). No infra errors, no turn-limit or cost-cap stops.

## Finding that changes the next run

Every `format` failure in this pilot (34 of 40 for one model, 21 of 40 for the other, at every level) is a response cut at the preregistered `max_tokens` of 2,000 output tokens: the final answer was truncated mid-JSON. The pass counts above therefore measure that cap, not the models, and the cost of those attempts is a lower bound. Before any public run the per-call output limit must be raised (proposal: 16,000) under a new preregistration; the projection model must also be corrected, because real cost was about one fifth of the projection.

