---
status: 调查中
opened: 2026-12-20
severity: P1
source: contract
fix: none
family: none
---

# BUG-843: URL 含 `|` 破坏 `checkSources`、重排列序漂移 `basis_digest`、设置部分更新降级及 `--candidate` 单值绕过重试上限

## 症状

合法 HTTPS URL、表列重排、局部配置更新与候选集重试上限应保持语义一致。

实际观测见 `## 复现` 的 `[CONFIRMED]` 实测输出：旧实现没有阻止/修正该边界输入。

## 根因

`?fields=a|b` 在 Markdown 转义成 `a\|b` 后被 `checkSources` 误判与 JSON 不一致；重排 `## Sources` 表列后 `research accept` 引发 `basis_digest` 漂移；局部更新 `{ pace_text: '' }` 将 `pace` 降级为 `auto` 且 `{ locale: null }` 未清空 `en`；同一已耗尽 3 次重试的候选 `C1` 用 `--candidates C1` 被拒、用单数 `--candidate C1` 却成功绕过。

定位：[gates/sources.ts](../../packages/bizsim-pack/src/lib/gates/sources.ts#L288)（`checkSources`）· [run-settings.ts](../../packages/bizsim-pack/src/lib/run-settings.ts#L270)（`writeRunSettings`）

## 复现

- 发现方式：`contract` — 先读合同/源码，再用隔离临时目录脚本对入口做边界输入实证（exit 0）。
- Round 1 候选簇：`C7` — 协议状态机、发布回执与 PEV 证据。
- 触发输入/入口：见 `## 根因` 中点名的输入与入口；实测记录如下（逐字取自本轮 `[CONFIRMED]` 输出）：

```text
`[CONFIRMED] R1-35 [P1] pipeSrcGate=false:["SRC-2 locator disagrees between ## Sources (https://example.com/api?fields=a\\|b) and basis/sources.json (https://example.com/api?fields=a|b)"] reorderDigestDrifted=true paceDemoted=auto locAfterNull=en readOk=true multiErr="retry cap exhausted for the comparison set; the candidate ro" singleErr=""`。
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
- 建议迭代入口：[gates/sources.ts](../../packages/bizsim-pack/src/lib/gates/sources.ts#L288)（`checkSources`）· [run-settings.ts](../../packages/bizsim-pack/src/lib/run-settings.ts#L270)（`writeRunSettings`）
- 建议修复泳道：`tests/lib/run / tests/lib/gates`（待修时落盘）。
