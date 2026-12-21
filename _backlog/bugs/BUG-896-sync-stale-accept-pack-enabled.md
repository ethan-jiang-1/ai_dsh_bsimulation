---
status: 调查中
opened: 2026-12-21
severity: P1
source: contract
fix: none
family: none
---

# BUG-896: Under syncStale the compat accept-pack control stays enabled and POSTs a state write

## 症状

openspec/specs/cockpit/ui/spec.md — "retain prior projection data with `syncStale: true` and `lastSuccessAt` on transient fetch failures while freezing action eligibility"; scenario: "action controls disable when `!situation.canAct`".

Case is `compatible_drift` with `recoverable:true`; a projection refresh then fails (500) and the store keeps the old data with `syncStale:true` (`situation.fault=sync_stale`, `canAct=false`). The CompatAcceptControl is still `disabled=false` and clicking it really POSTs `bizsim/case/accept-pack` (observed `[POC-accept] after stale: disabled= false`; `accept-pack POSTs under syncStale = 1`), mutating `pack_accept` from stale compatibility data. Other actions are frozen.

## 根因

`CompatBreakerBanners` (`client/decision/dossier-sections.tsx` L332-349) only renders the stale banner; `canAcceptPack` (L296-324) never consults `syncStale`/`canAct` and `CompatAcceptControl` only disables while `busy`.

## 复现

`npx vitest run --config runtime/round3-hunt/client-contract/vitest.poc.config.ts runtime/round3-hunt/client-contract/accept-pack-stale.spec.ts --reporter=verbose`

## 本该红的检查

`tests/lib/cockpit/round1-cockpit-truth-boundaries.spec.ts` "FullLifecycleDossier keeps a stale projection non-actionable" only asserts the stale banner and that brief.askInChat is hidden; no accept-pack negative under syncStale.

## 修复编组

- 编组: solo
- 不并组: none

## 修好判据

- 永久回归: tests/lib/cockpit/round1-cockpit-truth-boundaries.spec.ts :: under syncStale the accept-pack control is disabled and does not POST
- 必须保持：Healthy compatible_drift accept-pack stays enabled; stale banner copy stays.

## 红绿证据

未修（调查中）。

## 修复关联

- `packages/bizsim-pack/src/client/decision/dossier-sections.tsx`
- 本轮来源：Round 3 Round 1（contract 定向探索）；PoC 与日志在 `runtime/round3-hunt/`（gitignored）。

