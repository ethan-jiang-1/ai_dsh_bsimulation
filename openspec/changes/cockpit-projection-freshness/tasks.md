# Tasks

## 1. Red tests

- [x] 1.1 `tests/contracts/cockpit-first-screen.spec.mjs` :: `a no-run response clears the previous projection data`
- [x] 1.2 `tests/contracts/cockpit-client.spec.mjs` :: `the conversation view injection carries the session id`
- [x] 1.3 `tests/contracts/cockpit-client.spec.mjs` :: `an older projection response cannot overwrite a newer one`
- [x] 1.4 `tests/contracts/cockpit-client.spec.mjs` :: `the decision view renders a session projection when inject cwd is absent`

## 2. Implementation

- [x] 2.1 `src/client/store.mjs`: a per-key request sequence; a superseded response is ignored
- [x] 2.2 `src/client/store.mjs` + `helpers.mjs`: a `no-run` refusal clears data and classifies as no-case
- [x] 2.3 `src/client/registration.mjs`: the injection carries `sessionId`
- [x] 2.4 `src/client/surfaces/brief.mjs`: the no-workspace branch needs neither cwd nor a session
- [x] 2.5 `pnpm build:client` and commit the rebuilt bundle

## 3. Sighting

- [x] 3.1 Real entry: the store keeps the newer answer; the view renders with only a session id
- [x] 3.2 Falsifier: remove any one behavior; its named regression goes red

## 4. Landing

- [x] 4.1 `pnpm test:census`
- [x] 4.2 `pnpm backlog:prove-red` for BUG-140/144/162/163
- [x] 4.3 `pnpm test:contracts`, `pnpm export-dist` re-cut, `pnpm verify:fast`

## Delivery Record

- 外部行为: the cockpit shows the latest answer for the session it belongs to — a `no-run` refusal classifies as no-case and clears the previous data; the Decision view's injection carries `sessionId` and its projection is `?session=<id>`; a response superseded by a newer request is ignored; and the Decision view renders a valid session projection even when the injected cwd is absent.
- 影响面: `packages/bizsim-pack/src/client/store.mjs`, `packages/bizsim-pack/src/client/helpers.mjs`, `packages/bizsim-pack/src/client/registration.mjs`, `packages/bizsim-pack/src/client/surfaces/brief.mjs`, `packages/bizsim-pack/src/client/surfaces/process.mjs`, `packages/bizsim-pack/src/client/client.js`, `tests/contracts/cockpit-first-screen.spec.mjs`, `tests/contracts/cockpit-client.spec.mjs`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `_dist/安装手册.md`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: the four tests run by name before the fix (all red: the stale no-run stayed ready, the injection lacked the session, the older response won, and the no-cwd branch hid the document); after the fix the four pass and the two files' suites pass; `pnpm build:client` rebuilt `client.js`; `pnpm test:census` (174 suites); `pnpm test:spec`, `pnpm test:e2e`; `pnpm export-dist` re-cut; `pnpm verify:fast`; `pnpm backlog:prove-red` for BUG-140/144/162/163.
- 证据坐标: `tests/contracts/cockpit-first-screen.spec.mjs` :: `a no-run response clears the previous projection data`; `tests/contracts/cockpit-client.spec.mjs` :: `the conversation view injection carries the session id`, `an older projection response cannot overwrite a newer one`, `the decision view renders a session projection when inject cwd is absent`.
- 先红检查: before the fix `projectionState({data, failure:{code:'no-run'}})` was `ready`; `inject()` returned no `sessionId` and the projection URL used the workspace; the older deferred response overwrote the newer; and the no-cwd branch rendered `brief.noWorkspace` over valid data; each test failed at its first assertion.
- 未执行的检查: full `pnpm verify` (including `pack-install`) is deferred to the branch close; no L1-L4 face (client data path); the browser e2e probes were not rerun.

## Review and corrections

The independent review found the store-clear path and the failure-path sequence untested, `resetStore` leaving in-flight responses to write an orphaned entry, and the sidebar/Process tabs still gating on `!cwd`. All fixed before archive: a store-level no-run test, a superseded-failure test, a reset-generation guard with its test, and the two tabs render with a session id (a combined sidebar/Process test). The no-run clear leaves `error` populated; no projection surface reads it, and the next snapshot is classified by `failure`.

## Deviation Register

- none: no deviation; the projection route, poll interval, and copy are unchanged, and `client.js` is regenerated from the sources.
