---
status: 修就绪
opened: 2026-12-20
severity: P1
source: contract
fix: 2026-12-20-cockpit-projection-truth
family: cockpit-projection-truth
---

# BUG-832: `FullLifecycleDossier` 丢失 `syncStale` 信号，过期状态仍可交互

## 症状

视图数据过期（`syncStale: true`）时 UI 必须禁用操作并提示过期。

实际观测见 `## 复现` 的 `[CONFIRMED]` 实测输出：旧实现没有阻止/修正该边界输入。

## 根因

外层 VM 正确算出 `sync_stale / canAct=false`，但内层重构 VM 时丢弃 `syncStale`，变成 `none / canAct=true`（SSR 调用中 `FullLifecycleDossier` 因缺少上下文亦抛出渲染异常，且两层 VM 状态已发生实证分叉）。

定位：[dossier-sections.tsx](../../packages/bizsim-pack/src/client/decision/dossier-sections.tsx#L895)（`FullLifecycleDossier`）

## 复现

- 发现方式：`contract` — 先读合同/源码，再用隔离临时目录脚本对入口做边界输入实证（exit 0）。
- Round 1 候选簇：`C5` — Cockpit 路由校验、会话接管与投影一致性。
- 触发输入/入口：见 `## 根因` 中点名的输入与入口；实测记录如下（逐字取自本轮 `[CONFIRMED]` 输出）：

```text
`[CONFIRMED] R1-24 [P1] outer=sync_stale/false inner=none/true htmlHasErr=true htmlLen=31`。
```

## 本该红的检查

- 现有 cockpit routes / projection 测试没有覆盖 NUL、失败回滚、EACCES 批量、syncStale / sync 投影、lineage 与 legacy 状态；投影一致性红测缺失。
- 修就绪时须先在建议泳道（`tests/lib/cockpit/routes-adversarial.spec.ts / tests/lib/cockpit/consistency-oracle.spec.ts`）加负控红测；现有测试全部绿但未拦住本卡输入。

## 修复编组

- 编组: cluster
- 共同契约: Every projection-derived read model tells the same truth as the case: read errors stay read errors, stale data stays stale, legacy/final/superseded state is described exactly, and the active session breaker is exposed.
- 同组: BUG-832-full-lifecycle-dossier-drops-sync-stale, BUG-833-projection-enrichment-feedback-lineage-drift, BUG-834-lossy-projection-legacy-final-superseded, BUG-835-projection-drops-session-retry-breaker
- 不并组: BUG-830, BUG-831, BUG-836
- 落地顺序: 1/1

## 修好判据

- 永久回归: `tests/lib/cockpit/round1-cockpit-truth-boundaries.spec.ts` :: FullLifecycleDossier keeps a stale projection non-actionable
- 必须保持绿色：既有 `tests/lib/cockpit`、`tests/contracts/cockpit-view-model.spec.ts` 与 `tests/contracts/situation-engine.spec.ts` 中的合法投影与 view model 用例。

## 红绿证据

尚未修复（状态 `调查中`）；`修就绪` / `已落修` 时补先红、后绿、变异与 reverse diff。

## 修复关联

- 本卡来源：`contract`（Round 1 动态猎虫，`[CONFIRMED]` 实测）。
- 建议迭代入口：[dossier-sections.tsx](../../packages/bizsim-pack/src/client/decision/dossier-sections.tsx#L895)（`FullLifecycleDossier`）
- 永久回归落点：`tests/lib/cockpit/round1-cockpit-truth-boundaries.spec.ts` :: FullLifecycleDossier keeps a stale projection non-actionable
