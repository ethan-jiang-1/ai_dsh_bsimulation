# Tasks

## 1. Red tests

- [x] 1.1 `state.test.mjs`: `newState` carries `basis_digest_version: 2`;
  `validateState` accepts 1 and 2 and rejects 3; a state without the field
  reads as legacy.
- [x] 1.2 `sources.test.mjs`: a v2 run with a 7-column `## Sources` table keeps
  its digest across a readiness-only flip (`evidence_ready` ->
  `reference_only`, Markdown + `sources.json` together); a content change still
  moves the digest.
- [x] 1.3 A v1 run (state field 1) keeps the legacy behavior: the same
  readiness flip moves the digest; assert the digest is byte-identical to the
  legacy computation.

## 2. Implementation

- [x] 2.1 `state.mjs`: `newState` sets `basis_digest_version: 2`;
  `validateState` accepts an absent field or 1/2.
- [x] 2.2 `digest.mjs`: `canonicalBasisText(text, version)` implements the v2
  header-driven `readiness` canonicalization and keeps the v1 branch; fall back
  to v1 if the header/column is absent.
- [x] 2.3 `basisDigest(runDir)` reads the state version (absent -> 1) and calls
  the canonicalizer; no other gate changes.

## 3. Contract and docs

- [x] 3.1 Update the `simulation-basis` digest requirement via the delta spec.
- [x] 3.2 Add `basis_digest_version` to `docs/design/50-run-state.md` and the
  advance/digest note.
- [x] 3.3 Add/update the `docs/spec-trace.md` row for the digest requirement.

## 4. Verify and close

- [x] 4.1 Run the new tests, `pnpm verify`, `pnpm test`, `pnpm openspec:check`.
- [x] 4.2 Probe the two real Bases (`runs/case-acme-lead`,
  `runs/case-acme-ai-cost`) on a `/tmp` copy with version 2: readiness flip
  stable, content change moves; leave the runs untouched and record the
  result.
- [x] 4.3 Run `bsim digest` on the published T-016 run and confirm it is still
  `56b7261c…` (legacy version 1); `structure`/`final` still PASS.
- [x] 4.4 Fill the Delivery Record, archive, update the card, commit.

## Delivery Record

- 外部行为: new runs carry `basis_digest_version: 2`; a readiness-only source
  promotion leaves their 7-column Basis digest byte-identical, while a content
  change still moves it. A state with version 1 or no field keeps the legacy
  positional digest, so every historical authorized digest is unchanged.
- 影响面: `packages/bizsim-pack/src/lib/digest.mjs` (versioned canonicalizer,
  state lookup), `packages/bizsim-pack/src/lib/state.mjs` (`newState` writes 2;
  `validateState` accepts absent/1/2), the simulation-basis delta,
  `docs/design/50-run-state.md`, the spec-trace proof row, and three tests in
  `state.test.mjs` / `sources.test.mjs`. No run-schema bump, no migration, no
  published-run rewrite.
- 实际跑了什么: `node --test tests/lib/state.test.mjs tests/lib/sources.test.mjs`
  19/19; `pnpm test` 340/340; `pnpm verify` 9/9. `/tmp` copy probe of both real
  7-column Bases: `case-acme-lead` v2 digest stable on a readiness flip
  (`09762934…`), content change moves, v1 stays `56b7261c…` and moves to
  `d26103a4…`; `case-acme-ai-cost` v2 stable (`259b2d67…`), v1 stays
  `0c1bce74…` and moves to `5fbd9afb…`. The published `case-acme-lead` is
  untouched: `bsim digest` still `56b7261c…`, `structure`/`final`/`authorize`/
  `trace` PASS, no field (legacy version 1).
- 未执行的检查: no migration of existing states; no v2 re-authorization or
  re-publish of an existing run; no full end-to-end v2 run (the probe covers the
  digest and the gates only); no browser check.

## Deviation Register

- The first `newState` insertion did not match because of formatting; the field
  was inserted separately and covered by the failing red test before the full
  suite. No behavioral deviation.
