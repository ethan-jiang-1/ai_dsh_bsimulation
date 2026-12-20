# Tasks

## 1. Round 1 family metadata

- [x] 1.1 Add label/owner/asset/status for the 10 Round 1 families to `probes/analyze/defect-families.json` without touching the `BUG-337..BUG-424` bugs mapping.
- [x] 1.2 Add the Round 1 ledger metadata test and temp-root fixture in `tests/checks/analyze/escape-rate.test.ts`.
- [x] 1.3 Document the per-wave registration step in `probes/analyze/README.md` and the `docs/engineering/dev-loop.md` Closeout list.
- [x] 1.4 Run the affected checks suite and `pnpm verify`.

## 2. Sighting

- [x] 2.1 Real entry: `pnpm probe:escape-rate -- --families --json` shows the 10 Round 1 families with ledger label/owner/asset/status=covered (text rows show status/owner/asset).
- [x] 2.2 Falsifier: deleting one Round 1 family entry from the ledger turns the new metadata test red; restoring it turns green.

## Delivery Record

- 外部行为: `pnpm probe:escape-rate -- --families` 对 Round 1 的 10 个 family 显示账本里的 label/owner/asset 与 `status=covered`，不再有裸 `live` 行；closeout 文档写明每波登记新 family。
- 影响面: `probes/analyze/defect-families.json`, `tests/checks/analyze/escape-rate.test.ts`, `probes/analyze/README.md`, `docs/engineering/dev-loop.md`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: defect-family ledger metadata drift / bare live family row
- 选层理由: metadata and report assertions are pure analyzer data tests in `tests/checks` (no runtime, model, or browser); `pnpm probe:escape-rate -- --families` is the public show entry.
- 台阶: 2
- 实际跑了什么: `pnpm exec vitest run --config vitest.config.ts tests/checks/analyze/escape-rate.test.ts` = 7 tests passed; `pnpm test:checks` = 104 files / 862 tests passed; `pnpm test:spec` = 156 files / 1584 tests passed; `pnpm verify` = 32 gates PASS; `pnpm probe:escape-rate -- --families` shows the 10 Round 1 families with ledger metadata (bare live = 0 among the 10 Round 1 families; other legacy families still show bare live as documented).
- 证据坐标: `tests/checks/analyze/escape-rate.test.ts`, `probes/analyze/defect-families.json`
- 先红检查: 删除 `defect-families.json` 的 `host-tool-guard-boundary` 条目后新用例红（`missing ledger metadata for Round 1 family host-tool-guard-boundary`），恢复后 7/7 绿。
- 未执行的检查: `pnpm test:e2e`, `pnpm test:mutants`, `pnpm verify:ci` (not required for this probes/tests/docs-only change).

## Deviation Register

- none: all acceptance criteria landed as scoped; no deviation from the issue's change map.
