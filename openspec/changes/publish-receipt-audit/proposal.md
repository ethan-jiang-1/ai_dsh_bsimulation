# Proposal: publish-receipt-audit

## Why

- `BUG-240`: `publishRun` in `packages/bizsim-pack/src/lib/publish.mjs` called `findPresentReceipt` before `findReceiptContainmentError` with no error wrapper. When `logs/present.jsonl` was a directory (`EISDIR`), unreadable (`EACCES`), or an escaping symlink (`G18`), `publishRun` threw before `fail(runDir, ...)` could record a `publish | FAIL` row in `logs/checks.md`.

## 可观察断言

- 入口: `publishRun` / `bsim publish <runDir>`
- 看到: `logs/present.jsonl` 为目录（`EISDIR`）或越界 symlink（`G18`）时，`publishRun` 拒绝发布且 `logs/checks.md` 写入一条 `publish | FAIL` 审计记录。
- 反例: 若在 `findReceiptContainmentError` 之前无保护地调用 `findPresentReceipt`，`present-receipt.spec.mjs` 回归用例变红。

## What Changes

- `packages/bizsim-pack/src/lib/publish.mjs`: run `findReceiptContainmentError` before `findPresentReceipt`, and catch any unexpected read error from `findPresentReceipt` via `fail(runDir, ...)`.
- `tests/lib/evidence/present-receipt.spec.mjs`: add `publishRun logs a FAIL audit row and names receipt when present.jsonl is EISDIR or escapes case`.
- 明确不做：不改变缺失 `logs/present.jsonl` 时的纯 session-log 发布路径及正常收据对账行为。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `run-gates`: require `publishRun` to check receipt containment and route receipt read errors through `fail` so every publish failure logs an audit row in `logs/checks.md`.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/publish.mjs`, `tests/lib/evidence/present-receipt.spec.mjs`
- Compatibility: preserves log-only and valid-receipt publishing.
- Acceptance: `node --test tests/lib/evidence/present-receipt.spec.mjs`, `pnpm backlog:prove-red BUG-240-publish-reads-receipt-before-containment-check`.

## Decomposition

- source_issue: `BUG-240-publish-reads-receipt-before-containment-check`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: solo bug fix on `publishRun` receipt containment ordering and audit logging.
- not_split_because: single owner (`publish.mjs#publishRun`).
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/publish.mjs`
- seam: protocol
- bounded question: Does `publishRun` record a `publish | FAIL` row in `logs/checks.md` when `logs/present.jsonl` is `EISDIR` or an escaping symlink?
- adjacent contracts: `findReceiptContainmentError`, `findPresentReceipt` (`present-receipt.mjs`), `appendCheckLog` (`ledger.mjs`).
- evidence seam: `tests/lib/evidence/present-receipt.spec.mjs`.
- not in scope: `mutateState` (`BUG-239`), `digest.mjs` (`BUG-237`).
- triggered policies: `openspec/policies/evidence-and-claims.md`, `openspec/policies/simple-reliable-control.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/publish.mjs`
- discovery entry: `tests/lib/evidence/present-receipt.spec.mjs`
- earliest capture layer: `tests/lib/evidence/present-receipt.spec.mjs` (`spec`)
