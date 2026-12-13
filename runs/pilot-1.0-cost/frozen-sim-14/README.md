# Sealed pilot bundles (generator konttabench-sim@14)

`manifests/v1.0/pilot-1.0-cost.json` (manifest_sha256 `b54453712c5ef7d6b7ce5c522da7d5a0014a8139f7f1aad1460eedc23f272691`,
preregistration revision 5) seals 40 public cases of generator @14. Generator @15 (foral wave, 2026-12-13) regenerated
the public set: every case file carries the generator version, so the files under `cases/public-1.0/` no longer match
the sealed hashes, and some of the 40 ids are no longer in the @15 public set.

This directory holds the 40 sealed bundles unchanged (case, fixture, expected and workspace files) and the @14 public
manifest they were drawn from, copied from release 1.0.1 (commit `438cc46`, the last release on generator @14). The pilot runs and
re-derives its manifest from here (`PILOT_FROZEN_ROOT` in `src/pilot.ts`), and `src/pilot.test.ts` checks the sealed
manifest against these files on disk.

Verify:

- in place: `npx vitest run src/pilot.test.ts` (from the repository root);
- against history: `git show 438cc46:<path>` for any file here equals the copy, and
  `git checkout 438cc46 -- cases fixtures expected environments manifests` followed by the same test reproduces the
  original layout.
