# Proposal: 2026-10-22-run-record-and-index

## Why

A run is currently identified only by its directory basename. `state.json` has
no schema version, no created-with provenance, and no record; `bsim` has no
`list` or `index`, so continuation is filesystem archaeology and a new gate
cannot tell a current run from an old one. The live runs (`sample-1`,
`sample-2`, `acme-ai-cost`) must keep their original contract when later
issues add gates.

## What Changes

- `bsim init` writes a write-once `RUN_RECORD.md` identity table and sets
  `run_schema_version: 1` plus `created_with` in `state.json`.
- The structure gate cross-checks the record against state; a mismatch fails.
- `bsim list [runsRoot] [--json]` prints every bundle with phase, status, schema,
  updated_at, and the current question (or `(H0 pending)`); it never chooses a
  latest run.
- `bsim index [runsRoot]` regenerates `<runsRoot>/INDEX.md` as derived data; it
  never writes state.
- Gates carry a `min_schema`; a gate above a run’s version is reported as
  `legacy: skipped ... (requires vN)` and never counts as PASS. A run without a
  version is legacy and keeps the old gate set.
- A renamed directory is warned about; `run_id` stays the init slug, with no
  UUID in v1.
- 明确不做：no project baseline, no migration engine, no new evidence/source
  gates (I2+), no UI, no client changes.

## Capabilities

### New Capabilities

- none: `run-protocol` already owns run identity, state, and the CLI.

### Modified Capabilities

- `run-protocol`: a write-once run record, a version-aware gate set, `bsim list`,
  and a derived run index.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/state.mjs`, `init.mjs`,
  `check.mjs`, `gates/structure.mjs`, new `gates/record.mjs`,
  `scripts/bsim/cli.mjs`, new `scripts/bsim/commands/runs.mjs`,
  `workspace/templates/run/RUN_RECORD.template.md`, `workspace/templates/run/RUN.md`,
  `workspace/AGENTS.md`, `workspace/NODES.md`, `docs/design/50-run-state.md`,
  `docs/guides/61-run-playbook.md`, `docs/spec-trace.md`.
- Compatibility: new runs are v1; a run without `run_schema_version` is legacy
  and keeps its old gates; no state rewrite and no migration.
- Acceptance: the record/state cross-check, `bsim list`/`index`, the rename
  warning, and the legacy skip are covered by keyless tests; `pnpm verify`,
  `pnpm test`, and `pnpm openspec:check` stay green.

## Decomposition

- source_issue: `2026-10-22-run-identity-and-index`
- change_count: 1
- why_this_many: identity, record, list, index, and the version gate are one
  navigation contract; splitting them would create a record no one can query.
- not_split_because: an index without a record is stale; a record without a list
  is still archaeology; the version is the precondition for every later gate.
- landing_order: 1/1

## Change Focus

- primary owner: `run-protocol`
- seam: state
- bounded question: can a new agent identify, list, and continue a run without
  guessing the latest, while old runs keep their contract?
- adjacent contracts: `docs/design/50-run-state.md`, `docs/guides/61-run-playbook.md`;
  no new capability.
- evidence seam: `tests/lib/run-record.test.mjs` and `tests/cli.test.mjs`
  (record/state mismatch, no-latest list, derived index, legacy skip).
- not in scope: project baseline, migration, source/D-ID gates, UI.
- triggered policies: none: no policy file applies; this is a run-protocol
  record/index addition.

## Approval

- approver: user (direct instruction)
- date: 2026-10-23
- decision: approved
- conditions: follow the issue scope and `_backlog/methods/issues-to-openspec.md`;
  no vendor edits; keep the single state writer.

## Routing

- level: L2
- owner files: `packages/bizsim-pack/src/lib/state.mjs`,
  `packages/bizsim-pack/src/lib/init.mjs`,
  `packages/bizsim-pack/src/lib/check.mjs`,
  `packages/bizsim-pack/scripts/bsim/`, run templates, `docs/`.
- single home: `openspec/specs/run-protocol/spec.md`
- discovery entry: `_backlog/issues/2026-10-22-run-identity-and-index.md`
- earliest capture layer: a keyless test in `tests/lib/run-record.test.mjs`
