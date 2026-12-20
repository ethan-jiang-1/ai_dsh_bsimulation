# Tasks

## 1. Owner-pair witnesses red→green

- [x] 1.1 Add `tests/contracts/owner-pair-parity.spec.ts` covering every `SHARED_FORMULAS` entry and the full run-type × phase × schema-version `nextGate`/`phaseGates` matrix.
- [x] 1.2 Make the validator enumerate the live registries instead of a local list; compare accept/reject/value semantics for the host/client pair.
- [x] 1.3 Add the `Owner-pair witnesses` map to `docs/engineering/testing.md` and update `tests/contracts/README.md` suite count/row.

## 2. Sighting

- [x] 2.1 Real entry: run `pnpm test:spec` and observe the new contract suite alongside the existing pair suites.
- [x] 2.2 Falsifier: temporarily remove `state.run_schema_version` from `nextGate`'s `phaseGates` arguments (or restore client `Number` parsing); the witness must go red; restore it for green.

## Delivery Record

- 外部行为: the spec lane now enumerates all shared formula definitions and every advancing phase/run type/schema version through the two live owners; the owner-pair witness map is discoverable in the testing guide.
- 影响面: `checks/gates/openspec.ts`, `docs/engineering/dev-loop.md`, `docs/engineering/testing.md`, `openspec/schemas/bizsim/templates/tasks.md`, `package.json`, `tests/checks/openspec/archive-change.test.ts`, `tests/checks/verify/verify-entry.test.ts`, `tests/contracts/README.md`, `tests/contracts/owner-pair-parity.spec.ts`
- 验收面: none
- 证据等级: deterministic test
- 失败类: host/client parser drift / versioned gate-list drift / test-map or suite-count drift
- 选层理由: both owners are pure in-process exports, so the spec lane observes the contract at milliseconds with no model/browser. Choosing this lane matches the existing `cockpit-charts-whatif.spec.ts` and `round1-*` contract suites; e2e would add spawn cost and not see more of these functions.
- 台阶: 2
- 实际跑了什么: `pnpm exec vitest run --config vitest.config.ts tests/contracts/owner-pair-parity.spec.ts` = 2 tests passed; doc/map contract batch = 22 tests passed; `pnpm test:spec` = 156 files / 1584 tests passed; `pnpm test:checks` = 104 files / 860 tests passed; `pnpm verify` = 32 gates PASS (2 archive warnings); temporary falsification removing all 5 `state.run_schema_version` arguments from navigation.ts made the navigation witness fail (1 failed), then restoring passed.
- 证据坐标: `tests/contracts/owner-pair-parity.spec.ts`, `tests/contracts/README.md`, `docs/engineering/testing.md`
- 先红检查: the parity assertions compare live values; if `nextGate` fails to pass `state.run_schema_version`, v8 `reviewed` gate list includes `brief` and fails the matrix; if client uses `Number`, hex acceptance and comma parity fail.
- 未执行的检查: `pnpm test:e2e` (test/docs-only change with no runtime behavior; the same lane passed for the sibling closeout change before this suite was added), `pnpm test:mutants`, `pnpm verify:ci`.

## Deviation Register

- none: no runtime code, no new gate/registry; the v7–v12 version list is explicit because `RUN_SCHEMA_VERSION` is a current constant and adding a version needs an intentional review.
