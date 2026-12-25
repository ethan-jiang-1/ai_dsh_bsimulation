# Tasks

## 1. Rule-enforcement truth fixes

- [x] 1.1 Red tests landed in `tests/checks/gates/round8-rule-enforcement.test.ts` (registered in `tests/checks/README.md`)
- [x] 1.2 Fixes landed in `checks/quality/coverage-gate.ts`, `checks/gates/complexity.ts`, `checks/gates/charter-detectors.ts`, `checks/gates/openspec.ts`
- [x] 1.3 Existing rule-enforcement suites stay green (4 files, 101 passed)

## 2. Sighting

- [x] 2.1 Real entry: bad lock owners/expiries produce named errors; complexity allowlist needs a reason; charter detector rows keep per-invariant state; 删除项 placeholders are red; expiry uses the local date
- [x] 2.2 Falsifier: `pnpm backlog:prove-red --batch BUG-1185 … BUG-1192` shows per-card RED→GREEN

## Delivery Record

- 外部行为: the aggregate rule-enforcement gates report malformed exemption locks, allowlists, detector declarations and 删除项 fields by name instead of crashing or passing them.
- 影响面: `checks/quality/coverage-gate.ts`, `checks/gates/complexity.ts`, `checks/gates/charter-detectors.ts`, `checks/gates/openspec.ts`, `tests/checks/gates/round8-rule-enforcement.test.ts`, `tests/checks/README.md`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: loose-value-coercion / static-gate-syntactic-proxy / placeholder-predicate-gap / duplicated-rule-owner / unanchored-string-match
- 选层理由: the in-process rule gate suite drives the same predicates the repo gates use; a CLI probe adds no predicate.
- 台阶: 2
- 实际跑了什么: `pnpm exec vitest run --config vitest.config.ts tests/checks/gates/round8-rule-enforcement.test.ts` (8 passed), `pnpm exec vitest run … tests/checks/gates/complexity.test.ts tests/checks/gates/charter-detectors.test.ts tests/checks/quality/coverage-gate.test.ts tests/checks/gates/openspec-flow.test.ts` (4 files, 101 passed), `pnpm verify:fast`, `pnpm backlog:prove-red --batch` (8/8)
- 证据坐标: `tests/checks/gates/round8-rule-enforcement.test.ts`
- 先红检查: `pnpm backlog:prove-red --batch` after the checkpoint commit (RED on every card's own named test; GREEN on clean HEAD)
- 未执行的检查: `test:spec`, `test:e2e`, `test:checks`, `test:entry`, `pack-artifact`, `pack-install`, `test:coverage`, `test:mutants`
- 删除项: the untyped `.trim()` lock path, reason-free complexity allowlist, last-wins detector assignment and unchecked 删除项 field reader are deleted.
- 归属文件: `checks/quality/coverage-gate.ts`, `checks/gates/complexity.ts`, `checks/gates/charter-detectors.ts`, `checks/gates/openspec.ts`, `tests/checks/gates/round8-rule-enforcement.test.ts`, `tests/checks/README.md`

## Deviation Register

- none: all eight cards land inside their planned owner files without expanding scope.
