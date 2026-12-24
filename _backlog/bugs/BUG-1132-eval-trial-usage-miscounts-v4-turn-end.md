---
status: 修就绪
opened: 2026-12-25
severity: P1
source: contract
fix: round8-eval-report-truth
family: duplicated-rule-owner
---

# BUG-1132: summarizeTrialUsage counts v4 error/aborted turn/end as completed and never increments aborted

## 症状

v4 事件流里 `turn/end` 的 `data.reason.kind` 是 `error` / `aborted` 时，`summarizeTrialUsage` 仍把它算成
完成回合、且 `aborted` 永远为 0：

```text
events: turn/start, step/start, step/end,
        turn/end reason={kind:"error", error:{code:"E",message:"boom"}},
        turn/start, turn/end reason={kind:"aborted"}
classifyTurnEnd: { outcome:'error', completed:false, aborted:true } ,
                 { outcome:'aborted', completed:false, aborted:true }
summarizeTrialUsage → {"turns":2,"steps":1,...,"aborted":0,...}
```

期望：非 `completed` 的 `turn/end` 不得计为 completed turn，`aborted` 应按
`classifyTurnEnd` 的同一口径累加。该函数的注释自称用
`@deepseek-ai/dsh-session-stats` / `trajectory-diagnose` 的计数器，实际与其分裂。

## 根因

`probes/eval/stats.ts` 的 `summarizeTrialUsage` 里
`else if (type === 'turn/end') stats.turns += 1`，只有旧的合成事件 `turn/failed` / `turn/aborted`
才加 `stats.aborted`。DSH v4 `TurnEndReasonMap`（`vendor/dsh/packages/core/session/src/types.ts`）
含 completed | aborted | blocked | error | max-tokens | interrupted | forked，只有 completed 是完成回合；
canonical 的 `classifyTurnEnd`（`packages/bizsim-pack/src/lib/session-log.ts`）已经存在但这里没用。
边界：只有 `reason.kind === completed` 的旧事件仍按完成计；legacy `turn/failed` 计数不变。

owner: `probes/eval/stats.ts`（`summarizeTrialUsage`）↔ `packages/bizsim-pack/src/lib/session-log.ts`（`classifyTurnEnd`）。

## 复现

```sh
cd "$(git rev-parse --show-toplevel)"
pnpm exec tsx -e '
import { summarizeTrialUsage } from "./probes/eval/stats.ts"
const events = [
  { type: "turn/start", data: { turn: 1 } },
  { type: "step/start", data: { turn: 1, step: 1 } },
  { type: "step/end", data: { turn: 1, step: 1 } },
  { type: "turn/end", data: { turn: 1, reason: { kind: "error", error: { code: "E", message: "boom" } } } },
  { type: "turn/start", data: { turn: 2 } },
  { type: "turn/end", data: { turn: 2, reason: { kind: "aborted" } } },
]
console.log(JSON.stringify(summarizeTrialUsage(events)))
'
# actual: {"turns":2,"steps":1,...,"aborted":0,...}
```

## 本该红的检查

assertion face：`tests/checks/eval/eval-stats.test.ts` 只折了无 reason 的 `turn/end` 与一个 `llm/retry`；
没有 error / aborted / interrupted 的 `turn/end` 用例，也没有与 `classifyTurnEnd` 的 owner-pair parity 见证。

## 修复编组

- 编组: cluster
- 共同契约: Eval report comparison must fail closed on malformed or duplicate report input, count trials through the canonical turn classifier, keep transcripts scoped to their report, and judge model families from prefixed ids.
- 同组: BUG-1130, BUG-1131, BUG-1132, BUG-1133, BUG-1134, BUG-1135, BUG-1137, BUG-1136
- 类别: duplicated-rule-owner
- 第几轮: 4
- 升格: input-space-matrix
- 升格资产: tests/checks/eval/round8-eval-report-truth.test.ts

## 修好判据

- 永久回归: 待修复时补 —— v4 `turn/end` error/aborted 不计 completed、`aborted` 递增，并与 `classifyTurnEnd` 一致。
- 保持绿色: completed 的 `turn/end` 仍计 turns。

## 红绿证据

未落修（调查中）。

## 修复关联

- `probes/eval/stats.ts`（`summarizeTrialUsage`）
- `packages/bizsim-pack/src/lib/session-log.ts`（`classifyTurnEnd`）
- `vendor/dsh/packages/core/session/src/types.ts`（`TurnEndReasonMap`，只读）
- 来源：Round 8 eval-stats hunter。
