# The `kontta-platform` candidate

Kontta, which maintains KonttaBench, also competes in it under the same conditions as any other system. This note
says how its product is connected to the bench.

- **The bench side** is in this repository: `src/adapters/konttaPlatform.ts` and `src/adapters/kontta/`. It speaks
  HTTP only. It never imports Kontta's product code (`@kontta/*`); `src/independence.test.ts` enforces that rule for
  every file under `src/`.
- **The Kontta side** is a local, test-only harness that lives in Kontta's private repository. It starts the real
  product on `127.0.0.1`, creates an isolated company per case from the case's fixture, and answers through the same
  runtime customers use. It refuses to start in any deployed environment and never touches production data.
- **Contract.** `POST /api/platform/ask` (or the `api` and `mcp` channels, see `--channel`) returns a response in the
  format of `docs/response-contract.md`. 403 maps to `refused`; 422 `UNSUPPORTED_JURISDICTION` / `UNSUPPORTED_CASE`
  maps to `unsupported`; 5xx is the product failing and is scored as a fail, never retried; transport errors,
  401, 402, 429 and seeding errors are infrastructure errors.
- **What could not be represented.** Any part of a fixture the harness could not seed is reported per row
  (`harness_not_seeded`), in the trace and in the report section «No representado por el harness».

The adapter's tests use a stub server, so `npm test` runs without the Kontta harness. Other product teams can follow
the same pattern: write an adapter that speaks to your system over HTTP and submit it with the run.
