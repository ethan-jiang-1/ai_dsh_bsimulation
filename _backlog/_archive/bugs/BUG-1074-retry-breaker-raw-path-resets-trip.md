---
status: 已修
opened: 2026-12-23
severity: P1
source: contract
fix: round7-host-fences-and-session-lifecycle
family: none
review: agent
reviewed: 2026-12-23
reviewer: subagent:8c6c6969-6188-4eaf-bdc4-11d845269dc6
review_note: backlog:prove-red BUG-1074-retry-breaker-raw-path-resets-trip RED -> GREEN; APPROVED by subagent:8c6c6969-6188-4eaf-bdc4-11d845269dc6
---

# BUG-1074: retry-breaker clearIfStateChanged compares raw stateRunDir, resetting active trip via symlink alias

## 症状

Alternating between canonical and symlinked spellings of the same case directory resets the failure streak to `0` and bypasses `BIZSIM_RETRY_CIRCUIT_BREAKER`.

## 根因

`packages/bizsim-pack/src/host/retry-breaker.ts` (`clearIfStateChanged`) checks `current.stateRunDir !== runDir` without canonicalizing `runDir` (unlike `readRetryBreakerSnapshot`). Boundary: switching to a genuinely different canonical case or mutating `state.json` still resets the streak.

## 复现

Trigger 4 failing `bash` calls on `ws/runs/case-a` (`BIZSIM_RETRY_CIRCUIT_BREAKER`), then switch `workingDirectory.get()` to `ws-link/runs/case-a` (symlink to `ws`):
- Guard returns `undefined`, `tracker.streaks.size === 0`.

## 本该红的检查

`retry-breaker` 软链路径规范化测试仅覆盖 `readRetryBreakerSnapshot`，漏测 `clearIfStateChanged`。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: `tests/lib/host/round7-host-fences.spec.ts` :: `keeps breaker tripped across canonical and symlinked runDir aliases`

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "keeps breaker tripped across canonical and symlinked runDir aliases" tests/lib/host/round7-host-fences.spec.ts` -> failed with reverse patch applied
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-1074-retry-breaker-raw-path-resets-trip`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/host/retry-breaker.ts a/packages/bizsim-pack/src/host/retry-breaker.ts
index bbec40a8..17068305 100644
--- b/packages/bizsim-pack/src/host/retry-breaker.ts
+++ a/packages/bizsim-pack/src/host/retry-breaker.ts
@@ -170,11 +170,9 @@ function clearIfStateChanged(
 ): RetryStreakState | null {
   const current = tracker.streaks.get(sessionId)
   if (!current) return null
-  const rawRunDir = resolveRunScope(ctx, agent)
-  const runDir = rawRunDir === null ? null : canonicalPath(rawRunDir)
+  const runDir = resolveRunScope(ctx, agent)
   const fp = fingerprintStateFile(runDir)
-  const prevRunDir = current.stateRunDir === null ? null : canonicalPath(current.stateRunDir)
-  if (prevRunDir !== runDir || (current.stateFingerprint !== null && fp !== current.stateFingerprint)) {
+  if (current.stateRunDir !== runDir || (current.stateFingerprint !== null && fp !== current.stateFingerprint)) {
     tracker.streaks.delete(sessionId)
     return null
   }
```

## 修复关联

- `tests/lib/host/round7-host-fences.spec.ts`
- fix change: `round7-host-fences-and-session-lifecycle`
- `packages/bizsim-pack/src/host/retry-breaker.ts` (`clearIfStateChanged`)
- 来源：Round 7 Hunter #1（Round 6 `BUG-995` 相邻未修面）。
