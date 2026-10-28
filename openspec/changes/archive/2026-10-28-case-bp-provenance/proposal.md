# Proposal: case-bp-provenance

## Why

A case freezes its BP into `input/BP.md` and records `bp_sha256`, but nothing
records which file it came from. The data card can answer "is this copy intact"
and not "which BP is this". FAQ 24's "user content keeps a reference plus a
version or hash" is only half met: we keep the hash and the bytes, not the name.

## What Changes

- `bsim init` writes `input/BP.source.json` next to the frozen copy with
  `schema: 1`, `name` (basename only), `sha256`, and `captured_at`.
- The note never records an absolute path; the digest stays the identity and the
  name is a human label.
- The `run-protocol` spec gains one requirement: a frozen BP copy names its
  source; an old case without the note stays readable.
- 明确不做：no new `state.json` or `RUN_RECORD.md` field, no structure-gate
  requirement, no `run_schema_version` bump, no backfill, and no reverse lookup
  from a hash to a path.

## Capabilities

### New Capabilities

- none: `run-protocol` owns the BP freeze.

### Modified Capabilities

- `run-protocol`: the frozen BP copy carries a provenance note.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/init.mjs`,
  `tests/lib/core/run-record.test.mjs` (or the init seam),
  `docs/design/80-case-data.md`, `packages/bizsim-pack/README.md`, and
  `docs/spec-trace.md`.
- Compatibility: additive artifact; an existing case without the note is valid
  and no gate reads it.
- Acceptance: a new case's note names the basename and matches `bp_sha256`; an
  absolute input path never appears in the note; export/import keeps it.

## Decomposition

- source_issue: `2026-10-28-case-bp-provenance`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one additive artifact written by one command.
- not_split_because: the note must be written in the same atomic init as the
  frozen copy; a separate writer could disagree with it.
- landing_order: requirement -> red test -> `init.mjs` -> data card/README ->
  trace.

## Change Focus

- primary owner: `run-protocol` BP freeze
- seam: state
- bounded question: what does a frozen BP copy need to record about where it
  came from without leaking a machine path?
- adjacent contracts: `deployment` (case root), `distribution` (export)
- evidence seam: a temp init from an absolute BP path, then a case-wide scan for
  the path prefix
- not in scope: identity-record changes, gates, backfill
- triggered policies: openspec/policies/evidence-and-claims.md

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/specs/run-protocol/spec.md` ("BP and Basis are frozen")
- discovery entry: `bsim init` / `bsim status`
- earliest capture layer: `bsim init` reading the operator's BP path
