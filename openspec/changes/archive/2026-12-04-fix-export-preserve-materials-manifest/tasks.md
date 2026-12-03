# Tasks

## 1. Fix & regression proof

- [x] 1.1 Add failing red regression test `exportCase and importCase preserve input/materials/manifest.json while still excluding stray root manifest.json` in `tests/lib/case/case-export.spec.mjs`
- [x] 1.2 Scope `manifest.json` exclusion in `packages/bizsim-pack/src/lib/case-export.mjs` to root-level `file.path !== MANIFEST_NAME`
- [x] 1.3 Sync `checks/test/suite-census.json`, commit fix, record `## 红绿证据`, and verify `pnpm backlog:prove-red BUG-432-export-drops-materials-manifest` RED -> GREEN
- [x] 1.4 Independent read-only review and archive

## Delivery Record

- 外部行为: `bsim export` / `bsim import` now preserves `input/materials/manifest.json` verbatim with SHA-256 verification while still excluding any stray root-level `manifest.json`.
- 影响面: `packages/bizsim-pack/src/lib/case-export.mjs`, `tests/lib/case/case-export.spec.mjs`, `checks/test/suite-census.json`, `packages/bizsim-pack/src/client/registration.mjs`, `packages/bizsim-pack/client/client.js`
- 验收面: L0
- 失败类: archive round-trip data loss (basename vs root-path exclusion collision)
- 选层理由: deterministic unit test in `tests/lib/case/case-export.spec.mjs` plus `tests/cli/export.e2e.mjs` cover exact tar manifest & round-trip behavior
- 台阶: unit/lib (.spec.mjs) + CLI (.e2e.mjs)
- 证据等级: deterministic test
- 实际跑了什么: `node --test tests/lib/case/case-export.spec.mjs tests/cli/export.e2e.mjs`, `pnpm backlog:prove-red BUG-432-export-drops-materials-manifest` (RED->GREEN), independent read-only review (`subagent:d05d00ea-e056-435d-a926-f950d1160061` APPROVE)
- 证据坐标: `tests/lib/case/case-export.spec.mjs#L233-L270`
- 先红检查: Confirmed RED (`exported manifest must include input/materials/manifest.json`) before fix and under `prove-red`
- 未执行的检查: none

## Deviation Register

- sibling-wave overlap: `registration.mjs`/`client.js` (Change 1 live-GUI Cordis follow-up) shared commit `c2dbd2f9`; Change 3 owns only `case-export.mjs`.
