---
status: 调查中
opened: 2026-12-20
severity: P1
source: contract
fix: none
family: none
---

# BUG-842: `- phase:` 问题破坏 `CURRENT.md`、`deriveCompass` 漂移、`quick_review` 门禁放行 `candidates`

## 症状

用户输入不得污染 `CURRENT.md` 控制头；`review_route` 后罗盘应同步；`quick_review` 不应进入 `candidates` 流程。

实际观测见 `## 复现` 的 `[CONFIRMED]` 实测输出：旧实现没有阻止/修正该边界输入。

## 根因

问题文本以 `- phase:` 开头直接被写为重复控制字段致 `checkStructure` 报错；`review_route: finalize` 后磁盘 `CURRENT.md` 仍停留在 `` `synthesize` `` 而 `deriveCompass` 返回 `` `deliver` ``；`quick_review` 下 `checkReview` 放行 `candidates`。

定位：[gates/structure.ts](../../packages/bizsim-pack/src/lib/gates/structure.ts#L252)（`checkStructure`）· [navigation.ts](../../packages/bizsim-pack/src/lib/navigation.ts#L209)（`deriveCompass`）· [gates/review.ts](../../packages/bizsim-pack/src/lib/gates/review.ts#L5)（`checkReview`）

## 复现

- 发现方式：`contract` — 先读合同/源码，再用隔离临时目录脚本对入口做边界输入实证（exit 0）。
- Round 1 候选簇：`C7` — 协议状态机、发布回执与 PEV 证据。
- 触发输入/入口：见 `## 根因` 中点名的输入与入口；实测记录如下（逐字取自本轮 `[CONFIRMED]` 输出）：

```text
`[CONFIRMED] R1-34 [P1] sA=false:["CURRENT.md repeats the phase line","CURRENT.md is not derived from state.json (phase mismatch)"] compassDrifted=true beforeHasSynth=true afterHasDeliver=true quickReviewCandidatesGate=true`。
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
- 建议迭代入口：[gates/structure.ts](../../packages/bizsim-pack/src/lib/gates/structure.ts#L252)（`checkStructure`）· [navigation.ts](../../packages/bizsim-pack/src/lib/navigation.ts#L209)（`deriveCompass`）· [gates/review.ts](../../packages/bizsim-pack/src/lib/gates/review.ts#L5)（`checkReview`）
- 建议修复泳道：`tests/lib/run / tests/lib/gates`（待修时落盘）。
