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
review_note: backlog:prove-red BUG-834-lossy-projection-legacy-final-superseded RED then GREEN; independent review subagent:cockpit-truth-reviewer APPROVED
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

- 编组: cluster
- 共同契约: Every projection-derived read model tells the same truth as the case: read errors stay read errors, stale data stays stale, legacy/final/superseded state is described exactly, and the active session breaker is exposed.
- 同组: BUG-832-full-lifecycle-dossier-drops-sync-stale, BUG-833-projection-enrichment-feedback-lineage-drift, BUG-834-lossy-projection-legacy-final-superseded, BUG-835-projection-drops-session-retry-breaker
- 不并组: BUG-830, BUG-831, BUG-836
- 落地顺序: 1/1

## 修好判据

- 永久回归: `tests/lib/cockpit/round1-cockpit-truth-boundaries.spec.ts` :: projection reports legacy readiness, invalid FINAL, and superseded publish truthfully
- 必须保持绿色：既有 `tests/lib/cockpit`、`tests/contracts/cockpit-view-model.spec.ts` 与 `tests/contracts/situation-engine.spec.ts` 中的合法投影与 view model 用例。

## 红绿证据

- 先红: 修复前缺 schema 的 legacy readiness=not_ready 且 projection.legacy=false，FINAL 目录时 publish.verified=true，superseded 时 publish.published=true/stage=published；Round 1 探针与命名回归均被观察到。
- 后绿: 修复后该命名回归通过；`tests/lib/cockpit/round1-cockpit-truth-boundaries.spec.ts` 7/7 通过。
- 变异: `pnpm backlog:prove-red BUG-834-lossy-projection-legacy-final-superseded` RED then GREEN（下方 reverse patch 只回退本卡修复）。

````diff
diff --git a/packages/bizsim-pack/src/cockpit/projection-enrichment.ts b/packages/bizsim-pack/src/cockpit/projection-enrichment.ts
index cc6dc87b..618a50d9 100644
--- a/packages/bizsim-pack/src/cockpit/projection-enrichment.ts
+++ b/packages/bizsim-pack/src/cockpit/projection-enrichment.ts
@@ -200,12 +200,10 @@ function collectPublishState(
   const status = typeof state.status === 'string' ? state.status : ''
   const closedUnpublished = state.phase === 'closed' && status === 'closed_unpublished'
   const acceptedWorkingView = state.phase === 'closed' && status === 'accepted_working_view'
-  const superseded = state.phase === 'closed' && status === 'superseded'
-  const published = state.phase === 'closed' && !closedUnpublished && !superseded
-  const finalIsFile = finalInfo.exists && !errors.some(line => /^deliverables\/FINAL\.md:/.test(line))
+  const published = state.phase === 'closed' && !closedUnpublished
   return {
     published,
-    verified: receiptCount > 0 && finalIsFile,
+    verified: receiptCount > 0 && finalInfo.exists,
     finalExists: finalInfo.exists,
     receiptCount,
     status,
diff --git a/packages/bizsim-pack/src/lib/brief-readiness.ts b/packages/bizsim-pack/src/lib/brief-readiness.ts
index 8928a7c6..eb254d62 100644
--- a/packages/bizsim-pack/src/lib/brief-readiness.ts
+++ b/packages/bizsim-pack/src/lib/brief-readiness.ts
@@ -1,5 +1,4 @@
 import path from 'node:path'
-import { stateSchemaVersion } from './compat.ts'
 import { parseDocument, registerRows } from './document.ts'
 import { readState, type RunState } from './state.ts'
 import { caseFiles, isArtifactReadError } from './read.ts'
@@ -93,7 +92,7 @@ export function readiness(runDir: string, options: ReadinessOptions = {}): Readi
   if (runState === null) {
     try { runState = readState(runDir) } catch { runState = null }
   }
-  if (runState && stateSchemaVersion(runState) < BRIEF_SCHEMA_VERSION) {
+  if (runState && typeof runState.run_schema_version === 'number' && runState.run_schema_version < BRIEF_SCHEMA_VERSION) {
     return { state: 'legacy', completeness: 'legacy', evidence: 'legacy', judgments: 'legacy', missing: [], errors: [] }
   }
   if (briefError) {
````

## 修复关联

- 本卡来源：`contract`（Round 1 动态猎虫，`[CONFIRMED]` 实测）。
- 建议迭代入口：[brief-readiness.ts](../../packages/bizsim-pack/src/lib/brief-readiness.ts#L89)（`readiness`）· [projection.ts](../../packages/bizsim-pack/src/cockpit/projection.ts#L674)（`buildProjection`）
- 永久回归落点：`tests/lib/cockpit/round1-cockpit-truth-boundaries.spec.ts` :: projection reports legacy readiness, invalid FINAL, and superseded publish truthfully
