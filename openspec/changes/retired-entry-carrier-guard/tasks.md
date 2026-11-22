# Tasks

## 1. Lock the derived carrier guard

- [ ] 1.1 Red: `tests/contracts/cockpit-client.spec.mjs` :: `the retired entry has no live carrier`
  (tracked-tree scan + registration-derived tab labels)
- [ ] 1.2 Edit the cockpit spec Purpose to the four live tabs
- [ ] 1.3 Edit the client README module row to the Cases page (no create form)
- [ ] 1.4 Replace the hand-written carrier list with the structural scan and the derived labels
- [ ] 1.5 Update `checks/test/suite-census.json`; keep the existing spec-trace row (no requirement added,
  a scenario changed)

## 2. Sighting

- [ ] 2.1 Real entry: `pnpm --dir` test run shows the guard green on the fixed tree; J1's guide has the
  four live tabs and no retired entry
- [ ] 2.2 Falsifier: restore `新建推演` in the Purpose or "the create form" in the module table; the
  guard goes red

## Delivery Record

- 外部行为: the cockpit spec Purpose and the client README name the four live tabs and the one entry; the guard scans the tracked tree for the retired token (history/ledger aside) and derives the tab labels from the live registration, so a new live carrier fails without a list edit.
- 影响面: `openspec/specs/cockpit/spec.md`, `packages/bizsim-pack/src/client/README.md`, `tests/contracts/cockpit-client.spec.mjs`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `_dist/安装手册.md`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: red/green and `prove-red` recorded after the fix
- 证据坐标: `tests/contracts/cockpit-client.spec.mjs` :: `the retired entry has no live carrier`
- 先红检查: the Purpose names `新建推演` and the module table names a create form
- 未执行的检查: J1 page observation (controlled observation; the guide is covered by the registration test)

## Deviation Register

- none: no deviation
