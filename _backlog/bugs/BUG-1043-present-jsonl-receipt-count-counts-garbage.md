---
status: 修就绪
opened: 2026-12-23
severity: P1
source: contract
fix: none
family: round6-cockpit-projection-truth
---

# BUG-1043: `collectPublishState()` counts arbitrary garbage/non-FINAL lines in `logs/present.jsonl` as `receiptCount`

## 症状

当 `logs/present.jsonl` 包含损坏 JSON 行、无关对象、其它 session 的记录或非 `FINAL.md` 的回执时，`buildProjection()` 的 `publish.receiptCount` 仍将所有非空行计为回执数量。若同时存在一条合法回执，UI 会显示虚高的回执数（例如 `Verified published (3 receipt(s))`）。

违反 `openspec/specs/cockpit/projection/spec.md`（投影统计须忠实反映真实回执，不得夸大或误计数）。

## 根因

`collectPublishState`（`packages/bizsim-pack/src/cockpit/projection-enrichment.ts`）使用 `files.read(receiptFile).split('\n').filter(line => line.trim() !== '').length` 计算 `receiptCount`，既不解析 JSON 也不校验记录是否为合法的 `FINAL.md`（或匹配回执 schema）记录。

Boundary: 合法 JSONL 回执条目仍须正确计数；空文件或缺失文件保持 `receiptCount: 0`；`findPresentReceipt` 校验 `publish.verified` 的行为不变。

## 复现

动态复现脚本（`pnpm exec tsx`）：

1. 初始化 case，写入 `state.json`（`phase: 'closed', status: 'accepted_working_view', session_id: 'session-real'`）。
2. 向 `logs/present.jsonl` 写入：
   `'not json\n{"foo":"bar"}\n\n{"session_id":"other","path":"basis/BASIS.md"}\n'`
3. 调用 `buildProjection(runDir)`。

**Observed**:
- `publish: { published: true, verified: false, finalExists: false, receiptCount: 3, status: 'accepted_working_view', closedUnpublished: false, acceptedWorkingView: true }`

**Expected**:
- `receiptCount: 0`（损坏行、空 schema 对象及非 `FINAL.md` / 非匹配回执不得计入）。

## 本该红的检查

**缺失检查面：断言**。`BUG-876` 回归仅断言了 `publish.verified === false`，未断言 `publish.receiptCount` 排除非法/无关行。

## 修复编组

- 编组: cluster
- 同组: BUG-1037
- 不并组: BUG-876（仅覆盖 `publish.verified`，已归档）

## 修好判据

- 永久回归: `tests/lib/cockpit/round2-projection-truth.spec.ts` :: `present.jsonl receiptCount ignores corrupt and non-FINAL lines`

## 红绿证据

- 待修（当前状态 `调查中`）。

## 修复关联

- `packages/bizsim-pack/src/cockpit/projection-enrichment.ts` (`collectPublishState`)
- `packages/bizsim-pack/src/lib/present-receipt.ts` (`findPresentReceipt`)
- `openspec/specs/cockpit/projection/spec.md`
