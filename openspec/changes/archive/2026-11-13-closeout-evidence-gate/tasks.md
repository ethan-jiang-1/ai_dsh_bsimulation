# Tasks

## 1. Rule

- [x] 1.1 Red test first: an active change whose Delivery Record says
      `未执行的检查: the value-persist + H0-use step of 2.4` while `2.4` is `[x]`
      fails `checkChangeShape` and the error names `2.4`.
- [x] 1.2 The same fixture without the id in the record passes.
- [x] 1.3 A `[x]` task whose own text says `not exercised` fails; the identical
      task as `[ ]` reports only the open box.
- [x] 1.4 Implement `unrunEvidenceErrors` in `checks/gates/openspec.mjs` and call
      it from `checkChangeShape` (active changes only).
- [x] 1.5 The archive door refuses through the same gate error
      (`tests/checks/archive-change.test.mjs`), naming the change and the id.
- [x] 1.6 Real tree stays green: `pnpm openspec:check` passes with the two
      in-flight changes (`h0-bind-order`, `session-binding-ownership`).

## 2. Verification

- [x] 2.1 `node --test tests/checks/openspec-flow.test.mjs tests/checks/archive-change.test.mjs`
- [x] 2.2 `pnpm test`
- [x] 2.3 `pnpm verify:fast`
- [x] 2.4 `pnpm openspec:check`
- [x] 2.5 `pnpm test:coverage`

## Delivery Record

- 外部行为: an active change cannot archive while `Delivery Record.未执行的检查`
  names one of its own `[x]` task ids, and a `[x]` task cannot say it was not run.
  The error names the change and the id (`change <id>: Delivery Record.未执行的检查
  names task 2.4, which is checked; run it, or re-scope the task`). Archived
  history is not re-graded.
- 影响面: `checks/gates/openspec.mjs` (one exported rule + one call),
  `tests/checks/openspec-flow.test.mjs` (5 fixtures),
  `tests/checks/archive-change.test.mjs` (1 door test).
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: `node --test tests/checks/openspec-flow.test.mjs
  tests/checks/archive-change.test.mjs` (52 pass, 0 fail); mutation spot-check —
  disabling the one call turns exactly the two positive fixtures red and leaves
  the no-false-positive fixtures green, then restored; `pnpm test` (1093
  pass, 0 fail); `pnpm verify:fast` (15 gates PASS); `pnpm openspec:check` PASS;
  `pnpm test:coverage` PASS (87 product files, 97.05 lines / 86.08 branches /
  98.14 functions). `pnpm test:coverage` failed once before this run with
  `agent pack mismatch` while another session edited
  `packages/bizsim-pack/src/client/*` mid-suite; the failing file
  (`tests/lib/gates/iteration-binding.test.mjs`, 7 pass) was green in isolation
  and the full re-run passed.
- 未执行的检查: none for this change's face. The pack gates
  (`pack-artifact`, `pack-install`) were not run — `verify:fast` skips them and
  this change touches no pack file.

## Deviation Register

- deviation: the keyword branch gained a quoted-reference guard (D2b) after its
  first run red this change's own task 1.3, which describes the fixture rather
  than claiming it did not run. Basis: a quoted phrase is a reference; the change
  was not landed and the fixture that proves the guard is in this change. No
  format change, no new field, no retroactive re-grade.
