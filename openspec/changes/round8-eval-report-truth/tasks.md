# Tasks

## 1. Eval report truth fixes

- [x] 1.1 Red tests landed in `tests/checks/eval/round8-eval-report-truth.test.ts` (registered in `tests/checks/README.md`)
- [x] 1.2 Fixes landed in `probes/eval/stats.ts` and `probes/eval/run.ts`
- [x] 1.3 Stale transcript filename assertions updated in `tests/checks/eval/eval-runner.test.ts`

## 2. Sighting

- [x] 2.1 Real entry: `pnpm exec tsx probes/eval/run.ts --compare` now exits 2 for malformed/empty reports; valid PASS/BLOCKED/INCONCLUSIVE tri-state unchanged
- [x] 2.2 Falsifier: `pnpm backlog:prove-red --batch BUG-1130 … BUG-1137` shows per-card RED→GREEN

## Delivery Record

- 外部行为: eval report comparison fails closed on unreadable/empty/duplicate reports, trial usage uses the canonical turn classifier, transcripts are per-report and collision-free, Bedrock judge ids are same-family refused, a disabled judge is accepted, and JSON carries the explicit `verdict`.
- 影响面: `probes/eval/stats.ts`, `probes/eval/run.ts`, `tests/checks/eval/round8-eval-report-truth.test.ts`, `tests/checks/eval/eval-runner.test.ts`, `tests/checks/README.md`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: eval report schema fail-open / statistical classification drift / transcript overwrite / same-family judge bypass
- 选层理由: in-process eval stats/runner checks (checks lane) see the report-input, dedupe, turn-end classification, model-family and transcript-name predicates directly; process-level CLI e2e would add only spawn cost for the same predicate.
- 台阶: 2
- 实际跑了什么: `pnpm exec vitest run --config vitest.config.ts tests/checks/eval/round8-eval-report-truth.test.ts tests/checks/eval/eval-stats.test.ts tests/checks/eval/eval-runner.test.ts` (3 files, 19 passed), `pnpm typecheck` (PASS), `pnpm verify:fast` (PASS), `pnpm backlog:prove-red --batch` (8/8 RED→GREEN). `pnpm test:checks` also ran: 108/114 files passed, 6 files / 7 tests failed (timeouts under load + 2 pre-existing: dev-incident PID assertion, stale mutants baseline after regenerated lib/types) — not caused by this change; see Deviation Register.
- 证据坐标: `tests/checks/eval/round8-eval-report-truth.test.ts`
- 先红检查: `pnpm backlog:prove-red --batch` after the checkpoint commit (RED on every card's own named test; GREEN on clean HEAD)
- 未执行的检查: `pack-artifact`, `pack-install`, `test:entry`, `test:e2e`, `test:coverage`, `test:mutants` (no shipped pack source moved)
- 删除项: the private `turn/end` branch in `summarizeTrialUsage` is deleted and delegated to the single-owner `classifyTurnEnd`; the `asRunInput` empty-array fallback is deleted.
- 归属文件: `probes/eval/stats.ts`, `probes/eval/run.ts`, `tests/checks/eval/round8-eval-report-truth.test.ts`, `tests/checks/eval/eval-runner.test.ts`, `tests/checks/README.md`

## Deviation Register

- ~ `pnpm test:checks`: 5 timeouts under parallel load (eval-self-check 120s budget, document-only ×2, fresh-start, worktree) and 2 pre-existing checks-lane failures (`dev-incident` recorded-PID assertion; stale mutants baseline digest after lib/types regeneration at 20:01 before this change) — same failures reproduce on untouched paths and are not treated as this change's evidence.
- none: all eight cards land inside their planned owner files without expanding scope.
