# Tasks

## 1. Red tests

- [x] 1.1 Unit: `phaseGates` matrix for quick/stress/decision and
      `runGates` aggregation.
- [x] 1.2 CLI: `stress_test` at `simulated` cannot reach `reviewed` without
      panel + PEV-A; the error names both and the phase stays `simulated`.
- [x] 1.3 CLI: `quick_review` at `simulated` still reaches `reviewed` without
      panel/PEV.
- [x] 1.4 CLI: `decide --owner operator` writes `operator`;
      `--owner robot` exits non-zero and appends nothing.

## 2. Implement

- [x] 2.1 `check.mjs`: `phaseGates(runType, target)` + `runGates(runDir, gates)`.
- [x] 2.2 `cli.mjs`: advance evaluates the set, logs/kills on the failed names.
- [x] 2.3 `run.mjs` + CLI: `--owner human|operator`, default `human`, reject
      unknown owners before writing.
- [x] 2.4 Docs: decisions template title, run-manual `--owner`, `50-run-state`
      command/invariant.

## 3. Verify and close

- [x] 3.1 `pnpm verify`, `pnpm test`, `openspec validate --strict`.
- [x] 3.2 Archive; update the issue and the audit progress table.

## Delivery Record

- 外部行为: `bsim advance` evaluates the run-type gate set (panel + PEV-A
  for stress_test/decision_review at `reviewed` and `closed`); a failure leaves
  state unchanged and names the failed gates. `bsim decide --owner operator`
  records `operator` instead of claiming `user`.
- 影响面: check.mjs, cli.mjs, run.mjs, run manual, decisions template,
  docs/design/50-run-state.md, tests/lib/gates.test.mjs, tests/cli.test.mjs.
- 实际跑了什么: red tests (3 failures: advance succeeded, provenance wrote
  `user`, phaseGates missing); then `pnpm test` 32/32; `pnpm verify` 9/9;
  `openspec validate --strict` valid; stress_test blocked at reviewed and
  blocked again at closed after a PEV-A regression; quick_review still advances.
- 未执行的检查: no live model run; no `trace`/`present` enforcement at close; no
  decision-type validation (separate changes).

## Deviation Register

- none: no deviation; one capability, two requirements, one landing
