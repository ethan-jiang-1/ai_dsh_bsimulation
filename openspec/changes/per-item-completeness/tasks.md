# Tasks

## 1. Isolate each item and derive the set

- [x] 1.1 Red: `tests/lib/host/host-receipt.spec.mjs` :: `a read-only case in a batch does not cost the other cases their receipt`
- [x] 1.2 Red: `tests/lib/run/run.spec.mjs` :: `the drift check covers every reference file the pack ships`
- [x] 1.3 `recordPresentEvent` isolates each append and reports skips via `onSkip`; the listener logs them
- [x] 1.4 `manualDrift` derives its list from `referenceFiles()` (the pack scaffold)
- [x] 1.5 Update `checks/test/suite-census.json`

## 2. Sighting

- [x] 2.1 Real entry: a two-case present event (one read-only) writes the writable receipt and logs the skip;
  an edited `reference/COMMUNICATION.md` now reports stale
- [x] 2.2 Falsifier: restore the bare append / the hand list; each regression goes red

## Delivery Record

- 外部行为: a present event writes one receipt per readable case even when another case refuses the append (the skip is logged, never thrown), and the manual drift warning compares every reference file the pack ships, so a stale copy of any of them is named.
- 影响面: `packages/bizsim-pack/src/host/receipts.mjs`, `packages/bizsim-pack/src/lib/manual.mjs`, `tests/lib/host/host-receipt.spec.mjs`, `tests/lib/run/run.spec.mjs`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `_dist/安装手册.md`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: 先红：只读案件让整批 receipt 抛 G19、drift 漏掉 COMMUNICATION.md；修复后 host 6/6、run suite 27/27、publish 绿；`pnpm test` 185 files、`pnpm verify` 21 gates。
- 证据坐标: `tests/lib/host/host-receipt.spec.mjs`, `tests/lib/run/run.spec.mjs`
- 先红检查: the first failing append threw out of the batch; the hand list omitted a shipped file
- 未执行的检查: none

## Deviation Register

- 归档前 `pnpm test` 仅 `spec-trace` 一条红：两条 ADDED requirement 的证明行要等 delta 合并进
  spec 才解析（前三轮同形）。归档后必须全绿，由收口门复核。
