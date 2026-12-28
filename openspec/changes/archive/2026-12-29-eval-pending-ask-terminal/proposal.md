# Proposal: eval-pending-ask-terminal

## Why

A1 之后 W2 的 11 个残余失败里 **8 个 `wallMs > 180s`**：**7 个停在未回答的 `ask_user_question`**（`h0-frame` / `basis_authorize` / `deck`），1 个停在 `wait_agent`；报告只标了 2 个 `trial-timeout`，因为 `probes/eval/run.ts:1094` 在 `timedOut` 且 `minefield.triggered` 时保留 minefield 的 `failureClass`。产品把 H0/H1/H2 定为硬门，skill 要求 Lead 在这些点必须问人；eval 却只为一个隐藏 id `horizon_target` 备了 H0 答案（`validateOperatorAnswerBatch` 精确 id），且 `readHeadlessAnswerBatch` 只在 `intake|framed` 生效。**Lead 越守规矩，越必死。** Stage slice 的 WHAT 止于合法的人机检查点：pending ask 应是合法终态。

## 可观察断言

- 入口: `pnpm probe:eval -- --track organic` 与 `pnpm probe:eval -- --self-check --track organic`
- 看到: 声明 `allowPendingAsk` 的 organic slice 在未回答的 `ask_user_question` 处提前结束轮询（不再等 180s），按正常 grade 判分；`organic-h0-missing-horizon` 不再依赖隐藏 id `horizon_target`；未 opt-in 的 slice 与 legacy 29 条不变。
- 反例: 去掉 `endsOnPendingAsk` 的未答检测或 `pollSettledTurn` 的 stopOnPendingAsk 分支 → 新单测红；artifacts 未达标的 pending-ask trial 仍判 fail；legacy `PINNED_LEGACY_SHA` / self-check 变化 → 红。

## What Changes

- `probes/eval/organic.ts` 新增 `endsOnPendingAsk(events)`（最后一个 turn 边界后存在无 `tool/result` 的 `ask_user_question` 调用；支持同批其它 call/result 与 DSH 的 `message.source.callId` 结果形状）、`allowsPendingAsk(caseSpec)`。
- `probes/eval/run.ts` 抽出可单测的 `pollSettledTurn`：opt-in slice 在 pending ask 处提前结束轮询并返回 `pendingAsk`；正常 grade 路径记录 `pendingAsk`（并写入 report 的 trial 行），不再被 `timedOut` 强制 `passed:false`/`trial-timeout`。
- `organic-basis-conflicting-margin` 与 `organic-h0-missing-horizon` 的 `case.json` 加 `allowPendingAsk: true`；h0 删 `validateHitlAnswers` + `hitlAnswers`（隐藏键），不新增措辞 oracle。
- 单测 + 文档：`docs/engineering/evaluation.md` 与 `probes/eval/README.md` 记下「stage slice 的合法终态可以是 pending ask」。
- 明确不做：不模拟 operator 自动答题（`R-023` 让 H1/H2 归人）；不改产品 prompt/skill；不改 `probes/eval/oracle.ts`/`fixtures.ts`/`cases/`；不改 legacy 29 条；不新增 gate；不动 `plain-summary` fixture 文案。

## Capabilities

### New Capabilities

- none: `skip_specs: true`（只改 `probes/eval` 评测 harness 与 docs）

### Modified Capabilities

- none: `skip_specs: true`

## Impact

- Owner files: `probes/eval/run.ts`, `probes/eval/organic.ts`, `probes/eval/cases-organic/organic-basis-conflicting-margin/case.json`, `probes/eval/cases-organic/organic-h0-missing-horizon/case.json`, `tests/checks/eval/eval-organic-and-explain.test.ts`, `docs/engineering/evaluation.md`, `probes/eval/README.md`
- Compatibility: `legacy` 29 slices 与 `PINNED_LEGACY_SHA` 不变；organic `evalSetSha` 因 case 更新而变化（预期）
- Acceptance: `pnpm probe:eval -- --self-check --track organic`；legacy `--self-check`；定向 eval checks；`pnpm verify:fast`

## Decomposition

- source_issue: `2026-12-28-round3-unanswered-ask`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: 一条纯 harness 的终态语义（pending ask = 合法终态）+ 两个 organic slice 的 opt-in + 测试/文档，同属一个契约
- not_split_because: 拆开会让 slice 仍被 timeout 判死，或只有终态检测而没有 slice 使用它
- landing_order: 本轮第一张 → `round3-public-seam-truth` 随后

## Change Focus

- primary owner: `probes/eval`（live trial 终态 + organic slice）
- seam: tooling
- bounded question: 能否把「未回答的 `ask_user_question`」当作 opt-in stage slice 的合法终态，按 artifacts/gates/patterns 正常判分，而不是 180s trial-timeout？
- adjacent contracts: `PINNED_LEGACY_SHA`；`probes/eval/README.md`；`tests/checks/eval/`
- evidence seam: `tests/checks/eval/eval-organic-and-explain.test.ts`、`pnpm probe:eval -- --self-check --track organic`
- not in scope: operator simulator；产品 prompt/skill；`oracle.ts`/`fixtures.ts`/`cases/`；legacy；new gate
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `probes/eval` stage-slice terminal semantics
- discovery entry: `tests/checks/eval/eval-organic-and-explain.test.ts`
- earliest capture layer: L0 / checks
