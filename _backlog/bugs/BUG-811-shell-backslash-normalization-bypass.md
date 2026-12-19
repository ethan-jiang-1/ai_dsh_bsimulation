---
status: 调查中
opened: 2026-12-20
severity: P0
source: contract
fix: none
family: none
---

# BUG-811: 全局 `\` → `/` 预规范化绕过全部 Shell 守卫与受限研究审批

## 症状

受保护路径写禁令、人工决定文件不可由 Agent 改写、研究审批门禁。

实际观测见 `## 复现` 的 `[CONFIRMED]` 实测输出：旧实现没有阻止/修正该边界输入。

## 根因

对 POSIX Shell 命令做全局反斜杠转斜杠替换，使 `sta\te.json`、`hu\man/AN\SWERS.json`、`b\sim decide . --type res\earch_approve --option approve`、`VAL\IDATE.md` 被看成无害路径，而真实 bash 忽略反斜杠直接执行并写入目标文件。

定位：[egress.ts](../../packages/bizsim-pack/src/hitl/egress.ts#L1157)（`normalizeShellCommand`）· [egress.ts](../../packages/bizsim-pack/src/hitl/egress.ts#L1188)（`answersWriteDecision`）· [shell.ts](../../packages/bizsim-pack/src/lib/shell.ts#L363)（`shellWriteTargets`）· [trace-log.ts](../../packages/bizsim-pack/src/host/trace-log.ts#L190)（`isProtectedBashWrite`）

## 复现

- 发现方式：`contract` — 先读合同/源码，再用隔离临时目录脚本对入口做边界输入实证（exit 0）。
- Round 1 候选簇：`C1` — Shell 写边界与 ParseGap 统一。
- 触发输入/入口：见 `## 根因` 中点名的输入与入口；实测记录如下（逐字取自本轮 `[CONFIRMED]` 输出）：

```text
`[CONFIRMED] R1-02 [P0] d1=null d2=null d3=null d4a=null d4e=null t5=[".../pev/a/iter-1/VAL/IDATE.md"] p5=false bashMut=true/true/true`。
```

## 本该红的检查

- 现有 `tests/hitl/bash-differential.e2e.ts` 的 27 条攻击样本以及 `tests/hitl/egress.spec.ts` / `tests/hitl/write-fence-matrix.spec.ts` 未包含这个输入或参数形状；写围栏守卫没有对应红测，故漏掉。
- 修就绪时须先在建议泳道（`tests/hitl/bash-differential.e2e.ts`）加负控红测；现有测试全部绿但未拦住本卡输入。

## 修复编组

- 编组: solo
- 共同契约: 候选簇 C1（Shell 写边界与 ParseGap 统一）；修就绪时再按同一契约确认 cluster / solo。
- 同组: none
- 不并组: none

## 修好判据

- 用 `## 复现` 的最小输入复跑，旧实现的错误结果不再出现（改为拒绝、结构化错误、有界结果或正确投影）。
- 在建议泳道新增永久回归：旧实现先红、修复后绿；合法输入与相邻路径的既有行为保持绿色。

## 红绿证据

尚未修复（状态 `调查中`）；`修就绪` / `已落修` 时补先红、后绿、变异与 reverse diff。

## 修复关联

- 本卡来源：`contract`（Round 1 动态猎虫，`[CONFIRMED]` 实测）。
- 建议迭代入口：[egress.ts](../../packages/bizsim-pack/src/hitl/egress.ts#L1157)（`normalizeShellCommand`）· [egress.ts](../../packages/bizsim-pack/src/hitl/egress.ts#L1188)（`answersWriteDecision`）· [shell.ts](../../packages/bizsim-pack/src/lib/shell.ts#L363)（`shellWriteTargets`）· [trace-log.ts](../../packages/bizsim-pack/src/host/trace-log.ts#L190)（`isProtectedBashWrite`）
- 建议修复泳道：`tests/hitl/bash-differential.e2e.ts`（待修时落盘）。
