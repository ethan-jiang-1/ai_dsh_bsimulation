# Proposal: 2026-10-22-check-failure-audit-row

## Why

A standalone `bsim check <run> --gate <g>` that fails exits 1 with named errors
but writes nothing to `logs/checks.md`; only `init`, `advance`, and `publish`
append to the ledger (`scripts/bsim/commands/check.mjs` never calls
`appendCheckLog`). A run bundle therefore carries no record of a failed
inspection, and the reproduce-from-the-bundle loop has a hole exactly where it
hurts. Observed on `runs/sample-2` during the fresh-agent sweep
(`_backlog/_archive/research/2026-10-22-fresh-agent-sweep/2026-10-22-fresh-agent-sweep.md`, dimension 6).

## What Changes

- A failing standalone `bsim check` appends one FAIL row to `logs/checks.md`
  under the gate name `check:<gate>`, with the named errors.
- A passing `check` appends nothing (`advance` already records gate results at
  transition time; exploratory `--gate all` runs must not spam the ledger).
- `check` still never writes `state.json` or `CURRENT.md`; docs stop saying
  "check is read-only" and state the precise writer set instead.
- 明确不做：no second ledger or event stream, no change to gate evaluation
  itself, no rows for passes.

## Capabilities

### New Capabilities

- none.

### Modified Capabilities

- `run-protocol`: a failing standalone check is audited in the bundle.

## Impact

- Owner files: `packages/bizsim-pack/scripts/bsim/commands/check.mjs`,
  `docs/design/50-run-state.md`, `docs/design/70-feedback-and-traces.md`,
  `packages/bizsim-pack/workspace/AGENTS.md`, `docs/spec-trace.md`.
- Compatibility: existing bundles gain rows only when a check actually fails;
  no state schema change; `logs/checks.md` stays append-only.
- Acceptance: `pnpm verify`, `pnpm test`, `pnpm openspec:check`.

## Decomposition

- source_issue: `2026-10-22-check-failure-no-trace`
- change_count: 1
- why_this_many: one observable behavior in one capability (`run-protocol`),
  one landing, one red test
- not_split_because: the doc writer-table corrections describe the same
  contract this change creates; splitting them would publish a table that
  disagrees with the code in between
- landing_order: 1/1

## Change Focus

- primary owner: `bsim` CLI check command
- seam: protocol
- bounded question: which product-gate observations are recorded in
  `logs/checks.md`, and by which commands
- adjacent contracts: run-protocol advance/publish audit rows; 70-doc artifact
  table
- evidence seam: `tests/cli.test.mjs` (CLI child process, real bundle)
- not in scope: gate semantics, ledger format changes, session/trace surfaces
- triggered policies: `openspec/policies/evidence-and-claims.md` (a FAIL row is
  evidence of a failure, not of its cause)

## Approval

- approver: user instruction (2026-10-22 sweep follow-up: P1 "check 失败落账")
- date: 2026-10-22
- decision: approved
- conditions: append-only; no state writes; passes stay unlogged

## Routing

- level: L3
- owner files: `packages/bizsim-pack/scripts/bsim/commands/check.mjs`
- single home: the check command module (CLI layer, not the gate library)
- discovery entry: `bsim check <run> --gate <g>` failing
- earliest capture layer: CLI test asserting the FAIL row
