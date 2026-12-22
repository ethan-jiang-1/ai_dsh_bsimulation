---
status: 已修
opened: 2026-12-23
severity: P1
source: contract
fix: round6-shell-and-host-fences
family: round6-host-state-side-effects
review: agent
reviewed: 2026-12-22
reviewer: subagent:ecb10744-3705-4e33-b5a4-eb7e7b06ae9d
review_note: pnpm backlog:prove-red BUG-995-retry-breaker-snapshot-path-canonicalization: RED (× readRetryBreakerSnapshot matches active trips across symlinked runDir aliases 4ms) / prove-red BUG-995-retry-breaker-snapshot-path-canonicalization: GREEN (tests/lib/host/retry-breaker-edge-paths.spec.ts :: readRetryBreakerSnapshot matches active trips across symlinked runDir aliases); approved by subagent:ecb10744-3705-4e33-b5a4-eb7e7b06ae9d
---

# BUG-995: `readRetryBreakerSnapshot` misses active trips when `runDir` differs by macOS `/var` vs `/private/var` symlink

## 症状

违反重试熔断器快照一致性。在 macOS 上（`/var` 为 `/private/var` 的符号链接），当 `tracker.streaks` 记录的 `stateRunDir` 是规范路径 `/private/var/...` 而查询方传入 `/var/...`（或反之）时，`readRetryBreakerSnapshot` 返回 `null`，隐藏了正在生效的熔断状态。

## 根因

`trigger → mechanism → symptom`：`packages/bizsim-pack/src/host/retry-breaker.ts` 的 `readRetryBreakerSnapshot` 仅使用 `path.resolve(runDir)` 与 `path.resolve(active.stateRunDir)` 做字符串相等比较，未使用 `packages/bizsim-pack/src/lib/paths.ts` 的 `canonicalPath`。遇到符号链接别名目录时两侧路径不等，导致提前返回 `null`。

boundary：真正属于不同 case 的 `runDir` 仍必须返回 `null`。

## 复现

```ts
const tracker = createRetryBreakerTracker()
const realCase = canonicalPath(caseDir) // /private/var/folders/...
const symlinkedCase = realCase.replace(/^\/private/, '') // /var/folders/...
tracker.streaks.set('s1', { signature: 'policy:BIZSIM_EGRESS', threshold: 3, count: 3, stateRunDir: realCase, stateFingerprint: null })
readRetryBreakerSnapshot(tracker, 's1', realCase)       // active
readRetryBreakerSnapshot(tracker, 's1', symlinkedCase)  // null
```

- Observed: `snapshot(realCase)` 返回 `{ active: true, signature: 'policy:BIZSIM_EGRESS', count: 3, threshold: 3 }`；`snapshot(symlinkedCase)` 返回 `null`。
- Expected: 两者返回同一 active snapshot。

## 本该红的检查

单元测试对写入和读取传递了完全相同的 `runDir` 字符串，未覆盖 `/var` 与 `/private/var` 等符号链接别名。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: tests/lib/host/retry-breaker-edge-paths.spec.ts :: readRetryBreakerSnapshot matches active trips across symlinked runDir aliases

## 红绿证据

- 先红: 反向补丁回退生产修复后 `tests/lib/host/retry-breaker-edge-paths.spec.ts :: readRetryBreakerSnapshot matches active trips across symlinked runDir aliases` 失败（见 `pnpm backlog:prove-red BUG-995-retry-breaker-snapshot-path-canonicalization`）。
- 后绿: 恢复修复后同一回归测试通过。
- 变异: `pnpm backlog:prove-red BUG-995-retry-breaker-snapshot-path-canonicalization`（反向补丁见下）。

```diff
diff --git b/packages/bizsim-pack/src/host/retry-breaker.ts a/packages/bizsim-pack/src/host/retry-breaker.ts
index 17068305..04fcad3e 100644
--- b/packages/bizsim-pack/src/host/retry-breaker.ts
+++ a/packages/bizsim-pack/src/host/retry-breaker.ts
@@ -1,6 +1,5 @@
 import path from 'node:path'
 import { lstatOrNull } from '../lib/case-ops.ts'
-import { canonicalPath } from '../lib/paths.ts'
 import { readJsonObject } from '../lib/read.ts'
 import { isRecord } from '../lib/value.ts'
 import { BIZSIM_ERROR_CODES, type ProjectionBreakerSnapshot } from '../shared/contracts.ts'
@@ -307,8 +306,8 @@ export function readRetryBreakerSnapshot(
   const active = tracker.streaks.get(sid)
   if (!active || active.count < active.threshold) return null
   if (typeof runDir === 'string' && runDir.trim() !== '') {
-    const resolvedRun = canonicalPath(path.resolve(runDir))
-    const activeResolved = active.stateRunDir ? canonicalPath(path.resolve(active.stateRunDir)) : null
+    const resolvedRun = path.resolve(runDir)
+    const activeResolved = active.stateRunDir ? path.resolve(active.stateRunDir) : null
     if (activeResolved === null || activeResolved !== resolvedRun) return null
     const fp = fingerprintStateFile(resolvedRun)
     if (active.stateFingerprint !== null && fp !== active.stateFingerprint) {
```

## 修复关联

- `packages/bizsim-pack/src/host/retry-breaker.ts`（`readRetryBreakerSnapshot`）
- `packages/bizsim-pack/src/lib/paths.ts`（`canonicalPath`）
- `tests/lib/host/retry-breaker-edge-paths.spec.ts`
