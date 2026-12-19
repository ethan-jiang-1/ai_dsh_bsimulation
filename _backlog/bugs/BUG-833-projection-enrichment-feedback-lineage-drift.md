---
status: 调查中
opened: 2026-12-20
severity: P1
source: contract
fix: none
family: none
---

# BUG-833: 投影增强把 G12 表格错误标成 `corrupt`、静默丢弃 `FEEDBACK.md` 目录且 `lineage.rerunCount` 恒为 0

## 症状

投影层应如实呈现读错误与重跑历史（`history/iter-0`）。

实际观测见 `## 复现` 的 `[CONFIRMED]` 实测输出：旧实现没有阻止/修正该边界输入。

## 根因

`FEEDBACK.md` 表格缺分隔行（G12）时 `readErrors` 为空却以 `unreadable` 阻断并进入 `corrupt/canAct=false`；`FEEDBACK.md` 为目录时 `errors` 与 `readErrors` 双双为 0；真实执行 `rerun` 生成 `history/iter-0` 后，`projection.lineage.rerunCount` 仍为 `0`。

定位：[projection.ts](../../packages/bizsim-pack/src/cockpit/projection.ts#L674)（`buildProjection`）

## 复现

- 发现方式：`contract` — 先读合同/源码，再用隔离临时目录脚本对入口做边界输入实证（exit 0）。
- Round 1 候选簇：`C5` — Cockpit 路由校验、会话接管与投影一致性。
- 触发输入/入口：见 `## 根因` 中点名的输入与入口；实测记录如下（逐字取自本轮 `[CONFIRMED]` 输出）：

```text
`[CONFIRMED] R1-25 [P1] g12ReadErrs=0 g12Blockers=["unreadable"] sit=corrupt/false dirErrs=0/0 hasHistory=true lineage={"parentRun":null,"iteration":1,"rerunCount":0}`。
```

## 本该红的检查

- 现有 cockpit routes / projection 测试没有覆盖 NUL、失败回滚、EACCES 批量、syncStale / sync 投影、lineage 与 legacy 状态；投影一致性红测缺失。
- 修就绪时须先在建议泳道（`tests/lib/cockpit/routes-adversarial.spec.ts / tests/lib/cockpit/consistency-oracle.spec.ts`）加负控红测；现有测试全部绿但未拦住本卡输入。

## 修复编组

- 编组: solo
- 共同契约: 候选簇 C5（Cockpit 路由校验、会话接管与投影一致性）；修就绪时再按同一契约确认 cluster / solo。
- 同组: none
- 不并组: none

## 修好判据

- 用 `## 复现` 的最小输入复跑，旧实现的错误结果不再出现（改为拒绝、结构化错误、有界结果或正确投影）。
- 在建议泳道新增永久回归：旧实现先红、修复后绿；合法输入与相邻路径的既有行为保持绿色。

## 红绿证据

尚未修复（状态 `调查中`）；`修就绪` / `已落修` 时补先红、后绿、变异与 reverse diff。

## 修复关联

- 本卡来源：`contract`（Round 1 动态猎虫，`[CONFIRMED]` 实测）。
- 建议迭代入口：[projection.ts](../../packages/bizsim-pack/src/cockpit/projection.ts#L674)（`buildProjection`）
- 建议修复泳道：`tests/lib/cockpit/routes-adversarial.spec.ts / tests/lib/cockpit/consistency-oracle.spec.ts`（待修时落盘）。
