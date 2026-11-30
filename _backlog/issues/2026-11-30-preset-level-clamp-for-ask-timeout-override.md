---
status: 推敲中
opened: 2026-11-30
type: 未定
---

# Issue: No preset-level knob to forbid or clamp a per-call ask timeout override (the timed schema still invites -1)

## 问题与期望结果
## 问题与期望结果

`tool-ask-user` 的 preset Config 只有 `mode`/`timeout` 两个旋钮（`src/index.ts:16-26`）；timed 模式允许每次调用覆盖 timeout（`timed.ts:192`：`args.timeout ?? defaultTimeout`），`-1` = 无限阻塞（`timed.ts:203`），且 schema 文案引导 "Use -1 only when an answer is required"（`timed.ts:147`）。Loader patch 不能改工具 input schema，`PreToolDecision` 不能改参（`docs/subsystems/tools.md:398-428`）。

期望：宿主提供 preset 级旋钮（如 `allowBlocking: false` 或 timeout 钳制），让 preset 一次性声明"本产品不接受无限阻塞 Ask"，而不是依赖每个插件自建 pre-execute deny（BizSim 已在 `bounded-checkpoint-asks` 自建了 deny 兜底）。

## 当前情况

- 我方缓解已落：`askTimeoutDecision` deny + 提示规则 + presets 契约锁（BUG-325）。
- 宿主侧若有此旋钮，BizSim 的 deny 可退役为纯断言；无旋钮时 deny 常驻。
- 建议上游坐标：`vendor/dsh/packages/interaction/tool-ask-user/src/index.ts` 的 Config schema。

## 当前情况

## 未决问题

## 下一步

## 方案与取舍

## 验收标准
