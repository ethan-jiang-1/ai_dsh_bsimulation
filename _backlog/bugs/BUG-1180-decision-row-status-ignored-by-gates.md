---
status: 调查中
opened: 2026-12-25
severity: P1
source: gate
fix: none
family: none
---

# BUG-1180: Gates ignore the decision row status column: draft rows still satisfy frame/authorize/review/final

## 症状

把 DECISIONS.md 里所有 `confirmed` cell 改成 `draft`：`checkFrame`、`checkAuthorize`、`checkReview`、
`checkFinal` 全都仍 `ok:true`，draft H2 仍能关闭 run。sibling consumer 已强制 status
（`researchApprovalOf`、`brief.checkConfirmedDecisions`、`checkSettlement`/BUG-1097）。

```text
before: true true true true
after marking every decision row draft: true true true true
checkFinal errors: []
```

## 根因

`decisions.ts` 的 `latestDecision` / `comparisonSet` / `hasDecisionTypeAt` 忽略 `row.status`；gate 用它们时
未过滤（`authorize.ts`、`frame.ts`、`review.ts`、`final.ts`）。writer 总是写 `confirmed`（`ledger.ts`）。
边界：status 为 confirmed 的正常行不受影响。

owner: `packages/bizsim-pack/src/lib/decisions.ts`（`latestDecision` / `comparisonSet` / `hasDecisionTypeAt`）。

## 复现

```sh
cd "$(git rev-parse --show-toplevel)"
export TMPDIR="$PWD/runtime/bughunt/state-gates-cli/tmp"
pnpm exec tsx runtime/bughunt/state-gates-cli/f5-decision-row-status-ignored.ts
```

## 本该红的检查

BUG-1097 的测试只练 assessment reviewer lookup。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: 待修复时补 —— 所有 decision 行 draft 时 frame/authorize/review/final 必须红。
- 保持绿色: confirmed 行的 gate 判定不变。

## 红绿证据

未落修（调查中）。

## 修复关联

- `packages/bizsim-pack/src/lib/decisions.ts`
- `packages/bizsim-pack/src/lib/gates/{frame,authorize,review,final}.ts`
- 来源：Round 8 state-gates-cli hunter。
