# Issue: 会话的"有效 preset"不是 header 里的那个

> 立卡: 2026-10-28 | 状态: 已结 | 类型: Task

## 问题与期望结果

一次真实页面 turn（见
[evidence](../research/2026-10-28-live-single-turn/2026-10-28-live-single-turn.md)）暴露了 provenance
错误：session 的 header 记 `agentPreset: standard`，但同一份日志在 seq 4 有
`agent-preset/selected: lead`，system prompt 与工具面都是 Lead 组合。

我们的 `summarizeSessionLog` 只读 header，于是：

- `bsim check --gate trace` 会拒绝一个**实际跑了 Lead** 的会话
  （`session preset standard, expected lead`）；
- `TRACE.md` 的 `session preset` 行写错；
- 探针的 preset 校验误报。

期望：有效 preset = 最后一条 `agent-preset/selected`，没有选择事件时回退到
header；trace gate 与 TRACE 都用这个值。

## 当前情况

- `session-log.mjs` 的 summary 只在 `type === 'session'` 时读 `event.agentPreset`。
- 页面可以在会话创建后切换 seat，日志用 `agent-preset/selected` 记录；
  header 保持创建默认值。
- 现有 fixture（`snapshots/session/lead-l1.v1.jsonl`）没有选择事件，走 header
  回退，因此这个缺陷没被发现。

## 未决问题

none: 规则明确，页面与 headless 都适用。

## 下一步

开 change `session-effective-preset`：一条 requirement、两个测试（选择事件优先、
回退 header）、实现一行。

## 方案与取舍

- **最后一条选择事件优先**：它是运行时的真实选择；header 只是创建默认。
- **回退 header**：headless/旧日志没有选择事件，保持兼容。
- 不选"改 trace gate 放宽 preset"：那会让真正跑错 preset 的会话也通过；问题在
  读错来源，不在规则。
- 不改 DSH 的 header 语义（vendor 只读）。

## 验收标准

- header `standard` + 选择 `lead` → summary/gate 都看到 `lead`。
- 只有 header → 用 header（旧日志不变）。
- 最后选择 `analyst` → gate 仍然失败并点名 `analyst`。
- 67 的证明表有一行；`pnpm verify`、`pnpm test`、`pnpm openspec:check` 绿。

## Change map
- change_count: 1
- changes: session-effective-preset
- why_this_many: 一个"有效 preset 从哪读"的契约；summary、TRACE、gate 是同一个值。
- not_split_because: 只改 summary 不改 gate 会让 gate 继续用旧值；只改 gate 会让 TRACE 继续撒谎。
- landing_order: requirement -> 两个测试 -> summary -> 67 -> 关闭本卡。

## 落地关联
- change: `session-effective-preset` (archived 2026-10-28)
