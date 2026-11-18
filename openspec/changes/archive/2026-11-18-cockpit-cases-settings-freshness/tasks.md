# Tasks

## 1. Red tests

- [x] 1.1 `tests/lib/cockpit/cockpit-cases.e2e.mjs` :: `a workspace list update refetches the cases rows`
- [x] 1.2 `tests/lib/cockpit/cockpit-cases.e2e.mjs` :: `a failed refresh keeps the last good cases rows`
- [x] 1.3 `tests/contracts/cockpit-settings-client.spec.mjs` :: `a failed save still hands the pending locale off`
- [x] 1.4 `tests/contracts/cockpit-settings-client.spec.mjs` :: `a read superseded by a save does not overwrite it`

## 2. Implementation

- [x] 2.1 `src/client/store.mjs`: `useCases` depends on the workspace-list revision
- [x] 2.2 `src/client/surfaces/cases.mjs`: the error page needs an empty home; rows keep the note
- [x] 2.3 `src/client/settings.mjs`: a failed save schedules the pending locale handoff
- [x] 2.4 `src/client/settings.mjs`: the read failure respects `writeSeq`
- [x] 2.5 `pnpm build:client` and commit the rebuilt bundle

## 3. Sighting

- [x] 3.1 Real entry: the list revision refetches, a failed refresh keeps rows, a failed save still writes the locale, a stale read is ignored
- [x] 3.2 Falsifier: remove any one dependency/guard; its named regression goes red

## 4. Landing

- [x] 4.1 `pnpm test:census`
- [x] 4.2 `pnpm backlog:prove-red` for BUG-141/145/160/161
- [x] 4.3 `pnpm test:spec`, `pnpm test:e2e`, `pnpm export-dist` re-cut, `pnpm verify:fast`

## Delivery Record

- 外部行为: the Cases home refetches when the workspace list revision changes even under the same paths, and a failed refresh keeps the last good rows while naming the failure; the settings store writes a pending interface locale after a failed save, and a read that a save superseded cannot replace the saved form.
- 影响面: `packages/bizsim-pack/src/client/store.mjs`, `packages/bizsim-pack/src/client/settings.mjs`, `packages/bizsim-pack/src/client/surfaces/cases.mjs`, `packages/bizsim-pack/src/client/client.js`, `tests/contracts/cockpit-cases-client.spec.mjs`, `tests/contracts/cockpit-settings-client.spec.mjs`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `_dist/安装手册.md`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: the four tests run by name against the pre-fix sources (all red) and after the fix (all green); `pnpm build:client` rebuilt `client.js`; `pnpm test:census` (174 suites); `pnpm test:spec` (76 files), `pnpm test:e2e` (47 files); `pnpm export-dist` re-cut; `pnpm verify:fast`; `pnpm backlog:prove-red` for BUG-141/145/160/161.
- 证据坐标: `tests/contracts/cockpit-cases-client.spec.mjs` :: `a workspace list update refetches the cases rows`, `a failed refresh keeps the last good cases rows`; `tests/contracts/cockpit-settings-client.spec.mjs` :: `a failed save still hands the pending locale off`, `a read superseded by a save does not overwrite it`.
- 先红检查: with the fixes stashed, the list revision did not refetch, the failed refresh rendered the error page, the failed save made no locale POST, and the stale read's failure replaced the saved form.
- 未执行的检查: full `pnpm verify` (including `pack-install`) is deferred to the branch close; no L1-L4 face (client stores).

## Review and corrections

The independent review found every card sharing the full cluster reverse patch (the method wants each card's minimal hunk) and the two Cases tests mounted through a fake React runtime in an `.e2e` file (a contracts test by `docs/testing.md`). Both fixed before archive: each card now carries only its own hunk, and the Cases client tests live in `tests/contracts/cockpit-cases-client.spec.mjs`.

## Deviation Register

- none: no deviation; the routes, schema, locale values, and retry budgets are unchanged, and `client.js` is regenerated.
