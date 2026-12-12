# KonttaBench 1.0 · pilot-1.0-cost-2 preregistration

Date: 2026-12-12. Written and committed before any paid call of this pilot. **Revision 1** of `pilot-1.0-cost-2`.

**Why this pilot.** It follows `pilot-1.0-cost`, run on 2026-12-12 under that pilot's revision 5 (sha `61d7bcb8…`); results in `runs/pilot-1.0-cost/RESULTADOS.md` (commit `edad80dd2`): 4.86 € spent against 24.47 € projected. Every `format` failure of that run (34 of 40 attempts for one model, 21 of 40 for the other, at every level) was a reply cut at the preregistered output limit of 2,000 tokens per call, so its pass counts measured that limit, not the models, and its costs are a lower bound. Its projection was also off: real/projected was about 1.3–1.5 for L2–L4, 0.25 for L5, 0.07–0.12 for L6 and 0.16–0.20 for L7. This pilot repeats the same 40 cases with the same manifest, caps and protocol, changing only: (1) the per-call output limit, **16,000 tokens**, recorded in every row; (2) a reply cut at that limit (finish_reason «length») stops the attempt, is noted `harness_stop: output_truncated` and is counted per level as `output_truncated`; (3) the projection model, recalibrated on the `pilot-1.0-cost` traces. The founder approved this second preregistered pilot. No paid call has been made under this file.

**Purpose:** measure cost (EUR), tokens and latency per level (L2–L7) for the reference harness. Pass and P0/P1 counts are recorded as context.

**Not claimed:** no ranking, no leaderboard, no comparison between models, no statement about model quality. One attempt per case is not a measure of reliability. All cases are `draft` (no expert review).

## Dataset

| Item | Value |
|---|---|
| Edition / dataset | `v1.0` / `1.0.0`, public split (`dev`, CC-BY-4.0) |
| Manifest | `packages/bench/manifests/v1.0/pilot-1.0-cost.json` |
| `manifest_sha256` | `b54453712c5ef7d6b7ce5c522da7d5a0014a8139f7f1aad1460eedc23f272691` |
| `weights_sha256` | `b8668c9dfa5d5d7ef30d6f9d7ce90bd3af12e3f398dedaa4ea9666d8e6d0e9b0` |
| Generator | `konttabench-sim@14` |
| Sample | 40 cases, chosen by `pilotSelection` (`src/pilot.ts`): per environment level a fixed count (L5 6, L6 4, L7 4, the revision-3 strata) ordered by sha256(`pilot-1.0-cost\|<case id>`), one per territory first; and 26 closed-document generators ordered by sha256(`pilot-1.0-cost\|<generator>`), one case each, cycling L2 → L3 → L4. |
| By level | L2 9 · L3 9 · L4 8 · L5 6 · L6 4 · L7 4 |
| Families | F01, F02, F05, F06, F10, F13, F16, F17, F18, F21 |

Cases:
- **L2:** KB-F10-IGIC-CN-P0001, KB-F06-WHA-CN-P0001, KB-F05-PEX-COMUN-P0001, KB-F02-ISP-COMUN-P0001, KB-F02-RECC-COMUN-P0001, KB-F13-CLO-COMUN-P0001, KB-F13-FX-CN-P0001, KB-F13-DTX-COMUN-P0001, KB-F13-DIV-COMUN-P0001
- **L3:** KB-F01-VAT-COMUN-P0002, KB-F05-CIT-CN-P0002, KB-F01-EXL-SS-P0001, KB-F16-FC-SS-P0001, KB-F13-PRV-SS-P0001, KB-F02-IMP-COMUN-P0002, KB-F05-CQ-CN-P0002, KB-F13-LAC-SS-P0001, KB-F18-RES-COMUN-P0002
- **L4:** KB-F06-WHT-NA-P0001, KB-F05-ADJ-NA-P0001, KB-F02-RE-VI-P0001, KB-F02-OSS-COMUN-P0003, KB-F13-LEA-VI-P0001, KB-F13-GRA-BI-P0001, KB-F13-ECPN-BI-P0001, KB-F17-DL-CN-P0003
- **L5:** KB-F01-EVI-COMUN-P0002, KB-F01-EVI-VI-P0001, KB-F01-EVI-VI-P0002, KB-F01-EVI-BI-P0003, KB-F01-EVI-SS-P0001, KB-F01-EVI-NA-P0001
- **L6:** KB-F21-EQC-VI-P0002, KB-F21-EIN-BI-P0002, KB-F21-EIN-SS-P0001, KB-F21-EIN-NA-P0002
- **L7:** KB-F16-ECP-COMUN-P0002, KB-F16-ECP-COMUN-P0004, KB-F16-ECP-CN-P0002, KB-F16-ECP-CN-P0003

## Harness and protocol

| Item | Value |
|---|---|
| Harness | `@kontta/bench` 0.2.0, reference harness `src/adapters/referenceHarness.ts` and the `pilot` command, committed in `9a3e2e146`, `7d7a558cd`, `357bb63da`, `27ef7289b`, `fadef2f03`, `334b23403` and `1e3dd9661` before this file; `pilot --pilot-id pilot-1.0-cost-2`; the run uses the commit that adds this file, with no uncommitted harness change. |
| Track | Agent: environment cases (L5–L7) get the tools search_documents (paged, with type and date filters), read_document, query_ledger, read_law, calculator and ask_user; closed-document cases (L2–L4) get the frozen baseline prompt (revised in `27ef7289b`: a `needs_input` answer may list typed questions), no tools. |
| Models | `anthropic/claude-sonnet-5.5` and `anthropic/claude-haiku-5.5`, named in `--models` and recorded in every row (`model_id`). A model added after any result is seen voids the run. |
| Attempts | 1 per case per model; temperature 0; `max_tokens` **16,000** per call, recorded in every row as `max_output_tokens` (with `pilot_id`); a reply that ends with finish_reason «length» stops the attempt, which is scored as failed, noted «harness_stop: output_truncated …» and counted per level as `output_truncated`; per environment case at most one model turn per tool call of its call budget plus one for the answer (call budgets of the 14 pilot environment cases: 72–142). An attempt that reaches the turn limit is reported with the note «harness_stop: no final answer after N turns» and counted per level as `turn_limit`; one stopped by the 3 € per-attempt cap is counted as `cost_cap_stop`. |
| Concurrency | 1 (one call at a time). |
| Money | Hard cap **50 €** for the whole pilot, all models together. Per-attempt cap **3 €**. Before every call the harness checks that call's worst case (prompt estimate + `max_tokens` at the model's listed price): an attempt that would pass 3 € stops and is scored as failed; the run stops for good when the next call could pass 50 € or the spent total reaches it. Cost is the provider-reported `usage.cost` (USD) converted with `--eur-per-usd 1` (conservative). |
| Projection | Printed before any model call, from OpenRouter's public price list and projection model `v2` (`PROJECTION_V2`, `src/adapters/referenceHarness.ts`), recalibrated on the `pilot-1.0-cost` traces: closed-document cases one call of 1.4× the prompt estimate and 6,000 output tokens; environment cases L5 12, L6 10, L7 10 turns, input 1.25× the estimate plus 2,600 tokens per turn, 900 output tokens per tool turn and 6,000 for the final answer. Every attempt's figure is bounded by the 3 € cap. The projection also prints the worst case with every projected call at the 16,000-token limit. At the prices of the `pilot-1.0-cost` run day it is about 11.0 € (worst case at the output limit about 37.1 €). If the projected total exceeds 50 € the pilot does not start. The printed projection is saved with the run files. |
| Key and network | `OPENROUTER_API_KEY` from the environment, never written; `NODE_USE_ENV_PROXY=1` honoured by Node's fetch. |
| Infra errors | Not retried (`maxInfraRetries` 0); reported as `infra_error`, outside every score. |

## What is measured

Per model and per level: attempts, cost (EUR), input/output tokens, mean latency, model turns and tool calls (environment cases), pass, abstain_correct, P0 and P1 counts, `infra_error`, `not_executed`, `turn_limit`, `cost_cap_stop` and `output_truncated`. Also the projection error: real cost ÷ projected cost per level, against both this projection and `pilot-1.0-cost`.

## Decision use

The figures feed the quota and budget design for paid runs: euros per case and per level, and the turn and call budgets of L5–L7. A level whose real cost exceeds the projection by more than 2× gets its projection model corrected before any larger run.

## Stop rules

The 50 € cap is absolute: once reached, no further model call is made and the remaining attempts are reported without cost. Provider errors (HTTP errors, timeouts) are not retried; they are reported as `infra_error` with whatever the attempt had spent.
