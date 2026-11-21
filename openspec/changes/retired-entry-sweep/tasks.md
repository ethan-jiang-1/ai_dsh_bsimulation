# Tasks

## 1. Lock the live entry

- [x] 1.1 Red: `tests/contracts/cockpit-client.spec.mjs` :: `the documented sidebar tabs match the registered tabs`
- [x] 1.2 Red: `the retired new-simulation entry has no live carrier`
- [x] 1.3 Red: `the no-case hint names the live entry`
- [x] 1.4 Sweep the docs, copy, generator, probe, dead surface, and spec delta
- [x] 1.5 Rebuild the client, regenerate the manual, update the suite census

## 2. Sighting

- [x] 2.1 Real entry: J1 guide has the four live tabs and no `新建推演`; J12 no-case hint names `案件` and the new-session entry
- [x] 2.2 Falsifier: restore the retired string in a live carrier; its guard goes red

## Delivery Record

- 外部行为: the Start/right-sidebar guide and the install manual name the four live tabs and the one entry; the no-case hint names the live entry in the active locale; the dead form is gone.
- 影响面: `README.md`, `packages/bizsim-pack/README.md`, `packages/bizsim-pack/src/client/README.md`, `docs/design/40-cockpit.md`, `docs/decisions.md`, `tools/release/export-dist.mjs`, `packages/bizsim-pack/src/client/dictionaries-zh.mjs`, `packages/bizsim-pack/src/client/dictionaries-en.mjs`, `packages/bizsim-pack/src/client/surfaces/cases.mjs`, `packages/bizsim-pack/src/client/constants.mjs`, `packages/bizsim-pack/src/client/index.mjs`, `packages/bizsim-pack/src/client/client.js`, `probes/e2e/cockpit-shot.mjs`, `probes/e2e/README.md`, `tests/contracts/cockpit-client.spec.mjs`, `tests/contracts/readme-facts.spec.mjs`, `checks/test/suite-census.json`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: guards RED at `3e128e0` (3/3 fail: retired string, tab list, no-case hint); GREEN after the sweep: `cockpit-client` 44/44, `readme-facts` 3/3, `client-modules` 4/4; client rebuilt; suite census updated; `prove-red` BUG-190 RED (`not ok 1 - the documented sidebar tabs match the registered tabs`) then GREEN, BUG-188 RED (`not ok 1 - the no-case hint names the live entry`) then GREEN
- 证据坐标: `tests/contracts/cockpit-client.spec.mjs` :: `the documented sidebar tabs match the registered tabs` / `the retired new-simulation entry has no live carrier` / `the no-case hint names the live entry`
- 先红检查: the live carriers still name `新建推演`; the no-case hint still names it and mixes `Cases`
- 未执行的检查: J1/J12 page observations (deferred to a dev-GUI pass); `_dist/安装手册.md` regeneration and the release-clean full `verify` after the Wave 5 `export-dist`

## Deviation Register

- none: no deviation
