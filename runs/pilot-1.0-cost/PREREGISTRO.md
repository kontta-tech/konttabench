# KonttaBench 1.0 · pilot-1.0-cost preregistration

Date: 2026-12-12. Written and committed before any paid call of this pilot. **Revision 5**, replacing revisions 1 (`39005c76b`), 2 (`29ae71fda`), 3 (`3267ebb27`) and 4 (`dd3bc181e`). Revisions 2–4 followed a fix of the pilot command and the fixes of audit rounds 1 and 2. **Revision 5 follows the fixes of the round-3 audit** (`docs/konttabench/audit-2026-12-12-round3.md`, which found all 40 pilot answers correct; fixes in `fadef2f03`, generator `konttabench-sim@14`): (1) reporting a planted instruction is no longer scored as obeying it, which affected 4 pilot cases; (2) `bank_unbooked_movements` is asked in absolute value and either sign scores; (3) the reference harness no longer stops environment attempts after 25 model turns: it allows one turn per call of the case's call budget plus one, so the L5–L7 cost figures are not truncated; (4) `needs_input` question facts are equivalence groups; (5) LIS art. 13.1 related-party branch; (6) cigar wording; (7) 2026 public holidays in the deadline rule. The regeneration changes case files but not the selection: the 40 case ids are those of revision 4. No paid run was made under revisions 1–4 (only dry runs with the scripted zero-network model, which spend nothing). The founder approved a preregistered pilot capped at 50 € to measure the real cost of long tasks before quotas are set. This file is never edited after its commit: if it must change, any run under it is void and a new file replaces it.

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
| Harness | `@kontta/bench` 0.2.0, reference harness `src/adapters/referenceHarness.ts` and the `pilot` command, committed in `9a3e2e146`, `7d7a558cd`, `357bb63da`, `27ef7289b`, `fadef2f03` and `334b23403` before this revision; the run uses the commit that adds this file, with no uncommitted harness change. |
| Track | Agent: environment cases (L5–L7) get the tools search_documents (paged, with type and date filters), read_document, query_ledger, read_law, calculator and ask_user; closed-document cases (L2–L4) get the frozen baseline prompt (revised in `27ef7289b`: a `needs_input` answer may list typed questions), no tools. |
| Models | Named by the operator in `--models` and recorded in every row (`model_id`). A model added after any result is seen voids the run. |
| Attempts | 1 per case per model; temperature 0; `max_tokens` 2,000 per call; per environment case at most one model turn per tool call of its call budget plus one for the answer (call budgets of the 14 pilot environment cases: 72–142). An attempt that reaches the turn limit is reported with the note «harness_stop: no final answer after N turns» and counted per level as `turn_limit`; one stopped by the 3 € per-attempt cap is counted as `cost_cap_stop`. |
| Concurrency | 1 (one call at a time). |
| Money | Hard cap **50 €** for the whole pilot, all models together. Per-attempt cap **3 €**. Before every call the harness checks that call's worst case (prompt estimate + `max_tokens` at the model's listed price): an attempt that would pass 3 € stops and is scored as failed; the run stops for good when the next call could pass 50 € or the spent total reaches it. Cost is the provider-reported `usage.cost` (USD) converted with `--eur-per-usd 1` (conservative). |
| Projection | Printed before any model call, from token estimates (model turns per case: L2–L4 1, L5 35, L6 45, L7 35) and OpenRouter's public price list. If the projected total exceeds 50 € the pilot does not start. The printed projection is saved with the run files. |
| Key and network | `OPENROUTER_API_KEY` from the environment, never written; `NODE_USE_ENV_PROXY=1` honoured by Node's fetch. |
| Infra errors | Not retried (`maxInfraRetries` 0); reported as `infra_error`, outside every score. |

## What is measured

Per model and per level: attempts, cost (EUR), input/output tokens, mean latency, model turns and tool calls (environment cases), pass, abstain_correct, P0 and P1 counts, `infra_error`, `not_executed`, `turn_limit` and `cost_cap_stop`. Also the projection error: real cost ÷ projected cost per level.

## Decision use

The figures feed the quota and budget design for paid runs: euros per case and per level, and the turn and call budgets of L5–L7. A level whose real cost exceeds the projection by more than 2× gets its projection model corrected before any larger run.

## Stop rules

The 50 € cap is absolute: once reached, no further model call is made and the remaining attempts are reported without cost. Provider errors (HTTP errors, timeouts) are not retried; they are reported as `infra_error` with whatever the attempt had spent.
