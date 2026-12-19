---
status: 调查中
opened: 2026-12-20
severity: P1
source: contract
fix: none
family: none
---

# BUG-834: 有损投影：legacy 报 `not_ready`、`FINAL.md` 目录标 `verified=true`、`superseded` 标 `published`（限定项）

## 症状

遗留 Case、缺失/目录化的终稿与已废弃（`superseded`）运行不得给出误导性状态。

实际观测见 `## 复现` 的 `[CONFIRMED]` 实测输出：旧实现没有阻止/修正该边界输入。

## 根因

遗留 run 在 `checkBrief` 中为 `legacy=true` 但在 `readiness` 为 `not_ready` 且 `projection.legacy=false`；`FINAL.md` 为目录时 `/bizsim/final` 返回 400 而投影却声称 `final.exists=true` 与 `publish.verified=true`；`status='superseded'` 被投影为 `publish.published=true`、`stage='published'`。（限定：损坏 `cfo.json` 时 `panel=ok` 但整体 `readiness=ready_with_gaps`，未出现 `ready`。）

定位：[brief-readiness.ts](../../packages/bizsim-pack/src/lib/brief-readiness.ts#L89)（`readiness`）· [projection.ts](../../packages/bizsim-pack/src/cockpit/projection.ts#L674)（`buildProjection`）

## 复现

- 发现方式：`contract` — 先读合同/源码，再用隔离临时目录脚本对入口做边界输入实证（exit 0）。
- Round 1 候选簇：`C5` — Cockpit 路由校验、会话接管与投影一致性。
- 触发输入/入口：见 `## 根因` 中点名的输入与入口；实测记录如下（逐字取自本轮 `[CONFIRMED]` 输出）：

```text
`ready=ready_with_gaps/panel=ok/val=fail legacy=not_ready/gate=true/proj=false finalDir=400/projExists=true/verified=true/proc=undefined supPublished=true/stage=published`。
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
- 建议迭代入口：[brief-readiness.ts](../../packages/bizsim-pack/src/lib/brief-readiness.ts#L89)（`readiness`）· [projection.ts](../../packages/bizsim-pack/src/cockpit/projection.ts#L674)（`buildProjection`）
- 建议修复泳道：`tests/lib/cockpit/routes-adversarial.spec.ts / tests/lib/cockpit/consistency-oracle.spec.ts`（待修时落盘）。
