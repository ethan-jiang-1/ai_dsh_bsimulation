# Tasks

## 1. Red tests

- [x] 1.1 `tests/lib/run/state.e2e.mjs` :: `CURRENT.md must match every derived field, not only phase`
- [x] 1.2 `tests/lib/run/run-record.spec.mjs` :: `a v11 RUN_RECORD with a missing state version is not legacy`
- [x] 1.3 `tests/lib/run/bp-source.spec.mjs` :: `a present BP.source.json note must match state and stay relative`
- [x] 1.4 `tests/lib/run/run.spec.mjs` :: `duplicate D-IDs are rejected`

## 2. Implementation

- [x] 2.1 `src/lib/gates/structure.mjs`: every state-derived compass field is compared
- [x] 2.2 `src/lib/gates/structure.mjs`: `checkRecord` runs regardless of the state version
- [x] 2.3 `src/lib/gates/record.mjs`: a version-less state with a version-declaring record is an error
- [x] 2.4 `src/lib/gates/structure.mjs`: a present `BP.source.json` must match (`schema`, `sha256`, basename `name`)
- [x] 2.5 `src/lib/gates/assessment.mjs`: a duplicate `D-*` id is an error

## 3. Sighting

- [x] 3.1 Real entry: a valid run stays green; each mutated record fails its gate naming the field
- [x] 3.2 Falsifier: remove any one check; its named regression goes red

## 4. Landing

- [x] 4.1 `pnpm test:census`
- [x] 4.2 `pnpm backlog:prove-red` for BUG-142/143/153/154
- [x] 4.3 `pnpm test:spec`, `pnpm export-dist` re-cut, `pnpm verify:fast`

## Delivery Record

- 外部行为: `structure` now fails when any state-derived compass field (status, run_type, language, iteration, schema, active decision, active candidate) disagrees with `state.json`; a version-less state whose `RUN_RECORD.md` declares a version is not legacy and fails `record`/`structure`; a present `BP.source.json` must keep `schema: 1`, `sha256` equal to `bp_sha256`, and a basename `name`; `assessment` rejects a duplicated `D-*` id. A genuinely legacy run (no record, no note) and a correct run stay green.
- 影响面: `packages/bizsim-pack/src/lib/gates/structure.mjs`, `packages/bizsim-pack/src/lib/gates/record.mjs`, `packages/bizsim-pack/src/lib/gates/assessment.mjs`, `packages/bizsim-pack/src/lib/gates/final.mjs`, `packages/bizsim-pack/src/lib/check.mjs`, `tests/lib/run/state.e2e.mjs`, `tests/lib/run/run-record.spec.mjs`, `tests/lib/run/bp-source.spec.mjs`, `tests/lib/run/run.spec.mjs`, `tests/helpers/legacy.mjs`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `_dist/安装手册.md`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: the four tests run by name before the fix (all red: the compass drift, the downgrade, the tampered note, and the duplicate id all passed); after the fix the four files (52 tests) pass; `pnpm test:census` (174 suites); `pnpm test:spec` (76 files), `pnpm test:checks` (50 files; artifact lag only before the re-cut); `pnpm export-dist` re-cut; `pnpm verify:fast`; `pnpm backlog:prove-red` for BUG-142/143/153/154.
- 证据坐标: `tests/lib/run/state.e2e.mjs` :: `CURRENT.md must match every derived field, not only phase`; `tests/lib/run/run-record.spec.mjs` :: `a v11 RUN_RECORD with a missing state version is not legacy`; `tests/lib/run/bp-source.spec.mjs` :: `a present BP.source.json note must match state and stay relative`; `tests/lib/run/run.spec.mjs` :: `duplicate D-IDs are rejected`.
- 先红检查: before the fix the compass was checked for `- phase:` only, `runSchemaVersion` read a missing version as 0 so `record`/`structure` were filtered as legacy before reading the record, `BP.source.json` was never read by a gate, and the settlement map silently kept the last duplicate; each test failed at its first assertion.
- 未执行的检查: full `pnpm verify` (including `pack-install`) is deferred to the branch close; no L1-L4 face (record cross-checks).

## Review and corrections

The independent review found that a pre-field legacy compass would now fail on a missing line, that the final gate still resolved a duplicate register last-wins, and that the compass regression omitted `active_candidate`. All fixed: a version-less compass is compared only on the lines it carries; `final` reports a duplicate `D-*` id; the regression covers `active_candidate` and asserts the field name.

## Deviation Register

- deviation: the legacy fixture (`tests/helpers/legacy.mjs`) now regenerates `CURRENT.md` from its version-less state, because the compass check compares the schema field; a legacy bundle otherwise carries a stale `- schema: 11`.
