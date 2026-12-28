# Tasks

## 1. Pending ask is a legal stage-slice terminal

- [x] 1.1 Add red tests in `tests/checks/eval/eval-organic-and-explain.test.ts`: `endsOnPendingAsk` true on an unanswered last `ask_user_question` call, false on answered/normal-end/other-tool; `allowPendingAsk` opt-in; `requiredAskPatterns` matches question+header and fails closed; a missing required ask pattern is `spec-violation`.
- [x] 1.2 Implement `endsOnPendingAsk`, `allowsPendingAsk`, `evaluateRequiredAskPatterns` in `probes/eval/organic.ts`; wire `runWebProfileTurn` early stop + `pendingAsk` through `probes/eval/run.ts`; only opt-in organic slices end early.
- [x] 1.3 Update `probes/eval/cases-organic/organic-basis-conflicting-margin/case.json` and `organic-h0-missing-horizon/case.json`: `allowPendingAsk: true`; drop h0 `validateHitlAnswers` + `hitlAnswers`; add `requiredAskPatterns: ["horizon|gross margin"]`.
- [x] 1.4 Record the rule in `docs/engineering/evaluation.md` and `probes/eval/README.md` (pending ask is a legal terminal state; not a timeout).

## 2. Sighting

- [x] 2.1 Real entry: `pnpm probe:eval -- --self-check --track organic` → PASS 7 slices; `pnpm probe:eval -- --self-check` (legacy) → PASS 29, `PINNED_LEGACY_SHA` unchanged; targeted eval checks PASS; `pnpm verify:fast` PASS.
- [x] 2.2 Falsifier: revert `probes/eval/organic.ts` + `run.ts` (keep the new tests) → `1 failed | 9 passed`; restore → 10/10 green. `requiredAskPatterns` miss → `spec-violation`; legacy SHA unchanged.

## Delivery Record

- 外部行为: 声明 `allowPendingAsk: true` 的 organic stage slice 在未回答的 `ask_user_question` 处提前结束轮询（不再等 180s），按 writes/gates/patterns 正常判分；`organic-h0-missing-horizon` 去掉隐藏 `hitlAnswers`/`validateHitlAnswers`，改用 `requiredAskPatterns`；未 opt-in 的 slice 与 legacy 29 条不变。
- 影响面: `probes/eval/organic.ts`, `probes/eval/run.ts`, `probes/eval/cases-organic/organic-basis-conflicting-margin/case.json`, `probes/eval/cases-organic/organic-h0-missing-horizon/case.json`, `tests/checks/eval/eval-organic-and-explain.test.ts`, `tests/checks/eval/eval-runner.test.ts`, `docs/engineering/evaluation.md`, `probes/eval/README.md`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: eval harness terminal semantics / timeout misclassification
- 选层理由: deterministic unit tests are the lowest seam that sees the terminal detection and grading; a credentialed live `probe:eval` is a controlled observation, not a gate.
- 台阶: n/a
- 实际跑了什么: `pnpm exec vitest run tests/checks/eval/eval-organic-and-explain.test.ts`（10/10 PASS）；`pnpm probe:eval -- --self-check --track organic`（PASS 7, evalSetSha=39178afcfba1）；legacy `pnpm probe:eval -- --self-check`（PASS 29, 84ffbc3ae624）；`pnpm test:checks`（1092/1092 PASS；首跑有一次 `fresh-start` 60s 超时，单文件重跑 20/20 后全量复跑绿）；`pnpm test:docs`（159 PASS）；`pnpm verify:fast`
- 证据坐标: `probes/eval/organic.ts` (`endsOnPendingAsk` / `allowsPendingAsk` / `evaluateRequiredAskPatterns`); `probes/eval/run.ts` (`stopOnPendingAsk`, `pendingAsk`); `probes/eval/cases-organic/organic-basis-conflicting-margin/case.json`; `probes/eval/cases-organic/organic-h0-missing-horizon/case.json`; `tests/checks/eval/eval-organic-and-explain.test.ts`, `tests/checks/eval/eval-runner.test.ts`
- 先红检查: 回滚 `probes/eval/organic.ts` + `probes/eval/run.ts` 的实现（保留新测试）后同一文件 `1 failed | 9 passed`（`endsOnPendingAsk` 未定义）；恢复实现后 10/10 绿。
- 未执行的检查: none
- 删除项: 删掉 organic-h0 的隐藏 `hitlAnswers` / `validateHitlAnswers` 依赖与 eval 的「把 pending ask 记成 trial-timeout」假设；没有新增 gate。
- 归属文件: `probes/eval/organic.ts`, `probes/eval/run.ts`, `probes/eval/cases-organic/organic-basis-conflicting-margin/case.json`, `probes/eval/cases-organic/organic-h0-missing-horizon/case.json`, `tests/checks/eval/eval-organic-and-explain.test.ts`, `tests/checks/eval/eval-runner.test.ts`, `docs/engineering/evaluation.md`, `probes/eval/README.md`

## Deviation Register

- none: no deviation from the issue's change map.
