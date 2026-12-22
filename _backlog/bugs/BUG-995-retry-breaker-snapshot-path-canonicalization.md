---
status: 修就绪
opened: 2026-12-23
severity: P1
source: contract
fix: round6-shell-and-host-fences
family: round6-host-state-side-effects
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

- 永久回归: `tests/lib/host/retry-breaker-edge-paths.spec.ts` :: `readRetryBreakerSnapshot matches active trips across symlinked runDir aliases`

## 红绿证据

- 待 `修就绪` / `已落修` 阶段补充先红/后绿及反向补丁。

## 修复关联

- `packages/bizsim-pack/src/host/retry-breaker.ts`（`readRetryBreakerSnapshot`）
- `packages/bizsim-pack/src/lib/paths.ts`（`canonicalPath`）
- `tests/lib/host/retry-breaker-edge-paths.spec.ts`
