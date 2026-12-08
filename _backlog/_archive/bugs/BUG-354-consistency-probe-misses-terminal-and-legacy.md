---
status: 已修
opened: 2026-12-02
severity: P2
fix: projection-decision-authority
review: agent
reviewed: 2026-12-02
reviewer: subagent:af2a071c-9ad1-415f-b431-d6a51d11c7c4
review_note: backlog:prove-red BUG-354-consistency-probe-misses-terminal-and-legacy RED then GREEN (the oracle asks the writer)
---

# BUG-354: consistency probe treats only blocked as terminal and flags an acceptable legacy run

> **探针缺陷（非产品缺陷）**。按作战卡「发现探针本身坏了，要单独记一条"探针缺陷"，不和产品缺陷混在一起」。

## 症状

`probes/e2e/consistency.mjs` 对真实不一致全绿，却把一例正常的 legacy run 判红：

```text
ok   case-multi-3            [human_review_needed/reviewed] hitl=candidate_disposition   ← BUG-353，探针放行
ok   case-superseded-intake  [superseded/intake]            hitl=frame_run               ← BUG-337，探针放行
FAIL case-legacy-reviewed    legacy brief but projection offers hitl.type=review_route   ← 误报
11/12 cases agree with their state.json
```

对 `case-legacy-reviewed`（schema=8）CLI 实际**接受** `review_route finalize`，投影给出该 HITL 是对的；探针假定 legacy run 一律不可作答。

## 根因

**触发**：`probes/e2e/consistency.mjs` 跑在含 superseded 与 legacy 的 workspace。

**机制**：探针自己实现 oracle：`hitlIsTerminal = (hitl) => hitl?.type === 'blocked'`，并用 `readiness.state === 'legacy'` 判"不可作答"。它没有问 writer"这个决策 CLI 接不接受"，而是把 status/readiness 白名单当成答案——与 BUG-353 的产品缺陷是同一机制的检查器版本：oracle 复刻了一份规则，于是和 reader 一起漏。

**症状**：两个真缺陷全绿（`case-superseded-intake`、`case-multi-3`），一个 writer 实际接受的 legacy run 被判红。

**边界**：blocked 例仍须报一致；无 HITL 的 run 不受影响。

**证伪**：反向补丁恢复旧 `hitlIsTerminal`，探针自测必须红。

## 复现

```sh
node --test --test-name-pattern="the oracle" tests/lib/cockpit/consistency-oracle.spec.mjs
# 两个用例即复现：给 oracleProblems 喂一个 writer 会拒绝的 hitl（必须报），
# 再喂一个 legacy readiness 但 writer 接受的 hitl（必须不报）
```

## 本该红的检查

- **探针自检**：探针没有针对 BUG-333/BUG-337 家族的负例（superseded/closed 仍给 HITL）。
- **对账**：判定用"status 白名单"而不是"CLI 是否接受这个决策"，与它自己的 oracle 描述不一致。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-353-projection-offers-h2-before-validated
- 同组: BUG-353-projection-offers-h2-before-validated, BUG-337-superseded-run-projected-as-pending-hitl, BUG-355-block-disposition-never-clears-feedback-request, BUG-354-consistency-probe-misses-terminal-and-legacy
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/lib/cockpit/consistency-oracle.spec.mjs :: the oracle flags a projection that offers a decision the writer refuses
- 边界: 第二个用例 `the oracle does not invent a rule about legacy briefs` 必须同时绿；探针对 `blocked` 与无 HITL 例的既有判定保持。

## 红绿证据

- 先红: `node --test --test-name-pattern="the oracle" tests/lib/cockpit/consistency-oracle.spec.mjs` -> `oracle passed a decision the writer refuses: []` 与 `oracle wrongfully rejected an acceptable legacy ask: ["legacy brief but projection offers hitl.type=review_route"]`
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red <card>`（反向补丁见下）

```diff
--- a/probes/e2e/consistency.mjs
+++ b/probes/e2e/consistency.mjs
@@ -72,10 +72,9 @@
   if ((status === 'closed' || state.phase === 'closed') && hitl) {
     problems.push(`run is closed but projection offers hitl.type=${hitl.type}`);
   }
-  // The projection may only offer what the writer would accept. This is the same
-  // predicate the projection consults, so the oracle cannot drift from it.
-  if (hitl && hitl.type !== 'blocked' && writerAccepts(runDir, state, hitl.type).length === 0) {
-    problems.push(`projection offers hitl.type=${hitl.type} but the writer refuses every option`);
+  // A brief that could not be read must not render a confident decision ask.
+  if (projection?.readiness?.state === 'legacy' && hitl && !hitlIsTerminal(hitl)) {
+    problems.push(`legacy brief but projection offers hitl.type=${hitl.type}`);
   }
   // The projected run must be the run we asked for.
   const projectedId = projection?.run?.id ?? null;
```

## 修复关联

- fix change: `openspec/changes/archive/2026-12-02-projection-decision-authority`
- 落地: `probes/e2e/consistency.mjs` 与 `tests/lib/cockpit/consistency-oracle.spec.mjs`（`oracleProblems` 问 `decisionRejection`，删除 legacy 豁免）
- 扫过的同类位置: 探针的 `blocked` / `closed` 两条判定保留；`node probes/e2e/consistency.mjs --workspace runtime/explore/c1-2026-12-02/ws` 由 11/12 变为 12/12
