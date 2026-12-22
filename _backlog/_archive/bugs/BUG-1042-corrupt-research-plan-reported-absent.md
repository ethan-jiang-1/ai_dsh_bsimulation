---
status: 不修
opened: 2026-12-23
severity: P1
source: contract
fix: none
family: round6-cockpit-projection-truth
review: agent
reviewed: 2026-12-22
reviewer: subagent:2b9608b4-751b-49b3-91cb-8636fc29aac1
review_note: Direct contradiction with pinned test tests/lib/cockpit/projection-v9.spec.ts:165 asserting degraded.research.status === 'absent' while blockers reports kind: 'unreadable'.
---

# BUG-1042: `collectResearchState()` reports `status: 'absent'` for corrupt `research/plan.json`

## 症状

当 `research/plan.json` 存在但内容是损坏 JSON 或不可读时，`buildProjection()` 在 `readErrors[]` 中记录了解析错误，却同时返回 `research: { status: 'absent', urlCount: 0, approved: false }`。下游 `dossier-sections.tsx` 据 `research.status !== 'absent'` 判断，会直接隐藏研究区块，表现得如同该 case 从未创建过研究计划。

违反 `openspec/specs/cockpit/projection/spec.md`（投影不得把存在但损坏/不可读的 artifact 伪装为缺失）。

## 根因

`collectResearchState`（`packages/bizsim-pack/src/cockpit/projection-enrichment.ts`）在 `!res.ok` 分支中，仅在 `res.status !== 'absent'` 时向 `errors` 追加一行，随后无论是缺失还是损坏/不可读都无差别返回 `{ status: 'absent', urlCount: 0, approved: false }`。

Boundary: 文件确实不存在时（`res.status === 'absent'`）仍须返回 `{ status: 'absent', urlCount: 0, approved: false }` 且不添加 `readErrors`。

## 复现

动态复现脚本（`pnpm exec tsx`）：

1. 初始化 case，创建 `research/plan.json` 并写入 `"{not valid json"`。
2. 调用 `buildProjection(runDir)`。

**Observed**:
- `research: { status: 'absent', urlCount: 0, approved: false }`
- `readErrors: ["research/plan.json: Expected property name or '}' in JSON at position 1 (line 1 column 2)"]`

**Expected**:
- `research.status` 为 `'unreadable'`（或明确错误态，不得为 `'absent'`），`urlCount: 0`, `approved: false`。

## 本该红的检查

**缺失检查面：断言**。`BUG-875` 仅覆盖 `researchApprovalOf` 批准逻辑，未测损坏 `research/plan.json` 时 `research.status` 字段值。

## 修复编组

- 编组: cluster
- 同组: BUG-1037

## 修好判据

- 永久回归: `tests/lib/cockpit/round2-projection-truth.spec.ts` :: `corrupt research/plan.json is reported unreadable instead of absent`

## 红绿证据

- 待修（当前状态 `调查中`）。

## 修复关联

- `packages/bizsim-pack/src/cockpit/projection-enrichment.ts` (`collectResearchState`)
- `packages/bizsim-pack/src/client/decision/dossier-sections.tsx`
- `openspec/specs/cockpit/projection/spec.md`
