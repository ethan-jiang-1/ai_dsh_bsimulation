# Tasks

## 1. Regression test and fix

- [x] 1.1 Write failing regression `publishRun logs a FAIL audit row and names receipt when present.jsonl is EISDIR or escapes case` in `tests/lib/evidence/present-receipt.spec.mjs` and observe RED
- [x] 1.2 Check `findReceiptContainmentError` before `findPresentReceipt` and wrap `findPresentReceipt` through `fail` in `packages/bizsim-pack/src/lib/publish.mjs`
- [x] 1.3 Update `checks/test/suite-census.json`, verify `pnpm backlog:prove-red BUG-240-publish-reads-receipt-before-containment-check` RED→GREEN, re-cut `0.5.6`, and complete independent subagent review

## 2. Sighting

- [x] 2.1 Real entry: `publishRun` (`bsim publish`) with `logs/present.jsonl` as `EISDIR` or escaping symlink
- [x] 2.2 Falsifier: reverse patch in `BUG-240` causes `present-receipt.spec.mjs` regression to fail

## Delivery Record

- 外部行为: `publishRun` 在 `logs/present.jsonl` 为目录（`EISDIR`）或越界 symlink（`G18`）时统一经由 `fail()` 拒绝发布并在 `logs/checks.md` 追加 `publish | FAIL` 审计行。
- 影响面: `packages/bizsim-pack/src/lib/publish.mjs`, `tests/lib/evidence/present-receipt.spec.mjs`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `_dist/安装手册.md`, `_backlog/bugs/BUG-240-publish-reads-receipt-before-containment-check.md`
- 验收面: L1
- 证据等级: deterministic test
- 实际跑了什么: `node --test tests/lib/evidence/present-receipt.spec.mjs`, `pnpm test:census`, `pnpm typecheck`, `pnpm openspec:check`, `pnpm export-dist`, `pnpm verify:fast`, `pnpm backlog:prove-red BUG-240-publish-reads-receipt-before-containment-check`
- 证据坐标: `tests/lib/evidence/present-receipt.spec.mjs :: publishRun logs a FAIL audit row and names receipt when present.jsonl is EISDIR or escapes case`
- 先红检查: 修复前回归用例失败（`logs/checks.md` 未写入 `publish | FAIL`）；修复后通过
- 未执行的检查: `pnpm test`, `pnpm test:mutants`, `pnpm verify`（将在 Wave 1 收尾统一执行）

## Deviation Register

- none: scoped to `BUG-240` in `publish.mjs`
