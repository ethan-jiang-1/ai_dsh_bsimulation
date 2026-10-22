# Tasks

## 1. Red tests

- [x] 1.1 `tests/lib/run-record.test.mjs`: init writes the identity record; a
  record/state mismatch fails the structure gate; a legacy run has no record and
  is skipped by the record gate; the phase matrix filters by version.
- [x] 1.2 `tests/cli/runs.test.mjs`: `bsim list` sees two bundles and never marks
  a latest; `--json` is stable; `bsim index` writes a derived index and no state;
  a renamed directory warns; a legacy run is marked.

## 2. Implementation

- [x] 2.1 `state.mjs`: `run_schema_version`/`created_with` in `newState`;
  optional validation for legacy; `CURRENT`/`statusOf` show the version.
- [x] 2.2 `init.mjs`: read the pack version; write `RUN_RECORD.md` from the run
  template; keep the record write-once.
- [x] 2.3 `gates/record.mjs` + `gates/structure.mjs`: cross-check the record
  against state for versioned runs; skip for legacy.
- [x] 2.4 `check.mjs`: `GATE_MIN_SCHEMA`, `gateApplies`, version-aware
  `phaseGates`/`runGates`, and a `legacy` result that is never PASS.
- [x] 2.5 `scripts/bsim/commands/runs.mjs` + `cli.mjs`: `list`/`index`, the
  question reader, the rename warning, and help text.
- [x] 2.6 `checks/gates/workspace.mjs`: require `RUN_RECORD.md`.

## 3. Docs

- [x] 3.1 `docs/design/50-run-state.md`, `docs/guides/61-run-playbook.md`,
  `workspace/AGENTS.md`, `workspace/NODES.md`, `packages/bizsim-pack/README.md`.
- [x] 3.2 `docs/spec-trace.md`: rows are added after the archive applies the
  delta, so the trace test never names a requirement the main spec lacks.

## Delivery Record

- 外部行为: `bsim init` writes `RUN_RECORD.md` and `run_schema_version: 1` /
  `created_with`; `bsim list`/`bsim index` enumerate runs without a latest;
  a legacy run reports `LEGACY`/`legacy: skipped` and is never PASS; a renamed
  directory is warned.
- 影响面: `state.mjs`, `init.mjs`, `check.mjs`, new `gates/record.mjs`,
  `gates/structure.mjs`, `scripts/bsim/{cli,args,commands/*}`, the run template,
  the run manual/NODES, `docs/design/50`, `docs/guides/61`, the pack README, and
  the tests. No vendor edits; no state rewrite; no second state source.
- 实际跑了什么: `pnpm test` — 212 pass, 0 fail; `pnpm verify` — 9/9 gates PASS;
  `pnpm openspec:check` — PASS; a manual smoke of `init` → record → `check
  --gate structure/record` → `list` → `index` on a temp bundle.
- 未执行的检查: no Web page probe (no UI in this change); no live-run migration
  (legacy runs are untouched by design); no model/session run.

## Deviation Register

- The record does not duplicate the decision question. Basis: a write-once
  record cannot hold a value that is only known at H0; `bsim list` reads
  `RUN.md` (`## Decision question`) and prints `(H0 pending)` for the init
  placeholder. Recorded in `design.md`; no other deviation.
