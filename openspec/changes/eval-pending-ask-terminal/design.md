# Design

## Context

- Touched plane: test harness only（`probes/eval` + `tests/checks/eval` + docs），零 runtime / prompt 改动。
- 数据：W2 报告（`runtime/evals/2026-12-28-w2-organic-after.json`）A1 后静态重分级 10/21、pass³ 2/7；11 个残余失败里 8 个 `wallMs > 180s`、7 个停在未回答的 `ask_user_question`、1 个 `wait_agent`；报告只标 2 个 `trial-timeout`（`run.ts:1094` 让 minefield 遮住 timeout）。
- 机制：`hitlAnswers` 只认 `horizon_target`（`validateOperatorAnswerBatch` 精确 id）；`readHeadlessAnswerBatch` 只在 `intake|framed` 生效；eval 没有 operator。H0/H1/H2 是产品硬门（skill 要求 Lead 必须问人）。
- Checked rejected: `R-023`（H1/H2 归人、禁止自动 `ANSWERS.json` / 无约束 LLM 冒充人 → 本卡不引入 operator 模拟器）、`R-054`（`n=1` 不算 ship gate、不建平行 harness → 继续用 DSH 原生 `probe:eval`）、`R-062`（无 ablation 不砍 prompt → 不改任何 prompt/skill）、`R-016`（不给 `ask_user_question` 传无界 timeout → 无关）。

## Goals / Non-Goals

- Goals: 让 opt-in 的 organic stage slice 在未回答的 `ask_user_question` 处提前结束轮询并按正常 oracle 判分（writes/gates/patterns 仍全部要过）；让 `organic-h0-missing-horizon` 不再依赖隐藏 id `horizon_target`；把这条语义写进 docs 与测试。
- Non-Goals: 不模拟 operator 自动答题；不改产品 prompt/skill/runtime；不改 `probes/eval/oracle.ts`/`fixtures.ts`/`cases/`（legacy pin）；不改 legacy 29 条；不新增 gate；不动 `plain-summary` fixture 文案。

## Decisions

1. **Pending ask 是终态信号，不是 timeout。** `endsOnPendingAsk(events)`：最后一个 `turn/end` 之后存在 `tool/call` `name === 'ask_user_question'`，其 `callId` 没有对应的 `tool/result`（结果 id 读 DSH 的 `data.message.source.callId` / `message.toolCallId` / `data.callId`）。同批的其它 call/result 不掩盖未回答的 ask。它放在 `probes/eval/organic.ts`（organic-only），不改 legacy `oracle.ts` 的字节。
2. **Opt-in 而非默认。** 只有 `case.json` 声明 `allowPendingAsk: true` 的 organic slice 才会在 `runWebProfileTurn` 的轮询里提前结束；未 opt-in 的 slice 行为完全不变。`allowsPendingAsk` 读 `caseSpec.allowPendingAsk === true`（`EvalCaseSpec` 有 index signature，不改 legacy type）。
3. **提前结束，但仍按正常 grade。** 把轮询抽成可单测的 `pollSettledTurn`（注入 `readSnapshot`）：opt-in slice 发现 pending ask 时把 `done = true`、返回 `pendingAsk: true`；这样 `outcome.timedOut` 为 false，`run.ts` 走正常 grade 路径，并把 `pendingAsk` 写进 report trial 行。没有「timeout 都算 pass」的旁路。
4. **h0 去隐藏键，不新增措辞 oracle。** 删 `validateHitlAnswers` + `hitlAnswers`。review 指出用 `requiredAskPatterns` 锁「horizon|gross margin」的措辞会把 gold 文案当契约，且 W2 的三个真实 h0 ask 都没在 question/header 里提这些词——已撤掉；h0 仍由 `expectAskUser: true` + `maxAskCards: 1` 要求一张问卡。
5. **只 opt-in 两个有实证的 slice。** `organic-basis-conflicting-margin`（H1 `basis_authorize`）与 `organic-h0-missing-horizon`（H0 ask）；其它 slice 不动，等有证据再说。
6. **文档内化。** `docs/engineering/evaluation.md` 与 `probes/eval/README.md` 记下 stage slice 的合法终态可以是 pending ask，以及它为什么不是 timeout。

## Alternatives

- **加 operator 模拟器自动答「推荐选项」** — 拒绝：`R-023` 明确 H1/H2 归人、禁止自动 `ANSWERS.json`；且会给 eval 再添一个隐藏 oracle。
- **把任何 timeout 都算 pass** — 拒绝：会放过真实的挂死与未达标的 artifacts。
- **只把 `hitlAnswers` 换成 `h0-frame`** — 拒绝：仍然是锁一个模型自己选的 id（W2 里就有 `h0-frame` / `h0_frame` 两种），且 H1 的 `basis_authorize` 仍在 `framed` 之后无解。
- **把 slice 的 `expectAskUser` 当作终态信号** — 拒绝：`expectAskUser` 是 h0 专用的「必须问」断言，basis 不要求必须问；新语义必须是独立 opt-in 字段。
- Promote to openspec/rejected/: no (local harness correction; no new durable rejected route)

## Risks / Trade-offs

- 提前结束可能让模型「问到一半就结束」被当成完成：缓解——grade 仍检查 writes/gates/patterns（pending-ask 不豁免任何 artifact 要求，单测覆盖）；opt-in 只给两个 slice；未 opt-in 不变。
- `allowPendingAsk` 是 organic-only 字段（不进 legacy `EvalCaseSpec` 的具名字段）：由 `organic.ts` 的 helper 读取，legacy 类型与 `PINNED_LEGACY_SHA` 不变。
- organic `evalSetSha` 会变化（预期；legacy SHA 不动）。

## Migration Plan

none（test-harness-only；legacy 29 slices 与 `PINNED_LEGACY_SHA` 不变）。

## Open Questions

none
