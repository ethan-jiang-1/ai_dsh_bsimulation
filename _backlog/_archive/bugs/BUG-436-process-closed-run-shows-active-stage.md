---
status: 已修
opened: 2026-12-04
severity: P1
fix: fix-cockpit-route-guards-and-projections
family: none
review: agent
reviewed: 2026-12-04
reviewer: subagent:d5acdaaf-7211-4da2-bf93-f43ed76e1aba
review_note: backlog:prove-red BUG-436-process-closed-run-shows-active-stage RED then GREEN; archived in 2026-12-04-fix-cockpit-route-guards-and-projections
---

# BUG-436: Process projection marks closed phase as active instead of done for closed_unpublished runs

## 症状

在 `Process` 过程视图中查看已结束并交付 `FINAL.md` 的 `closed_unpublished` 案件（例如 `case-rich`，`phase: "closed"`, `status: "closed_unpublished"`）时，第八阶段「已关闭」的摘要显示「已关闭并交付」，但阶段状态圆点与标签却错误显示为「进行中」（`stage: "active"`），而非「完成」（`stage: "done"`）。

违反契约：
- `openspec/specs/cockpit/projection/spec.md`（已关闭并交付的 run 应摘要为已交付，不得显示为未完成/进行中）

## 根因

- **Trigger**：`buildProcessDetail` 为 `phase === 'closed'` 且 `status === 'closed_unpublished'`（而非 `accepted_working_view`）的案件计算阶段状态。
- **Mechanism**：`packages/bizsim-pack/src/cockpit/process.mjs` 中 `stageOf` 仅判断 `phase.id === 'closed' && state?.status === 'accepted_working_view' ? 'done' : 'active'`，遗漏了 `state.mjs` 中同属合法已关闭终态的 `'closed_unpublished'`，导致所有未发布但已结案的 `closed` run 均被标为 `active`（「进行中」）。
- **Owner**：`packages/bizsim-pack/src/cockpit/process.mjs`（`stageOf`）。
- **Boundary**：未到 `closed` 的当前活跃阶段仍应为 `'active'`；被 gate 阻塞或 `blocked`/`superseded` 的阶段保持原判。
- **Falsifier**：对 `phase: 'closed', status: 'closed_unpublished'` 且 `FINAL.md` 存在的 run 调用 `buildProcessDetail`，`phases.find(p => p.id === 'closed').stage === 'done'`。

## 复现

1. 在隔离 dev GUI 打开 `Cases` 并打开 `case-rich`（`phase: "closed"`, `status: "closed_unpublished"`）。
2. 打开右侧栏 `BizSim Cockpit` → 切换到 `过程` 标签页。
3. 观察最后一行阶段：`已关闭  进行中  已关闭并交付`。

## 本该红的检查

`tests/lib/cockpit/cockpit.e2e.mjs` 或 `tests/contracts/cockpit-documents.spec.mjs` 未对 `phase: 'closed', status: 'closed_unpublished'` 断言 `closed` 阶段 `stage === 'done'`。

## 修复编组

- 编组: cluster
- 共同契约: `cockpit/projection`（驾驶舱读模型与路由安全投影一致）。
- 同组: BUG-452

## 修好判据

- 永久回归: tests/lib/cockpit/cockpit-process.spec.mjs :: buildProcessDetail marks closed stage done for both accepted_working_view and closed_unpublished
- 边界保持绿色: 未到达 `closed` 的活跃阶段仍为 `'active'`，受 gate 阻塞阶段保持 `'blocked'`。

## 红绿证据

- 先红: `node --test --test-name-pattern="buildProcessDetail marks closed stage done for both accepted_working_view and closed_unpublished" tests/lib/cockpit/cockpit-process.spec.mjs` -> `AssertionError: 'active' !== 'done'`
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-436-process-closed-run-shows-active-stage`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/cockpit/process.mjs
+++ b/packages/bizsim-pack/src/cockpit/process.mjs
@@ -349,10 +349,7 @@ function stageOf(phase, state, unresolved) {
   if (phase.state === 'current') {
     const blockedByGate = gates.some((gate) => unresolved.has(gate.gate) && /FAIL/i.test(gate.last));
     if (blockedByGate) return 'blocked';
-    return phase.id === 'closed'
-      && (state?.status === 'accepted_working_view' || state?.status === 'closed_unpublished')
-      ? 'done'
-      : 'active';
+    return phase.id === 'closed' && state?.status === 'accepted_working_view' ? 'done' : 'active';
   }
   return gates.some((gate) => gate.fails > 0) ? 'rework' : 'done';
 }
```

## 修复关联

- `openspec/changes/archive/2026-12-04-fix-cockpit-route-guards-and-projections/proposal.md`
- `packages/bizsim-pack/src/cockpit/process.mjs`
- `tests/lib/cockpit/cockpit-process.spec.mjs`
