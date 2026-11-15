# Tasks

## 1. Lane grammar

- [x] 1.1 Red: `tests/checks/suite-discovery.test.mjs` :: `an e2e suite that never spawns is a misdeclaration`
- [x] 1.2 Require `spawnsProcess` for the e2e lane in `misdeclaration`
- [x] 1.3 Name the reverse rule in the runner's grammar-broken message

## 2. Docs

- [x] 2.1 State the e2e-must-spawn rule in `docs/testing.md`

## 3. Sighting

- [x] 3.1 Real entry: rename a non-spawning `.spec.mjs` to `.e2e.mjs` in a temp copy; `node checks/test/run.mjs --list` must exit non-zero with the file and reason; restore
- [x] 3.2 Falsifier: remove the e2e branch; the named test and `--list` must go red; restore the fix

## 4. Landing

- [x] 4.1 `pnpm backlog:prove-red BUG-080-lane-suffix-silent-change`; record RED/GREEN
- [x] 4.2 `pnpm test:spec`, `pnpm test:checks`, `pnpm openspec:check`, `pnpm verify:fast`

## Delivery Record

- 外部行为: `--list` and the lane checker reject a `.e2e.mjs` suite that contains no spawn door, naming the file and `does not spawn the product`; all current e2e suites and the spec/checks rules keep their verdicts.
- 影响面: `checks/test/lanes.mjs`, `checks/test/run.mjs`, `tests/checks/suite-discovery.test.mjs`, `docs/testing.md`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: the new lane test (RED before the e2e branch, GREEN after); the reverse patch (e2e branch removed) re-ran it RED and the restored tree GREEN; a temporary rename of non-spawning `tests/lib/method/md.spec.mjs` to `.e2e.mjs` made `node checks/test/run.mjs --list` exit 2 with the file and reason, and restoring the rename returned exit 0; `pnpm test:spec` (66 files), `pnpm test:checks` (54 files), `pnpm backlog:prove-red BUG-080-lane-suffix-silent-change` (RED then GREEN), `pnpm openspec:check`, `pnpm verify:fast` (18 gates, pack skipped).
- 证据坐标: `tests/checks/suite-discovery.test.mjs` :: `an e2e suite that never spawns is a misdeclaration`; the temporary `--list` rename probe; prove-red output.
- 先红检查: before the fix `misdeclaration('tests/lib/method/md.e2e.mjs', 'export const value = 1;')` returned `null`; the named test failed with `null` instead of `does not spawn the product`; the reverse patch reproduces that.
- 未执行的检查: full `pnpm verify` (pack-install); no L1-L4 face.

## Deviation Register

- none: no deviation
