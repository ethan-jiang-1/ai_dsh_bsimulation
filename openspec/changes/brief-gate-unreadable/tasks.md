# Tasks

## 1. One diagnosis per brief state

- [x] 1.1 Red: `tests/lib/gates/brief.e2e.mjs` :: `the brief gate does not call an unreadable brief missing`
- [x] 1.2 `checkBrief` adds the missing line only when there are no read errors
- [x] 1.3 Add the `docs/spec-trace.md` row before the archive (the requirement merges then)
- [x] 1.4 Update `checks/test/suite-census.json`

## 2. Sighting

- [x] 2.1 Real entry: `bsim check <case> --gate brief` on `DECISION.json = null` reports one unreadable
  line; an absent brief still reports missing; a field-invalid brief is unchanged
- [x] 2.2 Falsifier: restore the unconditional missing line; the named regression goes red

## Delivery Record

- 外部行为: the brief gate reports an unreadable brief (invalid/parse failure) as unreadable and an absent brief as missing, never both; the field-invalid and legacy paths are unchanged.
- 影响面: `packages/bizsim-pack/src/lib/gates/brief.mjs`, `tests/lib/gates/brief.e2e.mjs`, `docs/spec-trace.md`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `_dist/安装手册.md`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: 先红：gate 同时报 “must contain a JSON object” 与 “is missing”；修复后 brief suite 31/31；缺失仍只报 missing、字段非法不变；`pnpm test` 全 lane 仅 release-record（重切后绿）。trace 行沿用既有 requirement 行（MODIFIED 不新增 requirement）。
- 证据坐标: `tests/lib/gates/brief.e2e.mjs` :: `the brief gate does not call an unreadable brief missing`
- 先红检查: the gate prints both the unreadable and the missing line
- 未执行的检查: none

## Deviation Register

- none: no deviation
