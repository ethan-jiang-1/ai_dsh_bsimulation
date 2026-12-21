# Tasks

## 1. Hostile-artifact gate totality

- [x] 1.1 Red tests: restore the `state.json missing` matrix row; add `state.json missing is rejected without leaking the run dir` and `checkBrief returns data when ASSESSMENT.md is a directory`.
- [x] 1.2 Fix `readState`'s missing message (drop runDir) and let `checkBrief` turn `isArtifactReadError` into `{ok:false, errors}`.
- [x] 1.2b Sweep the sibling gates: add `gates/gate-data.ts` `gateData` and wrap assessment / authorize / frame / review / sources; add the `isArtifactReadError` branch to checkFinal; add the `direct gate functions stay total on the hostile artifacts` test.
- [x] 1.3 Register the `hostile-artifact-gate-totality` family in `probes/analyze/defect-families.json`.
- [x] 1.4 Run the affected tests, `pnpm test:spec`, `pnpm test:e2e`, `pnpm test:checks`, and `pnpm verify`.

## 2. Sighting

- [x] 2.1 Real entry: the hostile-artifact matrix drives `runGate` for brief/final/pev/all and direct `checkBrief`; both new card tests fail before the fix and pass after.
- [x] 2.2 Falsifier: restoring the old `readState` message makes the BUG-857 test red; restoring the old `checkBrief` catch makes the BUG-858 test red.

## Delivery Record

- 外部行为: hostile-artifact gate 读取返回 contained data：`state.json` 缺失时错误为 `state: state.json is missing`（无 runDir）；`checkBrief(runDir)` 对目录 ASSESSMENT.md 返回 `{ok:false, errors}` 而不抛；矩阵恢复 state.json missing 行并新增两条按卡回归。
- 影响面: `packages/bizsim-pack/src/lib/state.ts`, `packages/bizsim-pack/src/lib/gates/brief.ts`, `packages/bizsim-pack/src/lib/gates/gate-data.ts`, `packages/bizsim-pack/src/lib/gates/assessment.ts`, `packages/bizsim-pack/src/lib/gates/authorize.ts`, `packages/bizsim-pack/src/lib/gates/final.ts`, `packages/bizsim-pack/src/lib/gates/frame.ts`, `packages/bizsim-pack/src/lib/gates/review.ts`, `packages/bizsim-pack/src/lib/gates/sources.ts`, `tests/lib/gates/hostile-artifact-matrix.spec.ts`, `tests/cli/commands-errors.spec.ts`, `tests/cli/concurrency.e2e.ts`, `tests/lib/run/lock-internals.spec.ts`, `probes/analyze/defect-families.json`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: gate error path leak / gate throw on hostile artifact
- 选层理由: both regressions are in-process specs over the real gates; the CLI/e2e wording assertions were updated where they pinned the old text. No browser or model involved.
- 台阶: 2
- 实际跑了什么: `pnpm exec vitest run --config vitest.config.ts tests/lib/gates/hostile-artifact-matrix.spec.ts` = 4 tests passed; `pnpm test:spec` = 158 files / 1593 tests; `pnpm test:e2e` = 65 files / 610 tests; `pnpm test:checks` = 105 files / 870 tests; `pnpm verify` = 32 gates PASS.
- 证据坐标: `tests/lib/gates/hostile-artifact-matrix.spec.ts`, `packages/bizsim-pack/src/lib/state.ts`, `packages/bizsim-pack/src/lib/gates/brief.ts`, `packages/bizsim-pack/src/lib/gates/gate-data.ts`
- 先红检查: 两条新回归在修复前红（`state.json missing is rejected without leaking the run dir` 见 runDir 泄漏；`checkBrief returns data when ASSESSMENT.md is a directory` 抛 ArtifactReadError）；恢复旧 message / 旧 catch 会再红，`prove-red` 用每卡 reverse patch 复现。
- 未执行的检查: `pnpm test:mutants`, `pnpm verify:ci` (not required for this change).

## Deviation Register

- deviation: 旧文案断言共 3 处（`tests/cli/commands-errors.spec.ts`, `tests/lib/run/lock-internals.spec.ts`, `tests/cli/concurrency.e2e.ts`）原本匹配 `/state\.json missing/`，已放宽为 `/state\.json (?:is )?missing/` 以匹配去掉路径后的新文案。
