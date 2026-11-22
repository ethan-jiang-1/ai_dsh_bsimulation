# Tasks

## 1. Lock the read-failure result

- [x] 1.1 Red: `tests/lib/run/run-settings.spec.mjs` :: `an unreadable settings file is not replaced by defaults`
- [x] 1.2 Red: `tests/lib/cockpit/brief-readiness.spec.mjs` :: `a null brief is unreadable, not missing`
- [x] 1.3 Red: `tests/lib/cockpit/cockpit-cases.e2e.mjs` :: `the settings route answers an unreadable file as a read failure`
- [x] 1.4 Red: `tests/contracts/cockpit-settings-client.spec.mjs` :: `a corrupt settings read falls back and never writes`
- [x] 1.5 Implement `readRunSettingsResult` in `lib/run-settings.mjs`; make `readRunSettings` throw on an
  unreadable file; degrade in `writeRunSettings` and `resolveDeliveryLanguage`
- [x] 1.6 Answer the read failure in `GET /bizsim/run-settings` (`settings-unreadable`)
- [x] 1.7 Reject a parsed non-object in `readBrief`; keep missing/field-invalid distinct
- [x] 1.8 Give the entry's error priority over the null snapshot in `client/surfaces/settings.mjs`;
  `pnpm build:client`
- [x] 1.9 Update `checks/test/suite-census.json`; confirm the three `docs/spec-trace.md` rows keep
  their proofs (no requirement was added, no row edit)

## 2. Sighting

- [x] 2.1 Real entry: `GET /bizsim/run-settings` on a truncated file answers a read failure and
  leaves the bytes; the composer entry renders the unread fallback; a `null`
  `DECISION.json` reads `unreadable:brief`
- [x] 2.2 Falsifier: restore the catch-all in `readRunSettings`; the named settings case goes red
  and the route answers 200 with the defaults

## Delivery Record

- 外部行为: a present but unusable settings file is a read failure: the GET answers a code, the file is not auto-rewritten, and the entry renders the unread fallback; a brief that parses to a non-object is unreadable (`unreadable:brief` with a why naming the object), not absent. A missing settings file still reads as the default; a valid file and an explicit save are unchanged.
- 影响面: `packages/bizsim-pack/src/lib/run-settings.mjs`, `packages/bizsim-pack/src/cockpit/routes.mjs`, `packages/bizsim-pack/src/lib/brief-core.mjs`, `packages/bizsim-pack/src/lib/brief-render.mjs`, `packages/bizsim-pack/src/client/surfaces/settings.mjs`, `packages/bizsim-pack/src/client/client.js`, `tests/lib/run/run-settings.spec.mjs`, `tests/lib/cockpit/brief-readiness.spec.mjs`, `tests/lib/cockpit/cockpit-cases.e2e.mjs`, `tests/contracts/cockpit-settings-client.spec.mjs`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `_dist/安装手册.md`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: 先红：`readRunSettings` 对截断文件返回默认值（`Missing expected exception`）；`null` brief 得到 `missing:brief`；settings GET 200；页面首次读失败只显示裸 `Settings`。修复后：四条红用例全绿，`build:client` 重建 `client.js`；settings/brief/cockpit 七个 suite 137/137；`pnpm test` 全 lane 除两条 release-record 用例外绿（重切随后）；`pnpm verify` 21 gates PASS（重切后）。
- 证据坐标: `tests/lib/run/run-settings.spec.mjs` :: `an unreadable settings file is not replaced by defaults`; `tests/lib/cockpit/brief-readiness.spec.mjs` :: `a null brief is unreadable, not missing`
- 先红检查: a corrupt settings read returns the defaults and a `null` brief reads `missing:brief`
- 未执行的检查: J15/J16 page observation (controlled observation; the route and entry are covered deterministically)

## Deviation Register

- none: no deviation
