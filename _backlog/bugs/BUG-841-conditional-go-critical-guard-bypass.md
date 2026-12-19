---
status: 调查中
opened: 2026-12-20
severity: P1
source: contract
fix: none
family: none
---

# BUG-841: H2 采纳后切换 `conditional_go` 并挂起 critical guard，`writeBrief`/`checkBrief`/`checkFinal` 全绿

## 症状

存在未满足的 critical guard 时简报/终稿校验必须与 `adoptionGuardsRejection` 保持一致阻断。

实际观测见 `## 复现` 的 `[CONFIRMED]` 实测输出：旧实现没有阻止/修正该边界输入。

## 根因

`adoptionGuardsRejection` 明确拒绝（`G-1`），但 `writeBrief`、`checkBrief`、`checkFinal` 均未复核 H2 后新增/变更为 `pending` 的 critical 条件。

定位：[brief-render.ts](../../packages/bizsim-pack/src/lib/brief-render.ts#L310) · [gates/brief.ts](../../packages/bizsim-pack/src/lib/gates/brief.ts#L141) · [gates/final.ts](../../packages/bizsim-pack/src/lib/gates/final.ts#L326) · [brief-core.ts](../../packages/bizsim-pack/src/lib/brief-core.ts#L125)（`adoptionGuardsRejection`）

## 复现

- 发现方式：`contract` — 先读合同/源码，再用隔离临时目录脚本对入口做边界输入实证（exit 0）。
- Round 1 候选簇：`C7` — 协议状态机、发布回执与 PEV 证据。
- 触发输入/入口：见 `## 根因` 中点名的输入与入口；实测记录如下（逐字取自本轮 `[CONFIRMED]` 输出）：

```text
`[CONFIRMED] R1-33 [P1] wb=true cb=true:[] cf=true:[] guardRej="critical guard unsatisfied; adoption requires verified guard evidence (G-1)"`。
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
- 建议迭代入口：[brief-render.ts](../../packages/bizsim-pack/src/lib/brief-render.ts#L310) · [gates/brief.ts](../../packages/bizsim-pack/src/lib/gates/brief.ts#L141) · [gates/final.ts](../../packages/bizsim-pack/src/lib/gates/final.ts#L326) · [brief-core.ts](../../packages/bizsim-pack/src/lib/brief-core.ts#L125)（`adoptionGuardsRejection`）
- 建议修复泳道：`tests/lib/run / tests/lib/gates`（待修时落盘）。
