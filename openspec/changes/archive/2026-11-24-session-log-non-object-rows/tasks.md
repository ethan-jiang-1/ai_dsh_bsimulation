# Tasks

## 1. Regression test and fix

- [x] 1.1 Write failing regression `skips non-object JSONL rows such as null, scalars, and arrays without crashing` in `tests/lib/evidence/session-log.spec.mjs` and observe RED
- [x] 1.2 Skip non-object parsed rows in `forEachSessionEvent` and `firstSessionEvent` inside `packages/bizsim-pack/src/lib/session-log.mjs`
- [x] 1.3 Update `checks/test/suite-census.json`, run `pnpm backlog:prove-red BUG-241-session-log-crashes-on-non-object-jsonl-row`, and re-cut `0.5.6`

## 2. Sighting

- [x] 2.1 Real entry: `summarizeSessionLog`, `sessionTimeline`, and `findSessionEvent` against JSONL with `null`, scalar, and array lines
- [x] 2.2 Falsifier: reverse patch in `BUG-241` causes `session-log.spec.mjs` regression to fail

## Delivery Record

- 外部行为: `forEachSessionEvent`、`summarizeSessionLog`、`sessionTimeline`、`findSessionEvent` 遇 JSONL 非对象行（`null`、标量、数组）时安全跳过并计入 `skippedLines`，不再抛 `TypeError`
- 影响面: `packages/bizsim-pack/src/lib/session-log.mjs`, `tests/lib/evidence/session-log.spec.mjs`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `_dist/安装手册.md`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: `node --test tests/lib/evidence/*.spec.mjs`, `pnpm test:census`, `pnpm typecheck`, `pnpm verify:fast`, `pnpm backlog:prove-red BUG-241-session-log-crashes-on-non-object-jsonl-row`
- 证据坐标: `tests/lib/evidence/session-log.spec.mjs` :: `skips non-object JSONL rows such as null, scalars, and arrays without crashing`
- 先红检查: `node --test --test-name-pattern="skips non-object JSONL rows such as null, scalars, and arrays without crashing" tests/lib/evidence/session-log.spec.mjs` -> FAIL (`TypeError: Cannot read properties of null (reading 'type')`)
- 未执行的检查: none

## Deviation Register

- none: scoped to `BUG-241` in `packages/bizsim-pack/src/lib/session-log.mjs`
