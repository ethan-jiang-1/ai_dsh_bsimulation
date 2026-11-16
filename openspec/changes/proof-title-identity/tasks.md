# Tasks

## 1. Proof title

- [x] 1.1 Red: `tests/contracts/spec-trace.spec.mjs` :: `a proof must name a real test title`
- [x] 1.2 Add `testTitles` / `proofTitleErrors` to `checks/gates/openspec.mjs`
- [x] 1.3 Use the shared checker in the trace test and `checkOpenSpec`
- [x] 1.4 State the exact-title rule in `docs/spec-trace.md`

## 2. Sighting

- [x] 2.1 Real entry: change one `docs/spec-trace.md` proof to `:: trace gate`; `pnpm openspec:check` and the trace test must go red; restore
- [x] 2.2 Falsifier: restore the substring `includes` check; the new test goes red; restore

## 3. Landing

- [x] 3.1 `pnpm backlog:prove-red BUG-090-spec-trace-substring-proof`; record RED/GREEN
- [x] 3.2 `pnpm test:spec`, `pnpm test:checks`, `pnpm openspec:check`, `pnpm verify:fast`

## Delivery Record

- 外部行为: a proof that names a substring, a comment, or a different title is rejected by both the trace test and `pnpm openspec:check`; an exact test title, `gate:`, and `human:` forms pass.
- 影响面: `checks/gates/openspec.mjs`, `tests/contracts/spec-trace.spec.mjs`, `docs/spec-trace.md`, `checks/test/suite-census.json`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: the new temp proof-title case (RED with the substring stub, GREEN with exact titles); the reverse patch (exact membership reverted to `includes`) re-ran it RED and the restored tree GREEN; the real doctored row `tests/lib/evidence/trace.spec.mjs :: trace gate` made the trace test fail and `pnpm openspec:check` exit 1, then restoring the row returned both to green; all 186 current rows name exact titles; `testTitles` ignores commented-out test calls and the `gate:`/`human:` forms pass; `pnpm test:spec` (66 files), `pnpm test:checks` (54 files), `pnpm backlog:prove-red BUG-090-spec-trace-substring-proof` (RED then GREEN), `pnpm openspec:check`, `pnpm verify:fast` (18 gates, pack skipped); the census was updated for the new trace test.
- 证据坐标: `tests/contracts/spec-trace.spec.mjs` :: `a proof must name a real test title`; the doctored-row sighting; prove-red output.
- 先红检查: with `read(file).includes`, a proof of `trace gate` passed and the new test failed because `proofTitleErrors` returned no error; the reverse patch restores the substring behavior. The doctored row independently showed the trace test and `pnpm openspec:check` red with `does not name an exact test title in tests/lib/evidence/trace.spec.mjs` before the fix.
- 未执行的检查: full `pnpm verify` (pack-install); no L1-L4 face.

## Deviation Register

- none: no deviation
