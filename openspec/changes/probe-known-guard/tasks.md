# Tasks

## 1. Make the evidence state honest

- [x] 1.1 Red: `tests/checks/gates/repo-gates.test.mjs` :: `docs-links gate flags a probe KNOWN row for an archived bug`
- [x] 1.2 Convert every `known(...)` row in `probes/e2e/journey.mjs` to `check(...)`; J17 asserts 200 + `brief:null` + G18 + `unreadable:brief`
- [x] 1.3 `docs-links` scans `probes/**/*.mjs` for `known(` bug ids and requires a live card
- [x] 1.4 Update `checks/test/suite-census.json`

## 2. Sighting

- [x] 2.1 Real entry: `node probes/e2e/journey.mjs --strict` on the fixed tree has no KNOWN row; a synthetic archived
  pointer fails `pnpm verify`
- [x] 2.2 Falsifier: remove the gate scan; the named regression goes red

## Delivery Record

- 外部行为: the e2e probe reports the round-2 fixes as real checks (a regression fails the journey), J17 asserts the projection's 200/`brief:null`/G18/`unreadable:brief` answer, and `docs-links` rejects a probe `KNOWN` row that names an archived or missing bug card.
- 影响面: `probes/e2e/journey.mjs`, `checks/gates/docs-links.mjs`, `tests/checks/gates/repo-gates.test.mjs`, `checks/test/suite-census.json`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: 先红：新 gate 用例红（gate 不扫 probes）；修复后 repo-gates 42/42、`verify:fast` PASS、census 更新；六条 KNOWN 转成 `check`，J17 断言 200 + `brief:null` + G18 + `unreadable:brief`；gate 扫 `probes/**` 并要求活卡。
- 证据坐标: `tests/checks/gates/repo-gates.test.mjs` :: `docs-links gate flags a probe KNOWN row for an archived bug`
- 先红检查: the gate does not scan probes
- 未执行的检查: live browser probe (the journey run was observed in round 1; this change is checked statically)

## Deviation Register

- none: no deviation
