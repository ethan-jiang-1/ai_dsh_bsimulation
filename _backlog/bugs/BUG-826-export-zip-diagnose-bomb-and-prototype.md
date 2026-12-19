---
status: 调查中
opened: 2026-12-20
severity: P0
source: contract
fix: none
family: none
---

# BUG-826: `diagnoseExportZip` 重叠 ZIP 炸弹、v3/v4 重复计费、漏计 `assistant/attempt` 与原型键污染

## 症状

导出轨迹诊断须对输入有界、去重并安全统计工具调用。

实际观测见 `## 复现` 的 `[CONFIRMED]` 实测输出：旧实现没有阻止/修正该边界输入。

## 根因

4,752 B 重叠中央目录 ZIP 被展开出 50 个会话；`subagents/child-1` 的 v3+v4 并存时重复计费（200 而非去重 100），同时漏计根会话 `assistant/attempt` 的 500 inputTokens；工具名为 `toString` 时直接拼接原型函数字符串（`"function toString() { [native code] }1"`）。

定位：[trajectory-diagnose.ts](../../packages/bizsim-pack/src/lib/trajectory-diagnose.ts#L952)（`diagnoseExportZip`）

## 复现

- 发现方式：`contract` — 先读合同/源码，再用隔离临时目录脚本对入口做边界输入实证（exit 0）。
- Round 1 候选簇：`C3` — 路径包含性、归档导入与恢复。
- 触发输入/入口：见 `## 根因` 中点名的输入与入口；实测记录如下（逐字取自本轮 `[CONFIRMED]` 输出）：

```text
`[CONFIRMED] R1-17 [P0] bombSessions=50 zipSize=4752B mixSessions=3 inTokens=200(expected 600 if attempt counted, 100 deduped) ... sess0ToolCounts={"toString":"function toString() { [native code] }1"}`。
```

## 本该红的检查

- 现有 containment / archive 负测未覆盖这个路径（内部 symlink + `..`、导入可执行位、重叠 ZIP、NFC/NFD 撞名）；因此旧实现没有被断言拦住。
- 修就绪时须先在建议泳道（`tests/cli/lifecycle.e2e.ts / tests/lib/run`）加负控红测；现有测试全部绿但未拦住本卡输入。

## 修复编组

- 编组: solo
- 共同契约: 候选簇 C3（路径包含性、归档导入与恢复）；修就绪时再按同一契约确认 cluster / solo。
- 同组: none
- 不并组: none

## 修好判据

- 用 `## 复现` 的最小输入复跑，旧实现的错误结果不再出现（改为拒绝、结构化错误、有界结果或正确投影）。
- 在建议泳道新增永久回归：旧实现先红、修复后绿；合法输入与相邻路径的既有行为保持绿色。

## 红绿证据

尚未修复（状态 `调查中`）；`修就绪` / `已落修` 时补先红、后绿、变异与 reverse diff。

## 修复关联

- 本卡来源：`contract`（Round 1 动态猎虫，`[CONFIRMED]` 实测）。
- 建议迭代入口：[trajectory-diagnose.ts](../../packages/bizsim-pack/src/lib/trajectory-diagnose.ts#L952)（`diagnoseExportZip`）
- 建议修复泳道：`tests/cli/lifecycle.e2e.ts / tests/lib/run`（待修时落盘）。
