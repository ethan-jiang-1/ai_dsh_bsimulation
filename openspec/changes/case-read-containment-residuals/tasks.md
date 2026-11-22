# Tasks

## 1. Lock the four remaining readers

- [x] 1.1 Red: `tests/lib/delivery/pack.e2e.mjs` :: `an escaping basis symlink fails the pack instead of counting outside evidence`
- [x] 1.2 Red: `tests/lib/evidence/present-receipt.spec.mjs` :: `an escaping receipt file is refused, not followed`
- [x] 1.3 Red: `tests/lib/host/host-workspace.spec.mjs` :: `an escaping state symlink is not read as the case owner`
- [x] 1.4 Red: `tests/lib/run/run.spec.mjs` :: `an escaping manual symlink is unreadable, not missing`
- [x] 1.5 Migrate pack appendices to `caseFiles`; rethrow `GrammarError`, keep JSON/parse degrade
- [x] 1.6 Migrate `readPresentReceipts`; `findReceiptContainmentError` returns the file-level error
- [x] 1.7 `sessionOwnerOf` uses `readState`
- [x] 1.8 `manualDrift` returns `unreadable`; `describeManualDrift` prints it
- [x] 1.9 Extend the `raw case read` rule to `lib/pack.mjs` and `lib/present-receipt.mjs`; update
  `checks/test/suite-census.json`

## 2. Sighting

- [x] 2.1 Real entry: a case with an escaping basis symlink fails `bsim pack` with G18; a readable
  case renders identically; a malformed appendix still degrades
- [x] 2.2 Falsifier: restore the bare reads; each named regression goes red

## Delivery Record

- 外部行为: pack, publish, the host owner check, and the manual drift warning read case documents through the one containment reader; an escaping symlink fails G18 (or is reported unreadable) and never contributes outside content, while missing/malformed documents keep their existing degrade behavior.
- 影响面: `packages/bizsim-pack/src/lib/pack.mjs`, `packages/bizsim-pack/src/lib/present-receipt.mjs`, `packages/bizsim-pack/src/lib/manual.mjs`, `packages/bizsim-pack/src/host/workspace.mjs`, `packages/bizsim-pack/src/lib/publish.mjs`, `checks/gates/document-only.mjs`, `tests/lib/delivery/pack.e2e.mjs`, `tests/lib/evidence/present-receipt.spec.mjs`, `tests/lib/host/host-workspace.spec.mjs`, `tests/lib/run/run.spec.mjs`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `_dist/安装手册.md`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: 先红：四条用例全红（pack 计数外部 basis、receipt 返回外部行、owner 取外部 session_id、manual 报 missing）；修复后 affected 95/95，全 lane 仅两条 release-record（重切后绿）；`raw case read` 规则新增 `lib/pack.mjs` 与 `lib/present-receipt.mjs`；census 更新。
- 证据坐标: the four named regressions
- 先红检查: bare reads follow the symlink / the drift check reports missing
- 未执行的检查: page observation (the consumers are exercised deterministically)

## Deviation Register

- none: no deviation
