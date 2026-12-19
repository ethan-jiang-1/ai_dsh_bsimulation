---
status: 调查中
opened: 2026-12-20
severity: P0
source: contract
fix: none
family: none
---

# BUG-837: `ledger.ts:cell()` 漏转义 `\r` / `<!--` 且 `appendFeedback` 允许跨列反引号破坏账本表格

## 症状

由 `bsim` 写入的账本必须能通过自身 Markdown 解析门禁（G4/G11/G12/G21）。

实际观测见 `## 复现` 的 `[CONFIRMED]` 实测输出：旧实现没有阻止/修正该边界输入。

## 根因

`cell()` 未清理孤立 `\r`、未转义 `<!--`，且两列各自含单个反引号时在行内配对吞没 `|` 分隔符。

定位：[ledger.ts](../../packages/bizsim-pack/src/lib/ledger.ts#L75)（`cell`）· [ledger.ts](../../packages/bizsim-pack/src/lib/ledger.ts#L546)（`appendFeedback`）

## 复现

- 发现方式：`contract` — 先读合同/源码，再用隔离临时目录脚本对入口做边界输入实证（exit 0）。
- Round 1 候选簇：`C6` — Markdown 往返、门禁与投影自洽。
- 触发输入/入口：见 `## 根因` 中点名的输入与入口；实测记录如下（逐字取自本轮 `[CONFIRMED]` 输出）：

```text
- Track 4：`[CONFIRMED] R1-29 [P0] errA="G21: an HTML comment is never closed" errB="G4: fence opened at line 6 is never closed" errB2="G12: table under document header has no delimiter row" errC="G11: table under document header row 1 has 5 cells, header has 8" askDeny=BIZSIM_CHECKPOINT_ASK_GUARD_DENIED`
  - `PBT-4`：`FB ("see \`a", "see \`b") -> G11: table under document header row 1 has 5 cells, header has 8`；`FB ("open <!-- c", "ok") -> G21: an HTML comment is never closed`；`FB ("line1\rline2", "ok") -> G11: ...`
```

## 本该红的检查

- 现有 document / ledger / brief / gates 套件没有覆盖这些字符、畸形输入或 prototype key；`writeBrief` → `checkBrief` 的自洽负测缺失。
- 修就绪时须先在建议泳道（`tests/lib/gates / tests/lib/run`）加负控红测；现有测试全部绿但未拦住本卡输入。

## 修复编组

- 编组: solo
- 共同契约: 候选簇 C6（Markdown 往返、门禁与投影自洽）；修就绪时再按同一契约确认 cluster / solo。
- 同组: none
- 不并组: none

## 修好判据

- 用 `## 复现` 的最小输入复跑，旧实现的错误结果不再出现（改为拒绝、结构化错误、有界结果或正确投影）。
- 在建议泳道新增永久回归：旧实现先红、修复后绿；合法输入与相邻路径的既有行为保持绿色。

## 红绿证据

尚未修复（状态 `调查中`）；`修就绪` / `已落修` 时补先红、后绿、变异与 reverse diff。

## 修复关联

- 本卡来源：`contract`（Round 1 动态猎虫，`[CONFIRMED]` 实测）。
- 建议迭代入口：[ledger.ts](../../packages/bizsim-pack/src/lib/ledger.ts#L75)（`cell`）· [ledger.ts](../../packages/bizsim-pack/src/lib/ledger.ts#L546)（`appendFeedback`）
- 建议修复泳道：`tests/lib/gates / tests/lib/run`（待修时落盘）。
