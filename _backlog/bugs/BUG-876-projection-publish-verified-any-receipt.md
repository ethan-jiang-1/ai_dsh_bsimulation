---
status: 调查中
opened: 2026-12-21
severity: P1
source: contract
fix: none
family: none
---

# BUG-876: projection.publish.verified counts any receipt line and the dossier says Verified published while publishRun refuses

## 症状

给 assessment/ASSESSMENT.md 记录 `deliverables/presented` 事件（不是 FINAL.md），再置 phase closed / status closed_unpublished / session_id 后：

```text
publish={"published":false,"verified":true,"finalExists":true,"receiptCount":1,
         "status":"closed_unpublished","closedUnpublished":true,"acceptedWorkingView":false}
publishRun -> "cannot publish: no matching receipt at .../logs/present.jsonl; ..."
```

dossier 的 `publishSummaryText` 先看 `pub.verified`，显示「Verified published (1 receipt(s))」，而 `publishRun` 会拒绝。违反 run/evidence「closed runs publish only after present via log or portable receipt（FINAL.md 呈现）」。

## 根因

`collectPublishState`（cockpit/projection-enrichment.ts）的 `verified = receiptCount > 0 && finalIsFile`，`receiptCount` 只是 logs/present.jsonl 的非空行数：不校验 receipt 的 `path`（必须是 deliverables/FINAL.md）、session 或 seq 有效性。`publishRun` 用 `findPresentReceipt(runDir, state.session_id, 'deliverables/FINAL.md')` 并拒绝此例。既有 `projection-v9.spec.ts` 甚至对 `{"ok":true}` 一行断言 `verified === true`。

## 复现

`pnpm exec tsx runtime/round2-hunt/cockpit-workspace/poc.ts`（E4 段）

## 本该红的检查

没有「`publish.verified` 必须要求 FINAL.md 的 receipt 且 session 匹配」的投影-谓词一致性断言；旧测试把任意 receipt 行固化为 verified。

## 修复编组

- 编组: solo
- 不并组: none

## 修好判据

- 永久回归: tests/lib/cockpit/round2-projection-truth.spec.ts :: `publish.verified requires a FINAL.md receipt for the current session`
- 必须保持：真实 FINAL.md receipt 的 verified 与已发布状态。

## 红绿证据

未修（调查中）。

## 修复关联

- `packages/bizsim-pack/src/cockpit/projection-enrichment.ts`（`collectPublishState`）
- `packages/bizsim-pack/src/lib/publish.ts`（`findPresentReceipt`）
- `packages/bizsim-pack/src/client/decision/dossier-sections.tsx`（`publishSummaryText`）
- 契约：`openspec/specs/run/evidence/spec.md`
