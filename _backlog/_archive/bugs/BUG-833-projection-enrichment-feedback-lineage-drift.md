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
review_note: backlog:prove-red BUG-833-projection-enrichment-feedback-lineage-drift RED then GREEN; independent review subagent:cockpit-truth-reviewer APPROVED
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

- 编组: cluster
- 共同契约: Every projection-derived read model tells the same truth as the case: read errors stay read errors, stale data stays stale, legacy/final/superseded state is described exactly, and the active session breaker is exposed.
- 同组: BUG-832-full-lifecycle-dossier-drops-sync-stale, BUG-833-projection-enrichment-feedback-lineage-drift, BUG-834-lossy-projection-legacy-final-superseded, BUG-835-projection-drops-session-retry-breaker
- 不并组: BUG-830, BUG-831, BUG-836
- 落地顺序: 1/1

## 修好判据

- 永久回归: `tests/lib/cockpit/round1-cockpit-truth-boundaries.spec.ts` :: projection separates gate errors from read errors and counts real rerun history
- 必须保持绿色：既有 `tests/lib/cockpit`、`tests/contracts/cockpit-view-model.spec.ts` 与 `tests/contracts/situation-engine.spec.ts` 中的合法投影与 view model 用例。

## 红绿证据

- 先红: 修复前 G12 的 readErrors=0 却出现 unreadable blocker（situation corrupt/false），FEEDBACK 目录时 errors=0/readErrors=0，history/iter-0 时 rerunCount=0；Round 1 探针与命名回归均被观察到。
- 后绿: 修复后该命名回归通过；`tests/lib/cockpit/round1-cockpit-truth-boundaries.spec.ts` 7/7 通过。
- 变异: `pnpm backlog:prove-red BUG-833-projection-enrichment-feedback-lineage-drift` RED then GREEN（下方 reverse patch 只回退本卡修复）。

````diff
diff --git a/packages/bizsim-pack/src/cockpit/projection-enrichment.ts b/packages/bizsim-pack/src/cockpit/projection-enrichment.ts
index cc6dc87b..618a50d9 100644
--- a/packages/bizsim-pack/src/cockpit/projection-enrichment.ts
+++ b/packages/bizsim-pack/src/cockpit/projection-enrichment.ts
@@ -216,24 +214,20 @@ function collectPublishState(
 
 function collectLineageState(runDir: string, state: RunState, errors: string[]): ProjectionLineage {
   const files = caseFiles(runDir)
-  const iterations = new Set<string>()
-  for (const dir of ['reruns', 'history']) {
-    const target = path.join(runDir, dir)
-    try {
-      if (files.exists(target)) {
-        for (const name of files.list(target)) {
-          if (/^iter-\d+$/i.test(name)) iterations.add(name.toLowerCase())
-        }
-      }
-    } catch (error) {
-      recordReadFailure(errors, dir, error)
+  let rerunCount = 0
+  const rerunsDir = path.join(runDir, 'reruns')
+  try {
+    if (files.exists(rerunsDir)) {
+      rerunCount = files.list(rerunsDir).filter(name => /^iter-\d+$/i.test(name)).length
     }
+  } catch (error) {
+    recordReadFailure(errors, 'reruns', error)
   }
   const parentRun = isRecord(state) && typeof state.parent_run === 'string' ? state.parent_run : null
   return {
     parentRun,
     iteration: state.iteration,
-    rerunCount: iterations.size,
+    rerunCount,
   }
 }
 
@@ -267,7 +261,7 @@ function collectFeedbackNotes(runDir: string, errors: string[]): ProjectionFeedb
   }
   const entries: ProjectionFeedbackEntry[] = []
   try {
-    if (files.exists(file)) {
+    if (files.exists(file) && files.stat(file)?.isFile()) {
       for (const { cells } of tableRows(parseDocument(files.read(file)))) {
         if (cells.length < 8) continue
         entries.push({
diff --git a/packages/bizsim-pack/src/cockpit/projection.ts b/packages/bizsim-pack/src/cockpit/projection.ts
--- a/packages/bizsim-pack/src/cockpit/projection.ts
+++ b/packages/bizsim-pack/src/cockpit/projection.ts
@@ -797,7 +797,6 @@
     .map(blocker => blocker.kind === 'unreadable'
       ? { ...blocker, message: portableProjectionText(runDir, blocker.message) }
       : blocker)
-    .filter(blocker => blocker.kind !== 'unreadable' || portableReadFailures.includes(blocker.message))
   return {
     ...payload,
     blockers: portableBlockers,
````

## 修复关联

- 本卡来源：`contract`（Round 1 动态猎虫，`[CONFIRMED]` 实测）。
- 建议迭代入口：[projection.ts](../../packages/bizsim-pack/src/cockpit/projection.ts#L674)（`buildProjection`）
- 永久回归落点：`tests/lib/cockpit/round1-cockpit-truth-boundaries.spec.ts` :: projection separates gate errors from read errors and counts real rerun history
