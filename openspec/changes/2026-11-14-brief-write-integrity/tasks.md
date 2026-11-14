# Tasks

## 1. Write preflight

- [x] 1.1 Red: `tests/cli/commands.spec.mjs` :: `a failed FINAL write leaves ASSESSMENT and DECISION.json unchanged`
- [x] 1.2 Red: `brief --write refuses a symlinked target`
- [x] 1.3 Preflight regular, in-case, writable targets before any read/write

## 2. Atomic commit

- [x] 2.1 Stage ASSESSMENT/FINAL/DECISION.json in temp files and rename together
- [x] 2.2 Restore previous bytes on a failed commit; no digest is written

## 3. Landing

- [x] 3.1 `pnpm backlog:prove-red` for BUG-070 and BUG-071; record RED/GREEN
- [x] 3.2 `pnpm test`, `pnpm verify:fast`

## Delivery Record

- 外部行为: A read-only FINAL or a symlinked target makes `brief --write` fail before any document changes; a normal write updates ASSESSMENT, FINAL, and DECISION.json together.
- 影响面: `src/lib/brief-render.mjs`, `tests/cli/commands.spec.mjs`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: the two new tests (RED before the fix); `pnpm backlog:prove-red` for BUG-070/071 (RED then GREEN); `pnpm test:spec`; `pnpm test`; `pnpm verify:fast`
- 证据坐标: `tests/cli/commands.spec.mjs` :: `a failed FINAL write leaves ASSESSMENT and DECISION.json unchanged` / `brief --write refuses a symlinked target`; prove-red outputs
- 先红检查: both tests failed before the preflight/transaction (ASSESSMENT changed; outside file written); each reverse patch re-ran through prove-red and failed again
- 未执行的检查: full `pnpm verify` (pack-install) was not run

## Deviation Register

- none: no deviation
