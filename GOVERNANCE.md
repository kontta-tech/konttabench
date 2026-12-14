# Governance

KonttaBench is created, funded and owned by Kontta (kontta.tech), a company that builds accounting and tax software and
also competes in the benchmark. This is a conflict of interest, and it is stated openly. The rules that bound it are in
`docs/governance/`:

| Document | What it covers |
|---|---|
| [`charter.en.md`](docs/governance/charter.en.md) · [`charter.es.md`](docs/governance/charter.es.md) | Purpose, principles, ownership, how Kontta competes, licences, changes |
| [`conflict-of-interest.md`](docs/governance/conflict-of-interest.md) | Who can see what, and the separation between maintainers and Kontta's product team |
| [`council-rules.md`](docs/governance/council-rules.md) | The external committee |
| [`funding-transparency.md`](docs/governance/funding-transparency.md) | Who pays for what |
| [`reproducibility-audit.md`](docs/governance/reproducibility-audit.md) | How a result is re-run and audited |
| [`verified-mark.md`](docs/governance/verified-mark.md) | When a result can be called verified |
| [`bounty-rules.md`](docs/governance/bounty-rules.md) | Corrections programme: reporting errors in cases, rules or the harness; credit, no monetary rewards in edition 1.0 |
| [`jurisdiction-pack-spec.md`](docs/governance/jurisdiction-pack-spec.md) | Adding a jurisdiction |

Participation and privacy terms for submissions: [`docs/legal/`](docs/legal/).

## Technical integrity in this repository

- Code independence: nothing under `src/` imports code from a product under evaluation, Kontta's included
  (`src/independence.test.ts`).
- The hidden splits (`test`, `live`) are never committed. They are drawn at evaluation time from a public randomness
  beacon and a salt whose hash is committed before the draw; the salt itself is never published in this repository.
- Every public file carries a fixed canary string.
- Cases, expected answers, weights and manifests are hashed (SHA-256) and checked by `konttabench validate`.
