# Tasks

## 1. Lock the distinction

- [x] 1.1 Red: `tests/lib/cockpit/brief-readiness.spec.mjs` :: `a truncated brief is unreadable, not missing`
- [x] 1.2 Red: `tests/contracts/cockpit-documents.spec.mjs` :: `an unreadable brief is named as unreadable, not missing`
- [x] 1.3 `readiness` carries `briefError`; `briefStatus` passes it; shared `briefNotReady` in both documents; zh/en copy
- [x] 1.4 Update `checks/test/suite-census.json` for the new spec suite and case

## 2. Sighting

- [x] 2.1 Real entry: `briefStatus` on a truncated `DECISION.json` yields `unreadable:brief` and the Brief names the read failure; J8 page observation is deferred to the controlled-observation pass (Delivery Record)
- [x] 2.2 Falsifier: remove the `briefError` branch; the named readiness test goes back to `missing:brief`

## Delivery Record

- 外部行为: a truncated brief is reported as unreadable with its parse reason; an absent brief still says it is not written; legacy/field-invalid/no-500 are unchanged.
- 影响面: `packages/bizsim-pack/src/lib/brief-readiness.mjs`, `packages/bizsim-pack/src/client/surfaces/brief.mjs`, `packages/bizsim-pack/src/client/index.mjs`, `packages/bizsim-pack/src/client/dictionaries-zh.mjs`, `packages/bizsim-pack/src/client/dictionaries-en.mjs`, `packages/bizsim-pack/src/client/client.js`, `tests/lib/cockpit/brief-readiness.spec.mjs`, `tests/contracts/cockpit-documents.spec.mjs`, `checks/test/suite-census.json`, `docs/spec-trace.md`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: host readiness 2/2, `cockpit-documents` 11/11, targeted legacy/absent/no-500 3/3; suite census 181 suites; `prove-red` RED (`not ok 1 - a truncated brief is unreadable, not missing`) then GREEN; client reverse mutation (accepted-contract consistency) removes the unreadable branch -> `/brief\.unreadable/` fails on `brief.notReady: brief.missing brief FINAL`, restore -> pass
- 证据坐标: `tests/lib/cockpit/brief-readiness.spec.mjs` :: `a truncated brief is unreadable, not missing`; `tests/contracts/cockpit-documents.spec.mjs` :: `an unreadable brief is named as unreadable, not missing`
- 先红检查: the readiness test returned `missing:brief` for a truncated file at `07c1b03`
- 未执行的检查: J8 page observation (requires the dev GUI); full `verify` and the release-clean full test after the Wave 5 `export-dist` re-cut

## Deviation Register

- none: no deviation
