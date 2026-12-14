# Edition 1.0 — claims log

Each claim gets a public id when it is acknowledged. Each confirmed claim is fixed in a new version of the task and credited by the name the claimant chooses, or anonymously. Edition 1.0 offers no monetary rewards (`bounty-rules.md`).

| Id | Received | Case(s) | Category | What changes | Decision |
|---|---|---|---|---|---|
| KB-1.0-C001 | 2026-12-14 | KB-F16-FC-NA-P0001 | Wrong expected answer | The policy excludes every collection from a customer in insolvency proceedings; the generator excluded only the annotated invoice. Corrected: final_cash_balance and min_cash_balance −1,634,324 (day 79), period_end_spend_headroom −2,134,324, reserve_deficit 2,134,324 (cents). | Confirmed |
| KB-1.0-C002 | 2026-12-14 | KB-F02-RECC-SS-P0001 | Wrong expected answer | Per-payment half-up rounding deducted one cent more than the invoice VAT (LIVA art. 97.Tres). Rounding is now cumulative per invoice, so the parts always add up to the invoice VAT. Corrected vat_input_deductible: 111,785. | Confirmed |
| KB-1.0-C003 | 2026-12-14 | KB-F01-VAT-BI-P0001, KB-F01-VAT-NA-P0001 | Unlisted reading | With a late-received invoice, the policy no longer fixed the deduction period of the quarter's ordinary invoices, so deferring all input VAT (LIVA art. 99.Tres) was a supported reading the case did not accept. The policy now fixes it; only the late invoice remains open, with both treatments accepted. | Confirmed (2 cases) |

## Found by the benchmark team's own audit after these claims

Listed in the 1.2.0 changelog.
