# Proposal: state-writer-concurrency

## Why

FAQ 24's T5 asks for a data-isolation proof wherever a plugin persists state. Two
assertions have no end-to-end proof: that two writers on one case serialize
without a lost update, and that one `bsim setup` only creates the home paths it
declares. Today the cross-process lock is proven only at the unit level
(`withLock` with a stale and a live writer in one process), and the home tree is
only checked for "the pack tree was not modified".

## What Changes

- A deterministic two-process test: a holder keeps the case lock past the wait
  window, a second `bsim advance` fails closed with the lock error and leaves
  `state.json` unchanged; after the holder releases, the same advance succeeds
  and `revision` advances by exactly one.
- A home-diff test: setup's new paths must stay inside `profiles/`, `bizsim/`,
  and `workspace-documents/`.
- `run-protocol`'s single-writer requirement gains the serialization clause and
  two scenarios.
- 明确不做：no new lock mechanism, no new state field, no `bsim home-inventory`
  command, and no change to the 2 s wait window.

## Capabilities

### New Capabilities

- none: `run-protocol` owns the single state writer.

### Modified Capabilities

- `run-protocol`: a concurrent writer waits, then fails closed; `revision`
  advances exactly once per accepted write.

## Impact

- Owner files: `tests/cli/concurrency.test.mjs` (new),
  `tests/fixtures/lock-holder.mjs` (new), `tests/cli/setup-data.test.mjs`,
  `docs/guides/67-dsh-pack-conformance.md`, and `docs/spec-trace.md`.
- Compatibility: no product behavior changes; this change proves and names
  behavior that already exists.
- Acceptance: the two tests pass, the lock-failure path names the lock, and the
  home diff names any path outside the whitelist.

## Decomposition

- source_issue: `2026-10-28-data-isolation-proof`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one isolation contract; a lost update and an undeclared home
  write are the two ways a plugin leaks across cases/installs.
- not_split_because: the failure path and the home whitelist share the same
  "nothing outside the declared scope" question and one proof table row.
- landing_order: requirement -> concurrency test -> home diff -> proof table.

## Change Focus

- primary owner: `run-protocol` single writer
- seam: protocol
- bounded question: what happens when two writers hit one case, and what does
  setup leave in the home?
- adjacent contracts: `deployment` (setup home)
- evidence seam: a spawned lock holder plus a real `bsim advance`; a fake-dsh
  setup with a before/after path walk
- not in scope: racing N advances for speed, full home inventory
- triggered policies: openspec/policies/evidence-and-claims.md

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/specs/run-protocol/spec.md` ("state.json has exactly
  one writer")
- discovery entry: `bsim advance` under contention; `bsim setup`
- earliest capture layer: the per-case lock and the setup home writes
