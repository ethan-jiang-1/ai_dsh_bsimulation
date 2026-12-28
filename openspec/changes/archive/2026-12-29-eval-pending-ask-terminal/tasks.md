# Tasks

## 1. Pending ask is a legal stage-slice terminal

- [x] 1.1 Add red tests in `tests/checks/eval/eval-organic-and-explain.test.ts`: `endsOnPendingAsk` true on an unanswered `ask_user_question` (including a batched sibling call/result), false on an answered ask / after `turn/end` / other tool calls; `allowsPendingAsk` opt-in; `pollSettledTurn` stops before sleeping on an opt-in pending ask and keeps polling without it; the report trial row persists `pendingAsk`; a pending-ask terminal does not waive artifact requirements.
- [x] 1.2 Implement `endsOnPendingAsk` (DSH result correlation via `message.source.callId` / `message.toolCallId`) and `allowsPendingAsk` in `probes/eval/organic.ts`; extract `pollSettledTurn` and wire the early stop + `pendingAsk` through `probes/eval/run.ts`; persist `pendingAsk` on the report trial row.
- [x] 1.3 Update `probes/eval/cases-organic/organic-basis-conflicting-margin/case.json` and `organic-h0-missing-horizon/case.json`: `allowPendingAsk: true`; drop h0 `validateHitlAnswers` + `hitlAnswers` (hidden id), with no wording oracle added.
- [x] 1.4 Record the rule in `docs/engineering/evaluation.md` and `probes/eval/README.md` (pending ask is a legal terminal state; not a timeout).

## 2. Sighting

- [x] 2.1 Real entry: `pnpm probe:eval -- --self-check --track organic` → PASS 7 slices; `pnpm probe:eval -- --self-check` (legacy) → PASS 29, `PINNED_LEGACY_SHA` unchanged; targeted eval checks PASS; `pnpm verify:fast` PASS.
- [x] 2.2 Falsifier: revert the pending-ask implementation (`probes/eval/organic.ts` + `run.ts`) → the new test fails; restore → green. Legacy SHA unchanged. **No live model re-run: BLOCKED on missing credential.**

## Delivery Record

- 外部行为: 声明 `allowPendingAsk: true` 的 organic stage slice 在未回答的 `ask_user_question` 处提前结束轮询（不再等 180s），按 writes/gates/patterns 正常判分，report trial 行记 `pendingAsk: true`；`organic-h0-missing-horizon` 去掉隐藏 `hitlAnswers`/`validateHitlAnswers`；未 opt-in 的 slice 与 legacy 29 条不变。
- 影响面: `_backlog/issues/2026-12-28-round3-unanswered-ask.md`, `_backlog/research/2026-12-28-what-and-eval-round3-unanswered-ask/candidates/principle-gap-check.md`, `_backlog/research/2026-12-28-what-and-eval-round3-unanswered-ask/what-and-eval-round3-unanswered-ask.md`, `docs/engineering/evaluation.md`, `probes/eval/cases-organic/organic-basis-conflicting-margin/case.json`, `probes/eval/cases-organic/organic-h0-missing-horizon/case.json`, `probes/eval/organic.ts`, `probes/eval/README.md`, `probes/eval/run.ts`, `tests/checks/eval/eval-organic-and-explain.test.ts`, `tests/checks/eval/eval-runner.test.ts`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: eval harness terminal semantics / timeout misclassification
- 选层理由: deterministic unit tests are the lowest seam that sees the terminal detection, the poll early stop and the grading; a credentialed live `probe:eval` is a controlled observation, not a gate.
- 台阶: n/a
- 实际跑了什么: `pnpm verify:fast` (receipt HIT); `pnpm test:checks` (receipt HIT); `pnpm test:docs` (receipt HIT)
- 证据坐标: `probes/eval/organic.ts` (`endsOnPendingAsk` / `allowsPendingAsk`); `probes/eval/run.ts` (`pollSettledTurn`, `stopOnPendingAsk`, `pendingAsk` report field); `probes/eval/cases-organic/organic-basis-conflicting-margin/case.json`; `probes/eval/cases-organic/organic-h0-missing-horizon/case.json`; `tests/checks/eval/eval-organic-and-explain.test.ts`, `tests/checks/eval/eval-runner.test.ts`
- 先红检查: 回滚 `probes/eval/organic.ts` + `probes/eval/run.ts` 的实现（保留新测试）后同一文件红（`endsOnPendingAsk` 未定义）；恢复实现后 10/10 绿。
- 未执行的检查: none
- 删除项: 删掉 organic-h0 的隐藏 `hitlAnswers` / `validateHitlAnswers` 依赖与 eval 的「把 pending ask 记成 trial-timeout」假设；review 又撤掉了新增的 `requiredAskPatterns` 措辞 oracle；没有新增 gate。
- 归属文件: `_backlog/issues/2026-12-28-round3-unanswered-ask.md`, `_backlog/research/2026-12-28-what-and-eval-round3-unanswered-ask/candidates/principle-gap-check.md`, `_backlog/research/2026-12-28-what-and-eval-round3-unanswered-ask/what-and-eval-round3-unanswered-ask.md`, `docs/engineering/evaluation.md`, `probes/eval/cases-organic/organic-basis-conflicting-margin/case.json`, `probes/eval/cases-organic/organic-h0-missing-horizon/case.json`, `probes/eval/organic.ts`, `probes/eval/README.md`, `probes/eval/run.ts`, `tests/checks/eval/eval-organic-and-explain.test.ts`, `tests/checks/eval/eval-runner.test.ts`

## Deviation Register

- Deviation: the first review rejected `requiredAskPatterns` (gold-wording oracle) and a `last tool event`-only pending-ask detector. Removed the wording oracle; detection now looks for any unanswered `ask_user_question` after the last `turn/end` and reads DSH's `message.source.callId` result shape. Landed in `probes/eval/organic.ts` / `run.ts` / the h0 case. No spec or product change.
