---
status: 调查中
opened: 2026-12-20
severity: P1
source: contract
fix: none
family: none
---

# BUG-855: `summarizeSessionLog` 锁死首个工具列表导致预设切换误判；`diagnoseRun` 遇损坏 zstd 崩溃且重复报 `unreadable-session`

## 症状

从 `default` 切换为 `lead` 后应以新 `request/header` 工具列表为准；诊断命令遇损坏日志不应未捕获崩溃或重复报告同一异味。

实际观测见 `## 复现` 的 `[CONFIRMED]` 实测输出：旧实现没有阻止/修正该边界输入。

## 根因

仅锁存第一条 `request/header` 的 `["bash","read"]`，造成 `checkTrace` 误报失败；4 字节坏 zstd 文件直接抛 `"bad zstd framing"`；同一不可读会话被输出 2 次 `unreadable-session`。

定位：[session-log.ts](../../packages/bizsim-pack/src/lib/session-log.ts#L745)（`summarizeSessionLog`）· [trajectory-diagnose.ts](../../packages/bizsim-pack/src/lib/trajectory-diagnose.ts#L888)（`diagnoseRun`）

## 复现

- 发现方式：`contract` — 先读合同/源码，再用隔离临时目录脚本对入口做边界输入实证（exit 0）。
- Round 1 候选簇：`C9` — CLI、Profile YAML、迁移与轨迹诊断。
- 触发输入/入口：见 `## 根因` 中点名的输入与入口；实测记录如下（逐字取自本轮 `[CONFIRMED]` 输出）：

```text
`[CONFIRMED] R1-47 [P1] preset=lead tools=["bash","read"] trGateOk=false zstdCrash="bad zstd framing" dupSmells=2`。
```

## 本该红的检查

- 现有 CLI / profile patch / trace / session diagnosis 测试没有覆盖该输入或失败路径；缺一条负控断言。
- 修就绪时须先在建议泳道（`tests/cli / tests/lib/evidence`）加负控红测；现有测试全部绿但未拦住本卡输入。

## 修复编组

- 编组: solo
- 共同契约: 候选簇 C9（CLI、Profile YAML、迁移与轨迹诊断）；修就绪时再按同一契约确认 cluster / solo。
- 同组: none
- 不并组: none

## 修好判据

- 用 `## 复现` 的最小输入复跑，旧实现的错误结果不再出现（改为拒绝、结构化错误、有界结果或正确投影）。
- 在建议泳道新增永久回归：旧实现先红、修复后绿；合法输入与相邻路径的既有行为保持绿色。

## 红绿证据

尚未修复（状态 `调查中`）；`修就绪` / `已落修` 时补先红、后绿、变异与 reverse diff。

## 修复关联

- 本卡来源：`contract`（Round 1 动态猎虫，`[CONFIRMED]` 实测）。
- 建议迭代入口：[session-log.ts](../../packages/bizsim-pack/src/lib/session-log.ts#L745)（`summarizeSessionLog`）· [trajectory-diagnose.ts](../../packages/bizsim-pack/src/lib/trajectory-diagnose.ts#L888)（`diagnoseRun`）
- 建议修复泳道：`tests/cli / tests/lib/evidence`（待修时落盘）。
