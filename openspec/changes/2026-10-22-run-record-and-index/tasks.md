# Tasks

## 1. Red tests

- [ ] 1.1 `tests/lib/run-record.test.mjs`: init writes the identity record; a
  record/state mismatch fails the structure gate; a legacy run has no record and
  is skipped by the record gate; `gateApplies` is false below `min_schema`.
- [ ] 1.2 `tests/cli.test.mjs`: `bsim list` sees two bundles and never marks a
  latest; `--json` is stable; `bsim index` writes a derived index and no state;
  a renamed directory warns; a legacy run is marked.

## 2. Implementation

- [ ] 2.1 `state.mjs`: `run_schema_version`/`created_with` in `newState`;
  optional validation for legacy; `CURRENT`/`statusOf` show the version.
- [ ] 2.2 `init.mjs`: read the pack version; write `RUN_RECORD.md` from the new
  template; keep the record write-once.
- [ ] 2.3 `gates/record.mjs` + `gates/structure.mjs`: cross-check the record
  against state for versioned runs; skip for legacy.
- [ ] 2.4 `check.mjs`: `GATE_MIN_SCHEMA`, `gateApplies`, version-aware
  `phaseGates`/`runGates`, and a `legacy` result that is never PASS.
- [ ] 2.5 `scripts/bsim/commands/runs.mjs` + `cli.mjs`: `list`/`index`, the
  question reader, the rename warning, and help text.
- [ ] 2.6 `checks/gates/workspace.mjs`: require `RUN_RECORD.template.md`.

## 3. Docs

- [ ] 3.1 `docs/design/50-run-state.md`, `docs/guides/61-run-playbook.md`,
  `workspace/AGENTS.md`, `workspace/NODES.md`, `packages/bizsim-pack/README.md`.
- [ ] 3.2 `docs/spec-trace.md`: one proof per added requirement.

## Delivery Record

- 外部行为: pending — fill with the actual record/list/index/legacy results.
- 影响面: pending — fill with the changed owner files and the compatibility result.
- 实际跑了什么: pending — fill with the exact commands and outputs.
- 未执行的检查: pending — fill with anything not run and why.

## Deviation Register

- none: pending — replace only if the implementation deviates from the proposal.
