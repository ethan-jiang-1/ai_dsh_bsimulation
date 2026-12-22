---
status: 修就绪
opened: 2026-12-23
severity: P1
source: contract
fix: none
family: round6-cockpit-projection-truth
---

# BUG-1041: `collectPublishState()` reports `published: true` (and `situation.stage: 'published'`) for `accepted_working_view` and `closed` + `blocked`

## 症状

1. 当 `state.json` 为 `phase: 'closed', status: 'accepted_working_view'` 时，`buildProjection()` 返回 `publish.published: true` 且 `publish.acceptedWorkingView: true`，同时 `deriveCaseSituation()` 返回 `stage: 'published'`。这与同一份 dossier 中 Delivery 分区显示的 `dossier.publishStatus.acceptedWorkingView`（“已接受工作视图（未正式发布）”）正面矛盾。
2. 当 `state.json` 为 `phase: 'closed', status: 'blocked'` 时，`buildProjection()` 同样返回 `publish.published: true`，`deriveCaseSituation()` 返回 `{ stage: 'published', owner: 'none', fault: 'blocked', canAct: true }`。

违反 `openspec/specs/cockpit/projection/spec.md`（生命周期中间态忠实投影）与 `openspec/specs/cockpit/ui/spec.md`（统一三轴状态）。

## 根因

`collectPublishState`（`packages/bizsim-pack/src/cockpit/projection-enrichment.ts`）使用否定排除式 `const published = state.phase === 'closed' && !closedUnpublished && !superseded`，未排除 `accepted_working_view` 与 `blocked` 等非发布状态。下游 `resolveStage`（`packages/bizsim-pack/src/client/contract/situation.ts`）直接信任 `if (p.publish?.published) return 'published'`。

Boundary: 真正已收口且已发布的闭案状态（以及 `publish.verified` 回执核验逻辑）须继续保持 `published: true` / `stage: 'published'`；`superseded` 与 `closed_unpublished` 保持 `published: false`。

## 复现

动态复现脚本（`pnpm exec tsx`）：

1. 初始化 case，将 `state.json` 改为 `{"phase":"closed","status":"accepted_working_view",...}`，调用 `buildProjection(runDir)` 与 `deriveCaseSituation({ projection })`。
2. 将 `state.json` 改为 `{"phase":"closed","status":"blocked",...}`，再次调用。

**Observed**:
- (1) `publish: { published: true, verified: false, finalExists: false, receiptCount: 0, status: 'accepted_working_view', closedUnpublished: false, acceptedWorkingView: true }`, `situation.stage: 'published'`
- (2) `publish: { published: true, verified: false, finalExists: false, receiptCount: 0, status: 'blocked', closedUnpublished: false, acceptedWorkingView: false }`, `situation: { stage: 'published', owner: 'none', fault: 'blocked', canAct: true }`

**Expected**:
- (1)(2) `publish.published === false`；`situation.stage === 'closed'`（而非 `'published'`）。

## 本该红的检查

**缺失检查面：状态组合断言**。`BUG-876` 只测了 `publish.verified`（`FINAL.md` 回执），未覆盖 `accepted_working_view` 与 `closed`+`blocked` 的 `publish.published` 和 `situation.stage` 一致性。

## 修复编组

- 编组: cluster
- 同组: BUG-1037
- 不并组: BUG-876（仅覆盖 `publish.verified` 回执，已归档）

## 修好判据

- 永久回归: `tests/lib/cockpit/round2-projection-truth.spec.ts` :: `accepted_working_view and closed blocked runs are not reported as published`

## 红绿证据

- 待修（当前状态 `调查中`）。

## 修复关联

- `packages/bizsim-pack/src/cockpit/projection-enrichment.ts` (`collectPublishState`)
- `packages/bizsim-pack/src/client/contract/situation.ts` (`resolveStage`)
- `openspec/specs/cockpit/projection/spec.md`
