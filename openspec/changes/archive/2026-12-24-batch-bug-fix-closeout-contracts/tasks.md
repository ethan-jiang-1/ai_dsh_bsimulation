# Tasks

## 1. Receipt keys

- [x] 1.1 Red: `tests/checks/dev/closeout-receipt.test.ts` — `_backlog` card-body edit keeps `test:spec` / `test:e2e` receipts; `docs/` or `openspec/` edit and code edit still miss; `verify*` still misses on `_backlog`; `CI` / `--no-cache` still bypass; `test:e2e` stays non-code-only.
- [x] 1.2 Implement `proseDigest` and per-command receipt keys in `tools/dev/closeout-receipt.ts`.

## 2. Reverse-patch write

- [x] 2.1 Red: `tests/checks/backlog/reverse-patch.test.ts` — `--write` replaces the card fence; prove-red still reads a static fence.
- [x] 2.2 Implement `reverse-patch --write`.

## 3. skippedCarried visibility

- [x] 3.1 Red: `tests/checks/openspec/closeout.test.ts` — skipped carried cards stay live and the closeout/archive result names them as not closed.
- [x] 3.2 Print `skippedCarried` on closeout/archive stdout; do not inherit the primary note.

## 4. prove-red batch

- [x] 4.1 Red: `tests/checks/backlog/prove-red.test.ts` — identical patches share one apply; each card still red then green; different patches on the same file do not merge; `--write-cards` writes per-card RED/GREEN.
- [x] 4.2 Implement batch buckets and `--write-cards`.

## 5. Docs for wave closeout and split boundary

- [x] 5.1 Update `docs/engineering/dev-loop.md` and `openspec/methods/bug-fix.md`: default `closeout --apply`; pack change still records `test:spec` + `test:e2e`; change archive ≠ all carried cards closed; split by contract family; 8–15 is a heuristic.

## 6. Sighting

- [x] 6.1 Real entry: operator runs `pnpm closeout -- --status` / receipt tests, `pnpm backlog:reverse-patch --write`, `pnpm backlog:prove-red --batch --write-cards`; record coordinates.
- [x] 6.2 Falsifier: key `test:spec` on `docsDigest` again; `_backlog` edit must miss `test:spec`; restore.

## Delivery Record

- 外部行为: closeout receipts, reverse-patch write, skippedCarried visibility, and batch prove-red follow the settled issue contracts
- 影响面: `_backlog/issues/2026-12-24-batch-bug-fix-closeout-contracts.md`, `_backlog/research/2026-12-23-batch-bug-fix-velocity/2026-12-24-undecided-contracts.md`, `_backlog/research/2026-12-23-batch-bug-fix-velocity/batch-bug-fix-velocity.md`, `_backlog/research/2026-12-23-batch-bug-fix-velocity/README.md`, `_backlog/research/README.md`, `docs/engineering/dev-loop.md`, `openspec/methods/bug-fix.md`, `tests/checks/backlog/prove-red.test.ts`, `tests/checks/backlog/reverse-patch.test.ts`, `tests/checks/dev/closeout-receipt.test.ts`, `tests/checks/openspec/closeout.test.ts`, `tools/backlog/prove-red.ts`, `tools/backlog/reverse-patch.ts`, `tools/dev/closeout-receipt.ts`, `tools/openspec/archive-change.ts`, `tools/openspec/closeout.ts`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: receipt key drift / proof-tool CLI / closeout reporting / rule drift
- 选层理由: `tests/checks/**/*.test.ts` sees tool contracts; pack `test:spec`/`test:e2e` are not the owner of these repo tools
- 台阶: n/a
- 实际跑了什么: `pnpm verify:fast` (receipt HIT); `pnpm test:checks` (receipt HIT); `pnpm test:docs` (receipt HIT)
- 证据坐标: `tests/checks/dev/closeout-receipt.test.ts`; `tests/checks/backlog/reverse-patch.test.ts`; `tests/checks/backlog/prove-red.test.ts`; `tests/checks/openspec/closeout.test.ts`; `tools/dev/closeout-receipt.ts`; `tools/backlog/reverse-patch.ts`; `tools/backlog/prove-red.ts`
- 先红检查: implementation red-first on the four targeted check files; 6.2 falsifier (2026-12-24 15:33) removed `test:spec` from `PROSE_DIGEST_COMMANDS` and `unread _backlog card-body edits keep test:spec/test:e2e receipts` failed with `unread _backlog card body must not punch test:spec` (`false !== true`); restore returned the four targeted files to 30/30 pass.
- 未执行的检查: none
- 删除项: none: this change adds receipt-key split, reverse-patch `--write`, skippedCarried stdout, and prove-red buckets/`--write-cards`; no redundant rule deleted
- 归属文件: `_backlog/issues/2026-12-24-batch-bug-fix-closeout-contracts.md`, `_backlog/research/2026-12-23-batch-bug-fix-velocity/2026-12-24-undecided-contracts.md`, `_backlog/research/2026-12-23-batch-bug-fix-velocity/batch-bug-fix-velocity.md`, `_backlog/research/2026-12-23-batch-bug-fix-velocity/README.md`, `_backlog/research/README.md`, `docs/engineering/dev-loop.md`, `openspec/methods/bug-fix.md`, `tests/checks/backlog/prove-red.test.ts`, `tests/checks/backlog/reverse-patch.test.ts`, `tests/checks/dev/closeout-receipt.test.ts`, `tests/checks/openspec/closeout.test.ts`, `tools/backlog/prove-red.ts`, `tools/backlog/reverse-patch.ts`, `tools/dev/closeout-receipt.ts`, `tools/openspec/archive-change.ts`, `tools/openspec/closeout.ts`

## Deviation Register

- none: landing follows the settled issue decisions
