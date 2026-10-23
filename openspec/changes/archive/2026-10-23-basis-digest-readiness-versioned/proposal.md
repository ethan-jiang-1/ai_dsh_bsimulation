# Proposal: basis-digest-readiness-versioned

## Why

`canonicalBasisText` intends to keep `readiness` out of the frozen Basis
digest, so a legal `reference_only -> evidence_ready` promotion (the
`research accept` path) does not silently invalidate an authorization. The
guard is `cells.length >= 8`, but the `sources` gate requires a 7-column
`## Sources` table; after stripping the edge pipes a conforming row has 7
cells, so the guard never fires. A readiness flip changes the digest
(`runs/case-acme-lead` and `runs/case-acme-ai-cost` both reproduce it),
and the run cannot re-authorize after `basis` without a rerun.

The T-016 run records the defect and the frozen digest in
`runs/case-acme-lead/basis/DIGEST.md`; the product bug is
`_backlog/issues/2026-10-23-basis-digest-readiness-guard-dead-code.md`.
Fixing the algorithm in place would change every historical authorized digest
and fail the `structure` gate on every post-simulation run, including the
published one.

## What Changes

- Add `state.basis_digest_version` (`1 | 2`; absent means 1). New runs get 2;
  existing runs stay 1 unless a migration explicitly changes them.
- For version 2, locate the `readiness` column by the `## Sources` header name
  and blank that cell before hashing. Version 1 keeps the legacy positional
  rule byte-for-byte, so historical digests and gates stay valid.
- Document the state field, the digest rule, and the compatibility boundary.
- Add regression tests: a 7-column v2 Basis keeps its digest across a
  readiness-only flip while a content change still moves it; a v1 Basis keeps
  the legacy behavior; `newState` is v2 and `validateState` accepts only 1|2.
- 明确不做：no run-schema bump, no retroactive rehash of published runs, no
  change to the source-ledger schema, no re-freeze of the T-016 Basis.

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `simulation-basis`: the Basis digest canonicalizes `readiness` for version 2
  and preserves version 1.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/digest.mjs`,
  `packages/bizsim-pack/src/lib/state.mjs`,
  `openspec/specs/simulation-basis/spec.md`,
  `docs/design/50-run-state.md`, `docs/spec-trace.md`,
  `tests/lib/sources.test.mjs`, `tests/lib/state.test.mjs`,
  `tests/cli.test.mjs` (state shape if asserted).
- Compatibility: a state without `basis_digest_version` is version 1; the
  computed digest, `authorize`, `structure`, `assessment`, and `pev` behavior
  for every existing run is unchanged. New runs are version 2.
- Acceptance: a 7-column v2 Basis keeps its digest across a readiness-only
  flip; a content change still changes it; v1 keeps the old digest; `pnpm
  verify`, `pnpm test`, and `pnpm openspec:check` are green.

## Decomposition

- source_issue: `2026-10-23-basis-digest-readiness-guard-dead-code`
- change_count: 1
- why_this_many: the version marker, canonicalizer, and its tests are one
  digest contract; splitting them would land a version no gate can bind.
- not_split_because: a version field without the canonicalizer is dead state;
  a canonicalizer without the version breaks historical digests.
- landing_order: 1 (independent; the brief change is already archived)

## Change Focus

- primary owner: `simulation-basis`
- seam: state
- bounded question: can a readiness-only source promotion leave a frozen
  Basis digest byte-identical without invalidating any historical digest?
- adjacent contracts: `run-protocol` (state field, no new phase or gate),
  `sources` (no schema change), `authorize`/`structure` (same comparison)
- evidence seam: the issue card's two-Basis probe; `basis/DIGEST.md` in the
  T-016 run; the 7-column `## Sources` table required by the `sources` gate
- not in scope: re-authorizing or re-publishing existing runs; changing the
  source ledger; hashing only structured JSON; a run-schema bump
- triggered policies: none: no vendor edit, no second state writer, no gate
  weakening, no host boundary change

## Approval

- approver: human: repository owner (session instruction, 2026-10-23)
- date: 2026-10-23
- decision: approved
- conditions: versioned digest; existing states default to version 1; no
  retroactive rehash; a 7-column readiness-only flip is stable for version 2;
  no run-schema bump; land with regression tests and archive.

## Routing

- level: L2
- owner files: as `## Impact`
- single home: `packages/bizsim-pack/src/lib/digest.mjs` for canonicalization;
  `openspec/specs/simulation-basis/spec.md` for the contract
- discovery entry:
  `_backlog/issues/2026-10-23-basis-digest-readiness-guard-dead-code.md` →
  this change → the `simulation-basis` spec
- earliest capture layer: `newState` (version 2) and the `digest`/`authorize`
  path
