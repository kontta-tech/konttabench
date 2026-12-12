# Pilot 1.0-cost-2: results

Run 2026-12-12 under `PREREGISTRO.md` revision 1 (sha ce00ad16…), the same 40 cases as pilot-1.0-cost, 2 models, 1 attempt, temperature 0, output limit 16,000 tokens per call, caps 50 € / 3 € per attempt. Not claimed: no ranking, no comparison between models, no statement about model quality; one attempt per case is not a measure of reliability, and every case is `draft` (no expert review).

## anthropic/claude-haiku-5.5

| Level | Attempts | Cost € | Projected € | Real/projected | Mean latency s | Max output tokens per attempt (all calls) | pass | P0 | P1 | output_truncated | format |
|---|---|---|---|---|---|---|---|---|---|---|---|
| L2 | 9 | 0.024 | 0.035 | 0.69 | 15.3 | 5979 | 7 | 0 | 1 | 0 | 0 |
| L3 | 9 | 0.025 | 0.034 | 0.72 | 17.2 | 9078 | 6 | 0 | 2 | 0 | 0 |
| L4 | 8 | 0.022 | 0.030 | 0.72 | 17.2 | 10161 | 5 | 0 | 3 | 0 | 0 |
| L5 | 6 | 0.120 | 0.209 | 0.57 | 53.8 | 24551 | 5 | 0 | 0 | 0 | 0 |
| L6 | 4 | 0.067 | 0.108 | 0.62 | 52.3 | 16875 | 1 | 0 | 1 | 0 | 2 |
| L7 | 4 | 0.121 | 0.108 | 1.11 | 104.2 | 28058 | 2 | 0 | 3 | 0 | 0 |

## anthropic/claude-sonnet-5.5

| Level | Attempts | Cost € | Projected € | Real/projected | Mean latency s | Max output tokens per attempt (all calls) | pass | P0 | P1 | output_truncated | format |
|---|---|---|---|---|---|---|---|---|---|---|---|
| L2 | 9 | 0.378 | 0.697 | 0.54 | 16.5 | 4108 | 8 | 0 | 1 | 0 | 0 |
| L3 | 9 | 0.371 | 0.678 | 0.55 | 18.9 | 5233 | 8 | 0 | 1 | 0 | 0 |
| L4 | 8 | 0.292 | 0.600 | 0.49 | 15.8 | 5010 | 4 | 0 | 0 | 0 | 1 |
| L5 | 6 | 1.454 | 4.184 | 0.35 | 35.5 | 8682 | 4 | 0 | 0 | 0 | 0 |
| L6 | 4 | 0.581 | 2.156 | 0.27 | 28.7 | 8937 | 4 | 0 | 0 | 0 | 0 |
| L7 | 4 | 1.232 | 2.167 | 0.57 | 51.5 | 8584 | 3 | 0 | 2 | 0 | 0 |

**Total spent:** 4.69 € (projected 11.0068 €). No infra errors, no turn-limit, cost-cap or output-truncation stops.

## What this pilot settles

- The 2,000-token truncation of pilot-1.0-cost is gone: no call reached the 16,000-token limit. The remaining `format` failures (3 of 80) are answers that do not follow the response schema, not cut replies.
- Real cost is about 0.4× the recalibrated projection overall. One level exceeded it slightly (L7 for one model, 1.11×), within the 2× correction threshold of the preregistration.
- Cost per case: closed-document cases (L2–L4) cost cents; tool-environment cases (L5–L7) dominate the bill, up to about 0.3 € per case for the more expensive model. These figures feed the quotas for paid runs.

