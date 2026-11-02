# Proposal: pack-hide-trajectory

## Why

Opening the product shows a **Trajectory** tab in the main tab row: the host's
turn-level event ledger and timing overview. It is not ours — the host's
`web-app` bundle registers `ui-trajectory` — and it is a debugging surface. The
people this product is for read the brief, the process, and the decision; a
technical ledger in their tab row only suggests they are missing something.

## What Changes

- `bsim setup` writes `- id: ui-trajectory` with `disabled: true` for a
  **dedicated** profile, next to the defaults it already owns.
- `bsim uninstall` removes that row while its text is unchanged, with the others.
- Shared profiles are untouched: the host default stands.
- 明确不做：disabling the row from the bundle patch (that would remove a host
  feature from every profile the pack joins, against D65); hiding it in our
  client (the tab is host-registered, not one of our slots).

## Capabilities

### New Capabilities

- none: `deployment` owns what a dedicated profile's patch contains.

### Modified Capabilities

- `deployment`: a dedicated profile also disables the host Trajectory row.

## Impact

- Owner files: `packages/bizsim-pack/scripts/bsim/commands/setup.mjs`,
  `packages/bizsim-pack/scripts/bsim/commands/uninstall.mjs`,
  `tests/installation/setup-doctor-boundaries.test.mjs`,
  `tests/cli/uninstall.test.mjs`, `docs/guides/66-standalone.md`,
  `docs/spec-trace.md`.
- Compatibility: a dedicated profile that already disabled or enabled the row by
  hand keeps its value; a shared profile is unchanged.
- Acceptance: `--dump-config` shows the row disabled after a dedicated setup, the
  shared path writes nothing, uninstall removes it, and the gates stay green.

## Decomposition

- source_issue: `2026-11-02-hide-trajectory-tab`
- change_count: 1
- this_change: 1/1
- carried_issues: none
- why_this_many: one observable behavior with two ends (write, take back) in one
  capability.
- not_split_because: writing the row without being able to remove it would repeat
  the residue defect the ownership change fixed.
- landing_order: pack-hide-trajectory

## Change Focus

- primary owner: `openspec/specs/deployment/spec.md`
- seam: config
- bounded question: which layer may remove a host tab, and who owns the answer?
- adjacent contracts: D65 (the bundle is a polite guest), D91 (evidence-based
  ownership), `ui-trajectory` as a host row
- evidence seam: `--dump-config` for the row, `tests/cli/uninstall.test.mjs` for
  the round trip, a page observation for the tab itself
- not in scope: bundle-level policy, client-side rendering, other host tabs
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/specs/deployment/spec.md`
- discovery entry: `docs/guides/66-standalone.md`
- earliest capture layer: the profile patch after `bsim setup`
