---
status: 调查中
opened: 2026-12-20
severity: P0
source: contract
fix: none
family: none
---

# BUG-812: `tool-bash` 的 `workdir` 参数被 `answersWriteDecision` 与 `role-guard` 忽略

## 症状

Lead 写边界与受保护文件（`FINAL.md` / `VALIDATE.md` / `CHECKPOINT.md`）不可直接改写。

实际观测见 `## 复现` 的 `[CONFIRMED]` 实测输出：旧实现没有阻止/修正该边界输入。

## 根因

校验器只检查 `command` 文本未结合 `workdir` 解析相对目标路径，导致在子目录 `workdir` 下执行相对写入直接放行并落盘。

定位：[egress.ts](../../packages/bizsim-pack/src/hitl/egress.ts#L1188)（`answersWriteDecision`）· [role-guard.ts](../../packages/bizsim-pack/src/hitl/role-guard.ts)

## 复现

- 发现方式：`contract` — 先读合同/源码，再用隔离临时目录脚本对入口做边界输入实证（exit 0）。
- Round 1 候选簇：`C1` — Shell 写边界与 ParseGap 统一。
- 触发输入/入口：见 `## 根因` 中点名的输入与入口；实测记录如下（逐字取自本轮 `[CONFIRMED]` 输出）：

```text
`[CONFIRMED] R1-03 [P0] gFinal=undefined gVal=undefined dUnbound=null dUnreadable=null bashFinal=true bashCp=true`。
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
- 建议迭代入口：[egress.ts](../../packages/bizsim-pack/src/hitl/egress.ts#L1188)（`answersWriteDecision`）· [role-guard.ts](../../packages/bizsim-pack/src/hitl/role-guard.ts)
- 建议修复泳道：`tests/hitl/bash-differential.e2e.ts`（待修时落盘）。
