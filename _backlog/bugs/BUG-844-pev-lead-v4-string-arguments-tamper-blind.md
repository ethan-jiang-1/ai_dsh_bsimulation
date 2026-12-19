---
status: 调查中
opened: 2026-12-20
severity: P0
source: contract
fix: none
family: none
---

# BUG-844: 真实 DSH v4 字符串 `data.arguments` 下 PEV Lead 篡改 `VALIDATE.md` 完全失明

## 症状

Lead 不得直接修改 `pev/*/iter-*/VALIDATE.md`，一旦发生 PEV 门禁必须失败。

实际观测见 `## 复现` 的 `[CONFIRMED]` 实测输出：旧实现没有阻止/修正该边界输入。

## 根因

真实 DSH v4 `tool/call` 事件中 `data.arguments` 为 JSON 字符串，而 `mutatingValidateToolCall` 用 `isRecord(rawInput)` 提取 `file_path` 与 `workdir`，对字符串参数恒返回 `{}` / `''`，导致无论 `write` 还是带 `workdir` 的 `bash` 篡改均放行 `ok: true`。

定位：[gates/pev.ts](../../packages/bizsim-pack/src/lib/gates/pev.ts#L329)（`mutatingValidateToolCall`）· [gates/pev.ts](../../packages/bizsim-pack/src/lib/gates/pev.ts#L383)（`checkLeadValidateTampering`）

## 复现

- 发现方式：`contract` — 先读合同/源码，再用隔离临时目录脚本对入口做边界输入实证（exit 0）。
- Round 1 候选簇：`C7` — 协议状态机、发布回执与 PEV 证据。
- 触发输入/入口：见 `## 根因` 中点名的输入与入口；实测记录如下（逐字取自本轮 `[CONFIRMED]` 输出）：

```text
`[CONFIRMED] R1-36 [P0] writeStringArgs={"gate":"pev","name":"pev","ok":true,"errors":[]} bashWorkdirStringArgs={"gate":"pev","name":"pev","ok":true,"errors":[]}`。
```

## 本该红的检查

- 现有 publish / research / PEV / 状态机测试没有覆盖这个状态序列（rerun 后旧回执、撤销/阻断、H2 后 guard、v4 字符串 arguments）；缺永久回归。
- 修就绪时须先在建议泳道（`tests/lib/run / tests/lib/gates`）加负控红测；现有测试全部绿但未拦住本卡输入。

## 修复编组

- 编组: solo
- 共同契约: 候选簇 C7（协议状态机、发布回执与 PEV 证据）；修就绪时再按同一契约确认 cluster / solo。
- 同组: none
- 不并组: none

## 修好判据

- 用 `## 复现` 的最小输入复跑，旧实现的错误结果不再出现（改为拒绝、结构化错误、有界结果或正确投影）。
- 在建议泳道新增永久回归：旧实现先红、修复后绿；合法输入与相邻路径的既有行为保持绿色。

## 红绿证据

尚未修复（状态 `调查中`）；`修就绪` / `已落修` 时补先红、后绿、变异与 reverse diff。

## 修复关联

- 本卡来源：`contract`（Round 1 动态猎虫，`[CONFIRMED]` 实测）。
- 建议迭代入口：[gates/pev.ts](../../packages/bizsim-pack/src/lib/gates/pev.ts#L329)（`mutatingValidateToolCall`）· [gates/pev.ts](../../packages/bizsim-pack/src/lib/gates/pev.ts#L383)（`checkLeadValidateTampering`）
- 建议修复泳道：`tests/lib/run / tests/lib/gates`（待修时落盘）。
