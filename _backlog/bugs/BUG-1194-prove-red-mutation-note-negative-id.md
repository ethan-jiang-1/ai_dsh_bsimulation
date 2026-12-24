---
status: 修就绪
opened: 2026-12-25
severity: P2
source: toolchain
fix: round8-closeout-proof-truth
family: unanchored-string-match
---

# BUG-1194: writeProveRedMutation writes an extractBugProveRedNote-invalid line for card ids containing pending/failed/todo/tbd/unverified

## 症状

`writeProveRedMutation` 写 `` `pnpm backlog:prove-red <id>` RED GREEN ``。`isValidProveRedNote`
（`tools/openspec/archive-change.ts`）把 `NEGATIVE_MUTATION_RE = /\b(pending|failed|todo|tbd|not run|not collected|unverified)\b/i`
套到整条 note，其中包含 card id。真实归档 id 就有这些词（如
`BUG-1102-rerun-marks-frame-confirm-pending-on-revise-row`），于是 `extractBugProveRedNote` 返回 null，
carried bug 在 closeout 被 skip（“missing valid per-card backlog:prove-red RED/GREEN evidence (R-050)”），
尽管 writer 刚写了证据。`redGreenErrors` 通过该卡。

```text
mutation written: "`pnpm backlog:prove-red BUG-1102-…-pending-…` RED GREEN"
NEGATIVE_MUTATION_RE matches mutation: true
isValidProveRedNote(mutation): false
```

## 根因

writer 声称与 extractor 兼容，但 validator 的 negative-word 检查没有限定到字段值（扫描了插值后的 id）。

## 复现

```sh
cd "$(git rev-parse --show-toplevel)"
pnpm exec tsx runtime/bughunt/closeout-proof/exp-write-cards-negative-id.ts
```

## 本该红的检查

write-cards 测试用 `bug-guard` / `bug-dash`；没有带 negative word 的 id 走 writer+extractor。

## 修复编组

- 编组: cluster
- 共同契约: Closeout receipts and prove-red tooling must digest every input the covered suites read and parse patch/card evidence structurally.
- 同组: BUG-1169, BUG-1170, BUG-1171, BUG-1172, BUG-1193, BUG-1194, BUG-1195
- 类别: unanchored-string-match
- 第几轮: 3
- 升格: input-space-matrix
- 升格资产: tests/checks/dev/round8-closeout-proof-truth.test.ts

## 修好判据

- 永久回归: 待修复时补 —— id 含 pending 等词的卡，writer 产出的 note 必须被 extractor 接受。

## 红绿证据

未落修（调查中）。

## 修复关联

- `tools/backlog/prove-red.ts`
- `tools/openspec/archive-change.ts`
- 来源：Round 8 closeout-proof hunter。
