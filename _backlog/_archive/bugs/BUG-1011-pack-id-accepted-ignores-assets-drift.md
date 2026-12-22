---
status: 已修
opened: 2026-12-23
severity: P1
source: contract
fix: round6-gates-protocol-and-cli-truth
family: round6-state-owner-parity
review: agent
reviewed: 2026-12-22
reviewer: subagent:6833f269-72ba-4398-94c0-8b8a27ac917b
review_note: pnpm backlog:prove-red BUG-1011-pack-id-accepted-ignores-assets-drift: RED->GREEN; approved by subagent:6833f269-72ba-4398-94c0-8b8a27ac917b
---

# BUG-1011: pack-id.ts acceptedMatches() ignores assetsDigest drift forever after one accept-pack

## 症状

`compareAgentPack` 在未 accept 时严格要求完整身份元组一致（`name`、`version`、`behaviorDigest`、`assetsDigest` 缺一不可；只要 `scaffold/` 变化导致 `assetsDigest` 改变就判为 `mismatch`）。但只要案件执行过一次 `accept-pack`，`acceptedMatches` 在 `recorded.behaviorDigest` 存在时仅比对 `accepted.behavior_digest === current.behaviorDigest || accepted.digest === current.digest`，导致后续任意次 `scaffold/`（`assetsDigest` 与完整 `digest`）变更都永久保持 `status: 'accepted'`。

## 根因

Trigger → mechanism → symptom：
- `compareAgentPack`（`packages/bizsim-pack/src/lib/pack-id.ts`）对 `match` 分支显式执行 `sameName && sameAssets`。
- `acceptedMatches`（`packages/bizsim-pack/src/lib/pack-id.ts`）使用逻辑或 `accepted.behavior_digest === current.behaviorDigest || accepted.digest === current.digest`，未校验 `assetsDigest`（也未与 `accepted.digest` 绑定）。
- 同时与 `pack-id.ts` 顶部注释“assets drift is warned, not gated”之间也存在自相矛盾。

Owner：`packages/bizsim-pack/src/lib/pack-id.ts`（`acceptedMatches`、`compareAgentPack`）。

Boundary：
- 案件自身已通过 `accept-pack` 接受的那个确切 pack 身份（同 `digest` / `behaviorDigest` / `assetsDigest`）必须继续返回 `accepted`。
- `behaviorDigest` 变更时仍必须返回 `mismatch`。

## 复现

使用真实 `packIdentity()`（`laneC-repro.ts` C-15）：

```ts
const cur = packIdentity()
const recorded = { name: cur.name, version: cur.version, digest: '1'.repeat(64), behaviorDigest: '2'.repeat(64), assetsDigest: '3'.repeat(64) }
const accepted = { digest: '4'.repeat(64), behavior_digest: cur.behaviorDigest }
const driftedCurrent = { ...cur, digest: '5'.repeat(64), assetsDigest: '6'.repeat(64) }
compareAgentPack(recorded, driftedCurrent, accepted)
```

观察输出：

```text
C-15 OBSERVED: { status: 'accepted', expectedStatusIfTupleBound: 'mismatch' }
```

预期输出：统一 `match` 与 `accepted` 的身份元组语义——若 `assetsDigest` 纳入身份门禁，则上述场景应返回 `mismatch`；若仅警示不门禁，则 `match` 与 `accepted` 应一致且明确记录。

## 本该红的检查

**缺失检查面：断言（owner-pair 对称性）**。`pack-id` 测试分别覆盖了 `match` 对 `assetsDigest` 漂移报 `mismatch` 以及 `accept-pack` 后恢复通过，但未覆盖“accept 一次后再次改动 `assetsDigest`”。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: `tests/lib/case/pack-id.spec.ts` :: `compareAgentPack applies the same identity tuple rule before and after accept-pack`
- boundary：已接受的确切 pack 身份仍返回 `accepted`；`behaviorDigest` 变化仍返回 `mismatch`。

## 红绿证据

fix commit: `b5975d68` (base `01bafe08`, change `round6-gates-protocol-and-cli-truth`)

- 先红: `pnpm exec vitest run tests/lib/case/pack-id.spec.ts -t "compareAgentPack applies the same identity tuple rule before and after accept-pack"` -> fail before `b5975d68` (verified by prove-red reverse patch)
- 后绿: `pnpm exec vitest run tests/lib/case/pack-id.spec.ts -t "compareAgentPack applies the same identity tuple rule before and after accept-pack"` -> pass at `b5975d68`
- 变异: `pnpm backlog:prove-red BUG-1011-pack-id-accepted-ignores-assets-drift` (reverse patch embedded below)

```diff
diff --git b/packages/bizsim-pack/src/lib/pack-id.ts a/packages/bizsim-pack/src/lib/pack-id.ts
index 55b44c11..3480024f 100644
--- b/packages/bizsim-pack/src/lib/pack-id.ts
+++ a/packages/bizsim-pack/src/lib/pack-id.ts
@@ -9,7 +9,7 @@ import { stableStringify } from './value.ts'
 const SURFACE = ['package.json', 'cordis.patch.yml', 'lib', 'presets', 'scaffold', 'scripts'] as const
 /** Behavior surfaces a case depends on; docs/templates are snapshotted. */
 const BEHAVIOR_SURFACE = ['package.json', 'cordis.patch.yml', 'lib', 'presets', 'scripts'] as const
-/** Read-only assets copied into a case; their drift is gated as part of the pack identity tuple. */
+/** Read-only assets copied into a case; their drift is warned, not gated. */
 const ASSETS_SURFACE = ['scaffold'] as const
 
 export interface PackIdentity {
@@ -31,9 +31,6 @@ export interface RecordedPackIdentity {
 export interface AcceptedPackRecord {
   readonly digest?: string | undefined
   readonly behavior_digest?: string | undefined
-  readonly assets_digest?: string | null | undefined
-  readonly name?: string | undefined
-  readonly version?: string | undefined
 }
 
 export type CompareAgentPackResult =
@@ -222,19 +219,8 @@ function acceptedMatches(
   current: PackIdentity,
 ): boolean {
   if (!accepted) return false
-  // Enforce the same identity tuple fields as `compareAgentPack`'s match branch
-  // whenever the acceptance record carries them (BUG-1011). Legacy records
-  // without `assets_digest` fall back to digest/behavior matching.
-  if (accepted.name !== undefined && accepted.name !== current.name) return false
-  if (accepted.version !== undefined && accepted.version !== current.version) return false
-  if (accepted.assets_digest !== undefined && (accepted.assets_digest ?? null) !== (current.assetsDigest || null)) {
-    return false
-  }
   if (recorded.behaviorDigest) {
-    if (accepted.behavior_digest !== undefined) {
-      return accepted.behavior_digest === current.behaviorDigest
-    }
-    return accepted.digest === current.digest
+    return accepted.behavior_digest === current.behaviorDigest || accepted.digest === current.digest
   }
   return accepted.digest === current.digest
 }
```

## 修复关联

- `packages/bizsim-pack/src/lib/pack-id.ts`（`acceptedMatches`、`compareAgentPack`）
- `packages/bizsim-pack/src/lib/pack-accept.ts`
- `tests/lib/case/pack-id.spec.ts`
