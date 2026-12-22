---
status: 调查中
opened: 2026-12-23
severity: P1
source: contract
fix: none
family: round6-state-owner-parity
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

待修复阶段补齐（当前状态：`调查中`）。

- 先红: pending
- 后绿: pending
- 变异: pending

## 修复关联

- `packages/bizsim-pack/src/lib/pack-id.ts`（`acceptedMatches`、`compareAgentPack`）
- `packages/bizsim-pack/src/lib/pack-accept.ts`
- `tests/lib/case/pack-id.spec.ts`
