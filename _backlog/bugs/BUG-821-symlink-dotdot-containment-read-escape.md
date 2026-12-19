---
status: 调查中
opened: 2026-12-20
severity: P0
source: contract
fix: none
family: none
---

# BUG-821: G17/G18 内部符号链接 + `..` 词法折叠越界读取机密文件

## 症状

G17/G18 容器边界（不得越出 `runDir` 读取外部文件）。

实际观测见 `## 复现` 的 `[CONFIRMED]` 实测输出：旧实现没有阻止/修正该边界输入。

## 根因

词法路径折叠与真实 `canonical` 目标不一致，允许 `readTextResult` 与目录列表读出外部 `TOP_SECRET`。

定位：[paths.ts](../../packages/bizsim-pack/src/lib/paths.ts#L105)（`canonicalPath`）· [read.ts](../../packages/bizsim-pack/src/lib/read.ts#L109)（`readTextResult`）· [read.ts](../../packages/bizsim-pack/src/lib/read.ts#L195)（`caseFiles`）

## 复现

- 发现方式：`contract` — 先读合同/源码，再用隔离临时目录脚本对入口做边界输入实证（exit 0）。
- Round 1 候选簇：`C3` — 路径包含性、归档导入与恢复。
- 触发输入/入口：见 `## 根因` 中点名的输入与入口；实测记录如下（逐字取自本轮 `[CONFIRMED]` 输出）：

```text
`[CONFIRMED] R1-12 [P0] read="TOP_SECRET" readTextOk=true listContainsSecret=true`。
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
- 建议迭代入口：[paths.ts](../../packages/bizsim-pack/src/lib/paths.ts#L105)（`canonicalPath`）· [read.ts](../../packages/bizsim-pack/src/lib/read.ts#L109)（`readTextResult`）· [read.ts](../../packages/bizsim-pack/src/lib/read.ts#L195)（`caseFiles`）
- 建议修复泳道：`tests/cli/lifecycle.e2e.ts / tests/lib/run`（待修时落盘）。
