# Proposal: case-portability

> **Archive status: partially superseded (2026-10-30).** History, not current
> authority. The digest-match compatibility unit was revised by D69: a
> same-schema case may continue after `bsim accept-pack`, and a different schema
> fails closed. The v10 identity and relocatable entry survive. See
> [STATUS.md](../STATUS.md).

## Why

A case still depends on the machine that created it. Its `bin/bsim` contains an
absolute path to the pack, `created_with` is recorded but never checked, and a
closed run and a published run share `accepted_working_view`. Moving a case to
another path or home either breaks the entry or runs a different pack silently.

## What Changes

- A v10 run records `agent_pack {name, version, digest}` in `state.json` and
  `RUN_RECORD.md`; the digest covers the agent/CLI surface, not docs or data.
- `bsim status` warns and `bsim check --gate pack` fails on a pack mismatch;
  write commands (`advance`, `decide`, `publish`, `rerun`, `brief --write`,
  `calc`) fail closed. A v9 run is unpinned and reported as legacy, not passed.
- `bin/bsim` resolves `BSIM_PACK`, then `bsim` on `PATH`, then the repository
  fallback; no absolute path is written. `bsim list/index` resolves
  `BSIM_CASES` before `./runs`.
- `advance --to closed` writes `closed_unpublished`; only `publish` writes
  `accepted_working_view`. The compass and labels distinguish the two.
- Publish/trace messages state that the session log is local execution evidence;
  no raw log is copied into the case, and no absolute publish path is appended.
- 明确不做：copying the CLI into the case, multi-tenant/shared Web, copying the
  session log, in-place migration of v9 runs, and a second state writer.

## Capabilities

### New Capabilities

- none: `run-protocol` owns identity/state and `run-gates` owns the gate/publish
  evidence.

### Modified Capabilities

- `run-protocol`: agent-pack identity and compatibility, relocatable case entry,
  configurable case root, and the `closed_unpublished` status.
- `run-gates`: the `pack` gate and the publish/status distinction.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/paths.mjs`, `init.mjs`,
  `state.mjs`, `navigation.mjs`, `publish.mjs`, `lib/gates/pack.mjs`,
  `lib/gates/index.mjs`, `scripts/bsim/*`, `workspace/AGENTS.md`,
  `workspace/templates/run/reference/OPERATIONS.md`.
- Compatibility: new runs are `run_schema_version: 10`; v9 runs remain current
  for their own contract and are unpinned for this one. No migration.
- Acceptance: a moved case runs with a compatible pack; a mismatched pack fails
  closed; a closed-unpublished run is not shown as published.

## Decomposition

- source_issue: `2026-10-25-case-portability`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one coherent "case can move" contract; pin, relocatable entry,
  status, and evidence boundary are reviewed together because each alone still
  leaves the case non-portable.
- not_split_because: a relocatable bin without a pin still runs the wrong code;
  a pin without a portable bin still cannot start the case; a status split
  without the evidence boundary still overclaims publication.
- landing_order: pack identity/pin -> relocatable bin -> closed_unpublished ->
  pack gate -> docs.

## Change Focus

- primary owner: `run-protocol` state/identity, with one gate in `run-gates`
- seam: state
- bounded question: can a case leave its creating checkout and still be run, or
  be refused for a reason a human can act on?
- adjacent contracts: `run-gates` (pack gate), `deployment` (data root),
  `distribution` (artifact version)
- evidence seam: a temp case moved outside the repository + a mismatched pack
- not in scope: code copy, multi-tenant Web, raw session-log copy, v9 migration
- triggered policies: openspec/policies/human-decision-boundaries.md, openspec/policies/evidence-and-claims.md

## Approval

- approver: human: bowhead
- date: 2026-10-25
- decision: approved
- conditions: approved with the 2026-10-25 closeout plan; cross-machine handoff
  only, no shared-Web tenancy, no npm publish
- decision_id: D59

## Routing

- class: protected
- single home: `openspec/specs/run-protocol/spec.md` + one `run-gates` delta
- discovery entry: `bsim status` / `bsim check --gate pack`
- earliest capture layer: `init` + `state.validateState`
