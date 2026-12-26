---
status: 已修
opened: 2026-12-26
severity: P1
source: audit
fix: state-mutate-expect-before-validate
family: state-precondition-omitted
review: agent
reviewed: 2026-12-26
reviewer: subagent:a77862cf-3e04-43ed-af98-b960304814c7
review_note: backlog:prove-red RED/GREEN verified for BUG-1209; M76/M77/M78 KILLED; build:pack, test:spec (190/1939), test:e2e (74/691) PASS; subagent:a77862cf-3e04-43ed-af98-b960304814c7 APPROVED
---

# BUG-1209: mutate-state-with-audit-validates-before-expect

## 症状

`mutateStateWithAudit()` in `packages/bizsim-pack/src/lib/state.ts` invokes `mutate(next)` and `validateState(next)` BEFORE checking `options.expect(state)`. When another writer has already moved `state.json` while the write was parked, the caller's `mutate` callback still executes against stale state and a validation failure masks the real stale-revision error (`staleMessage` / default stale message). In addition, `mutateState()` duplicates the lock/compat/mutate/validate/compass/writeTransaction loop instead of delegating to `mutateStateWithAudit()`.

## 根因

`mutateStateWithAudit()` and `mutateState()` duplicate the state-write transaction sequence in `packages/bizsim-pack/src/lib/state.ts`, and `mutateStateWithAudit()` drifted so `options.expect(state)` runs after `mutate(next)` and `validateState(next)` instead of immediately after `assertAgentPackCompat(runDir, state, options)`. Moving the precondition check right after `assertAgentPackCompat` and making `mutateState` delegate to `mutateStateWithAudit` restores a single owner for the state transaction and guarantees stale writers are rejected before any mutation callback or validation runs. Boundary: `assertAgentPackCompat` still runs before `expect`; `deriveCompass` and `writeTransaction` behavior are unchanged; `lifecycle.ts` / `publish.ts` custom `staleMessage` strings continue passing through unchanged. Falsifier: a test passing a failing `options.expect` and a corrupting `mutate` spy asserts the spy was called 0 times and the thrown error is the stale message (not a `validateState` error), and asserts identical behavior for `mutateState`. Checked rejected: `R-019` (single state writer).

## 复现

```sh
pnpm exec vitest run --config vitest.config.ts -t "mutateStateWithAudit checks options.expect before running mutate or validateState" tests/lib/run/lock-internals.spec.ts
```

## 本该红的检查

`tests/lib/run/lock-internals.spec.ts` tested `assertAgentPackCompat` across `mutateState` and `mutateStateWithAudit`, but never verified that `options.expect` runs before `mutate` and `validateState` or that both share one implementation.

## 修复编组

- 编组: solo
- 共同契约:
- 同组:
- 不并组:
- 类别: state-precondition-omitted
- 第几轮: 4
- 前提证伪: Prior implementations duplicated the state-mutation transaction between `mutateState` and `mutateStateWithAudit`; the audit copy placed `options.expect` after `mutate`/`validateState`, allowing stale mutations to run and validation errors to mask stale-state rejection.
- 升格: single-owner
- 升格资产: tests/lib/run/lock-internals.spec.ts
- 局部补丁理由:

## 修好判据

- 永久回归: tests/lib/run/lock-internals.spec.ts :: mutateStateWithAudit checks options.expect before running mutate or validateState

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "mutateStateWithAudit checks options.expect before running mutate or validateState" tests/lib/run/lock-internals.spec.ts` -> AssertionError: `/stale-audit-marker/` did not match `'Error: invalid phase: nonexistent-phase'`
- 后绿: `pnpm build:pack && pnpm test:spec` (147s PASS) && `pnpm test:e2e` (162s PASS)
- 变异: `pnpm backlog:prove-red BUG-1209-mutate-state-with-audit-validates-before-expect` RED GREEN

```diff
diff --git b/packages/bizsim-pack/src/lib/state.ts a/packages/bizsim-pack/src/lib/state.ts
index daeb0bdd..10aa8b55 100644
--- b/packages/bizsim-pack/src/lib/state.ts
+++ a/packages/bizsim-pack/src/lib/state.ts
@@ -758,16 +758,14 @@ export function mutateStateWithAudit(
   return withLock(runDir, () => {
     const state = readState(runDir)
     assertAgentPackCompat(runDir, state, options)
-    // A writer that decided on an earlier snapshot can refuse instead of
-    // mutating or validating stale state after another writer committed.
-    if (typeof options.expect === 'function' && !options.expect(state)) {
-      throw new Error(options.staleMessage ?? `run state changed since it was read (revision ${state.revision}); reread and retry`)
-    }
     const next = { ...state }
     mutate(next)
     next.updated_at = nowIso()
     next.revision = state.revision + 1
     validateState(next)
+    if (options.expect && !options.expect(state)) {
+      throw new Error(options.staleMessage ?? 'run moved while the write was parked')
+    }
     const compass = deriveCompass(runDir, next, options.pending ?? null)
     const entries: TransactionEntry[] = [
       { file: 'state.json', text: `${JSON.stringify(next, null, 2)}\n` },
@@ -791,7 +789,26 @@ export function mutateStateWithAudit(
 }
 
 export function mutateState(runDir: string, mutate: (draft: RunState) => void, options: MutateStateOptions = {}): RunState {
-  return mutateStateWithAudit(runDir, mutate, options)
+  return withLock(runDir, () => {
+    const state = readState(runDir)
+    assertAgentPackCompat(runDir, state, options)
+    // A writer that decided on an earlier snapshot can refuse instead of
+    // overwriting a fact another writer committed while it was parked.
+    if (typeof options.expect === 'function' && !options.expect(state)) {
+      throw new Error(options.staleMessage ?? `run state changed since it was read (revision ${state.revision}); reread and retry`)
+    }
+    const next: RunState = { ...state }
+    mutate(next)
+    next.updated_at = nowIso()
+    next.revision = state.revision + 1
+    validateState(next)
+    const compass = deriveCompass(runDir, next)
+    writeTransaction(runDir, [
+      { file: 'state.json', text: `${JSON.stringify(next, null, 2)}\n` },
+      { file: 'CURRENT.md', text: compass },
+    ])
+    return next
+  })
 }
 
 const NEXT_ACTION: Readonly<Record<string, string>> = {
```

## 修复关联

`packages/bizsim-pack/src/lib/state.ts`, `tests/lib/run/lock-internals.spec.ts`, `openspec/changes/state-mutate-expect-before-validate/`
