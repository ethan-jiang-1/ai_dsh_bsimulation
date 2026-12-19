---
status: 修就绪
opened: 2026-12-20
severity: P0
source: contract
fix: 2026-12-20-artifact-grammar-gate-integrity
family: artifact-grammar-gate-integrity
---

# BUG-845: `runGate()` 漏捕异常且泄漏宿主机 `ENOTDIR` 路径

## 症状

`runGate` 应始终返回结构化 `{ ok, errors }` 且不泄漏宿主绝对路径。

实际观测见 `## 复现` 的 `[CONFIRMED]` 实测输出：旧实现没有阻止/修正该边界输入。

## 根因

`RUN_RECORD.md` 为目录时 `runSchemaVersion() -> declaredRecordVersion()` 抛异常直接逃逸 `runGate`；`pev/a` 为普通文件时 `caseFiles().list()` 将含完整临时路径的原始 `ENOTDIR` 塞入 `errors`。

定位：[check.ts](../../packages/bizsim-pack/src/lib/check.ts#L161)（`runGate`）· [gates/read-state.ts](../../packages/bizsim-pack/src/lib/gates/read-state.ts#L43)（`runSchemaVersion`）· [gates/record.ts](../../packages/bizsim-pack/src/lib/gates/record.ts#L18)（`declaredRecordVersion`）

## 复现

- 发现方式：`contract` — 先读合同/源码，再用隔离临时目录脚本对入口做边界输入实证（exit 0）。
- Round 1 候选簇：`C6` — Markdown 往返、门禁与投影自洽。
- 触发输入/入口：见 `## 根因` 中点名的输入与入口；实测记录如下（逐字取自本轮 `[CONFIRMED]` 输出）：

```text
`[CONFIRMED] R1-37 [P0] threwA="RUN_RECORD.md: is a directory, not a regular file" gB=["ENOTDIR: not a directory, scandir '.../r137b/runs/case-b/pev/a'"]`。
```

## 本该红的检查

- 现有 document / ledger / brief / gates 套件没有覆盖这些字符、畸形输入或 prototype key；`writeBrief` → `checkBrief` 的自洽负测缺失。
- 修就绪时须先在建议泳道（`tests/lib/gates / tests/lib/run`）加负控红测；现有测试全部绿但未拦住本卡输入。

## 修复编组

- 编组: cluster
- 共同契约: Every BizSim-authored artifact round-trips through one fail-closed Markdown grammar and every gate is total, rechecks authored evidence, and looks up definitions as own keys.
- 同组: BUG-837-ledger-cell-escape-roundtrip-break, BUG-838-write-brief-output-fails-check-brief, BUG-845-run-gate-uncaught-exception-and-path-leak, BUG-846-markdown-lone-backtick-g21-g16-g8-bypass, BUG-847-brief-digest-forgery-and-reviewed-gate-skip, BUG-848-prototype-lookup-gate-crash-panel-dup, BUG-849-scenario-gate-duplicate-metric-studio
- 不并组: none
- 落地顺序: 1/1

## 修好判据

- 永久回归: `tests/lib/gates/round1-artifact-grammar-gates.spec.ts` :: runGate returns structured errors without host paths when state reads fail
- 必须保持绿色：既有 document / ledger / brief / gates 套件的合法输入与非越界路径。

## 红绿证据

尚未修复（状态 `调查中`）；`修就绪` / `已落修` 时补先红、后绿、变异与 reverse diff。

## 修复关联

- 本卡来源：`contract`（Round 1 动态猎虫，`[CONFIRMED]` 实测）。
- 建议迭代入口：[check.ts](../../packages/bizsim-pack/src/lib/check.ts#L161)（`runGate`）· [gates/read-state.ts](../../packages/bizsim-pack/src/lib/gates/read-state.ts#L43)（`runSchemaVersion`）· [gates/record.ts](../../packages/bizsim-pack/src/lib/gates/record.ts#L18)（`declaredRecordVersion`）
- 永久回归落点：`tests/lib/gates/round1-artifact-grammar-gates.spec.ts` :: runGate returns structured errors without host paths when state reads fail
