# Tasks

## 1. Red tests

- [ ] 1.1 `state.test.mjs`: `newState` carries `basis_digest_version: 2`;
  `validateState` accepts 1 and 2 and rejects 3; a state without the field
  reads as legacy.
- [ ] 1.2 `sources.test.mjs`: a v2 run with a 7-column `## Sources` table keeps
  its digest across a readiness-only flip (`evidence_ready` ->
  `reference_only`, Markdown + `sources.json` together); a content change still
  moves the digest.
- [ ] 1.3 A v1 run (state field 1) keeps the legacy behavior: the same
  readiness flip moves the digest; assert the digest is byte-identical to the
  legacy computation.

## 2. Implementation

- [ ] 2.1 `state.mjs`: `newState` sets `basis_digest_version: 2`;
  `validateState` accepts an absent field or 1/2.
- [ ] 2.2 `digest.mjs`: `canonicalBasisText(text, version)` implements the v2
  header-driven `readiness` canonicalization and keeps the v1 branch; fall back
  to v1 if the header/column is absent.
- [ ] 2.3 `basisDigest(runDir)` reads the state version (absent -> 1) and calls
  the canonicalizer; no other gate changes.

## 3. Contract and docs

- [ ] 3.1 Update the `simulation-basis` digest requirement via the delta spec.
- [ ] 3.2 Add `basis_digest_version` to `docs/design/50-run-state.md` and the
  advance/digest note.
- [ ] 3.3 Add/update the `docs/spec-trace.md` row for the digest requirement.

## 4. Verify and close

- [ ] 4.1 Run the new tests, `pnpm verify`, `pnpm test`, `pnpm openspec:check`.
- [ ] 4.2 Probe the two real Bases (`runs/case-acme-lead`,
  `runs/case-acme-ai-cost`) on a `/tmp` copy with version 2: readiness flip
  stable, content change moves; leave the runs untouched and record the
  result.
- [ ] 4.3 Run `bsim digest` on the published T-016 run and confirm it is still
  `56b7261c…` (legacy version 1); `structure`/`final` still PASS.
- [ ] 4.4 Fill the Delivery Record, archive, update the card, commit.

## Delivery Record

- 外部行为: filled at landing.
- 影响面: filled at landing.
- 实际跑了什么: filled at landing.
- 未执行的检查: filled at landing.

## Deviation Register

- none yet.
