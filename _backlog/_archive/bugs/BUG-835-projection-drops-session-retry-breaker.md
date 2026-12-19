---
status: 已修
opened: 2026-12-20
severity: P1
source: contract
fix: 2026-12-20-cockpit-projection-truth
family: cockpit-projection-truth
review: agent
reviewed: 2026-12-20
reviewer: subagent:cockpit-truth-reviewer
review_note: backlog:prove-red BUG-835-projection-drops-session-retry-breaker RED then GREEN; independent review subagent:cockpit-truth-reviewer APPROVED
---

# BUG-835: `/bizsim/projection` 丢弃 `session` 维度导致前端看不到已触发的重试熔断器

## 症状

当会话在 `retryBreaker.streaks` 中处于 `tripped: true` 时，投影响应应暴露 `breaker` 字段。

实际观测见 `## 复现` 的 `[CONFIRMED]` 实测输出：旧实现没有阻止/修正该边界输入。

## 根因

熔断器键为 `session-new::<runDir>`，而投影绑定路由未携带 `session` 查询该键，返回 `HTTP 200` 但 `breaker: undefined`。

定位：[cockpit/routes.ts](../../packages/bizsim-pack/src/cockpit/routes.ts#L829)（`registerCockpitRoutes`）

## 复现

- 发现方式：`contract` — 先读合同/源码，再用隔离临时目录脚本对入口做边界输入实证（exit 0）。
- Round 1 候选簇：`C5` — Cockpit 路由校验、会话接管与投影一致性。
- 触发输入/入口：见 `## 根因` 中点名的输入与入口；实测记录如下（逐字取自本轮 `[CONFIRMED]` 输出）：

```text
`[CONFIRMED] R1-27 [P1] projStatus=200 breakerField=undefined trackerKeys=["session-new::.../r127/ws/runs/case-brk"]`。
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

- 永久回归: `tests/lib/cockpit/round1-cockpit-truth-boundaries.spec.ts` :: projection route exposes the retry breaker found through the session query
- 必须保持绿色：既有 `tests/lib/cockpit`、`tests/contracts/cockpit-view-model.spec.ts` 与 `tests/contracts/situation-engine.spec.ts` 中的合法投影与 view model 用例。

## 红绿证据

- 先红: 修复前带 ?session=session-new 的 /bizsim/projection 200 响应 breaker=undefined（bindRoute 删除了 session 参数）；Round 1 探针与命名回归均被观察到。
- 后绿: 修复后该命名回归通过；`tests/lib/cockpit/round1-cockpit-truth-boundaries.spec.ts` 7/7 通过。
- 变异: `pnpm backlog:prove-red BUG-835-projection-drops-session-retry-breaker` RED then GREEN（下方 reverse patch 只回退本卡修复）。

````diff
diff --git a/packages/bizsim-pack/src/cockpit/routes.ts b/packages/bizsim-pack/src/cockpit/routes.ts
index 084a4025..6c2436e3 100644
--- a/packages/bizsim-pack/src/cockpit/routes.ts
+++ b/packages/bizsim-pack/src/cockpit/routes.ts
@@ -1058,6 +1033,7 @@ function applyResolvedRunToUrl(
 ): void {
   if (resolved?.run) {
     url.searchParams.set('run', resolved.run)
+    url.searchParams.delete('session')
     req.url = `${url.pathname}?${url.searchParams.toString()}`
   }
 }
````

## 修复关联

- 本卡来源：`contract`（Round 1 动态猎虫，`[CONFIRMED]` 实测）。
- 建议迭代入口：[cockpit/routes.ts](../../packages/bizsim-pack/src/cockpit/routes.ts#L829)（`registerCockpitRoutes`）
- 永久回归落点：`tests/lib/cockpit/round1-cockpit-truth-boundaries.spec.ts` :: projection route exposes the retry breaker found through the session query
