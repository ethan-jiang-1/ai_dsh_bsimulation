---
status: 调查中
opened: 2026-12-20
severity: P1
source: contract
fix: none
family: none
---

# BUG-849: `scenario` 门禁放行重复/缺失 `metric_id`，Studio 投影原样展示伪造指标值 `999999999`

## 症状

`scenarios/model.json` 中重复 `metric_id` 或缺失 `metric_id` 的篡改条目不得通过 `scenario` 门禁并污染 Studio。

实际观测见 `## 复现` 的 `[CONFIRMED]` 实测输出：旧实现没有阻止/修正该边界输入。

## 根因

按 Markdown 行检索映射时未核查 `model.json` 内部冗余/无 ID 条目，导致 `gSc=true` 且 Studio 渲染出 `[["M1",999999999],["M1",1],["calc.runway.v1",888888888]]`。

定位：[methods/what-if.ts](../../packages/bizsim-pack/src/lib/methods/what-if.ts#L384)（`buildWhatIfStudioModel`）

## 复现

- 发现方式：`contract` — 先读合同/源码，再用隔离临时目录脚本对入口做边界输入实证（exit 0）。
- Round 1 候选簇：`C6` — Markdown 往返、门禁与投影自洽。
- 触发输入/入口：见 `## 根因` 中点名的输入与入口；实测记录如下（逐字取自本轮 `[CONFIRMED]` 输出）：

```text
`[CONFIRMED] R1-41 [P1] gSc=true:[] studioOutputs=[["M1",999999999],["M1",1],["calc.runway.v1",888888888]] studioErrors=[]`。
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
- 建议迭代入口：[methods/what-if.ts](../../packages/bizsim-pack/src/lib/methods/what-if.ts#L384)（`buildWhatIfStudioModel`）
- 建议修复泳道：`tests/lib/gates / tests/lib/run`（待修时落盘）。
