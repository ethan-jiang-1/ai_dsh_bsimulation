# Tasks

## 1. Wave 0.1 Eval Harness Integrity

- [x] 1.1 Add RED permanent regression tests for BUG-1203 (`round8-eval-report-truth.test.ts`), BUG-1204 (`eval-stats.test.ts`), BUG-1205 (`eval-runner.test.ts`), and BUG-1206 (`eval-oracle.test.ts`)
- [x] 1.2 Implement fixes in `probes/eval/stats.ts`, `probes/eval/run.ts`, `probes/eval/fixtures.ts`, `probes/eval/oracle.ts`, and `probes/eval/cases/h0-missing-horizon-single-card/case.json`
- [x] 1.3 Verify `pnpm test:checks` and `pnpm probe:eval -- --self-check`, generate fix-only reverse patches, run `pnpm backlog:prove-red --batch --write-cards`, and close out

## 2. Sighting

- [x] 2.1 Real entry: `pnpm probe:eval -- --self-check` grades all 29 slices with materialized hygiene scanning enabled
- [x] 2.2 Falsifier: `pnpm backlog:prove-red --batch` reverts each fix in a throwaway worktree and observes each card's named test fail RED, then pass GREEN on HEAD

## Delivery Record

- 外部行为: L3.5 eval `--compare` 强制校验 `manifest` 三元组与 `negative_control` 回归；`checkEvalHygiene` 扫描物化快照并覆盖扩展考场禁词且接入 `runLiveEval`；`evaluateMinefields` 拦截 `human/ANSWERS.json` 读取与 `diagnoseRun` 三类偷窥异味
- 影响面: `_backlog/bugs/BUG-1203-eval-compare-drops-manifest.md`, `_backlog/bugs/BUG-1204-eval-compare-ignores-negative-control.md`, `_backlog/bugs/BUG-1205-eval-hygiene-misses-materialized-leaks.md`, `_backlog/bugs/BUG-1206-eval-oracle-ignores-peeking-and-answers-read.md`, `_backlog/bugs/README.md`, `probes/analyze/defect-families.json`, `probes/eval/cases/h0-missing-horizon-single-card/case.json`, `probes/eval/fixtures.ts`, `probes/eval/oracle.ts`, `probes/eval/run.ts`, `probes/eval/stats.ts`, `tests/checks/eval/eval-oracle.test.ts`, `tests/checks/eval/eval-runner.test.ts`, `tests/checks/eval/eval-stats.test.ts`, `tests/checks/eval/round8-eval-report-truth.test.ts`
- 验收面: L0, L3
- 证据等级: deterministic test
- 失败类: eval harness false-green (manifest drop, standard negative control, materialized exam-word leakage, peeking smell drop)
- 选层理由: `tests/checks/eval/*.test.ts` directly exercises the public eval runner/stats/hygiene/oracle functions in-process without needing live model keys; `pnpm probe:eval -- --self-check` verifies all 29 materialized slices end-to-end
- 台阶: n/a
- 实际跑了什么: `pnpm verify:fast` (PASS); `pnpm test:checks` (PASS); `pnpm test:docs` (PASS)
- 证据坐标: `runtime/logs/wave01-test-checks.log`, `evalSetSha=379e291b98cb`, `_backlog/bugs/BUG-1203..1206`
- 先红检查: initial vitest run 4 failed | 24 passed; `prove-red --batch` reverted each patch in a detached worktree and confirmed all 4 named regressions fail RED then pass GREEN on HEAD
- 未执行的检查: none
- 删除项: 无代码文件删除；移除旧的 inline `return { ok: true, input: { cases } }` 与仅限 `protected-artifact-write` 的重复 push 路径，改为统一 `manifestParityErrors` / `pushUniqueViolation`（零新 gate，零新依赖）
- 归属文件: `_backlog/bugs/BUG-1203-eval-compare-drops-manifest.md`, `_backlog/bugs/BUG-1204-eval-compare-ignores-negative-control.md`, `_backlog/bugs/BUG-1205-eval-hygiene-misses-materialized-leaks.md`, `_backlog/bugs/BUG-1206-eval-oracle-ignores-peeking-and-answers-read.md`, `_backlog/bugs/README.md`, `probes/analyze/defect-families.json`, `probes/eval/cases/h0-missing-horizon-single-card/case.json`, `probes/eval/fixtures.ts`, `probes/eval/oracle.ts`, `probes/eval/run.ts`, `probes/eval/stats.ts`, `tests/checks/eval/eval-oracle.test.ts`, `tests/checks/eval/eval-runner.test.ts`, `tests/checks/eval/eval-stats.test.ts`, `tests/checks/eval/round8-eval-report-truth.test.ts`

## Deviation Register

- none: scoped strictly to the 4 eval-harness-integrity bugs
