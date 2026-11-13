# Tasks

## 1. Shape

- [x] 1.1 Red test first: a `x-schema-rev: 2` change without `## 可观察断言` fails;
      an applied one with `证据坐标: Not collected` fails.
- [x] 1.2 Add the template section and the two Delivery fields; the wrapper writes
      `x-schema-rev: 2`.
- [x] 1.3 Implement `uncollectedEvidenceErrors` and the revision branch in
      `checkChangeShape`.
- [x] 1.4 `openspec/AGENTS.md`: the per-stage table (proposed / applied / archived).

## 2. Sighting

- [x] 2.1 Real entry: run `pnpm openspec:new` in a temp fixture and read the two
      generated files; `可观察断言` and the two proof fields are present.
- [x] 2.2 Falsifier: force `revision = 1`; the two negative fixtures go red;
      restore and they pass.

## 3. Verification

- [x] 3.1 `node --test tests/checks/openspec-flow.test.mjs`
- [x] 3.2 `pnpm test`
- [x] 3.3 `pnpm verify:fast`
- [x] 3.4 `pnpm openspec:check`

## Delivery Record

- 外部行为: a `x-schema-rev: 2` change must name its observable claim (入口 / 看到 /
  反例) and its proof (证据坐标 / 先红检查); blank fields fail `openspec:check`, and
  once every task is checked, `not collected` / `未采集` / `planned` / `not run` /
  `无` in those fields also fails. v1 changes are not re-graded.
- 影响面: `openspec/schemas/bizsim/templates/proposal.md`,
  `openspec/schemas/bizsim/templates/tasks.md`, `checks/openspec/new-change.mjs`,
  `checks/gates/openspec.mjs`, `tests/checks/openspec-flow.test.mjs`,
  `openspec/AGENTS.md`.
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: `node --test tests/checks/openspec-flow.test.mjs
  tests/checks/new-change.test.mjs` (51 pass, 0 fail); mutation spot-check — forcing
  `revision = 1` turns the claim and applied-state fixtures red (`not ok 45`,
  `not ok 47`) and restoring turns them green; `pnpm test` (1111 pass, 0 fail);
  `pnpm verify:fast` (15 gates PASS); `pnpm openspec:check` PASS.
- 证据坐标: `runtime/reports/verify/latest.json` and the test output above; the
  generated template fields are read in `tests/checks/new-change.test.mjs`.
- 先红检查: force `revision = 1` in `checkChangeShape` (or delete `## 可观察
  断言`); the two negative fixtures fail; restore and they pass.
- 未执行的检查: none for this change's face. The pack gates were not run —
  `verify:fast` skips them and this change touches no pack file.

## Deviation Register

- none: cutover by `x-schema-rev: 2`; five new blanks; no re-grade, no product code.
