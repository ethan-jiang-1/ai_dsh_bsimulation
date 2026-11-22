# Tasks

## 1. One diagnosis per brief state

- [ ] 1.1 Red: `tests/lib/gates/brief.e2e.mjs` :: `the brief gate does not call an unreadable brief missing`
- [ ] 1.2 `checkBrief` adds the missing line only when there are no read errors
- [ ] 1.3 Add the `docs/spec-trace.md` row before the archive (the requirement merges then)
- [ ] 1.4 Update `checks/test/suite-census.json`

## 2. Sighting

- [ ] 2.1 Real entry: `bsim check <case> --gate brief` on `DECISION.json = null` reports one unreadable
  line; an absent brief still reports missing; a field-invalid brief is unchanged
- [ ] 2.2 Falsifier: restore the unconditional missing line; the named regression goes red

## Delivery Record

- 外部行为: the brief gate reports an unreadable brief (invalid/parse failure) as unreadable and an absent brief as missing, never both; the field-invalid and legacy paths are unchanged.
- 影响面: `packages/bizsim-pack/src/lib/gates/brief.mjs`, `tests/lib/gates/brief.e2e.mjs`, `docs/spec-trace.md`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `_dist/安装手册.md`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: red/green and `prove-red` recorded after the fix
- 证据坐标: `tests/lib/gates/brief.e2e.mjs` :: `the brief gate does not call an unreadable brief missing`
- 先红检查: the gate prints both the unreadable and the missing line
- 未执行的检查: none

## Deviation Register

- none: no deviation
