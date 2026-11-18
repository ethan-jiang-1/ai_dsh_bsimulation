# Tasks

## 1. Red test

- [x] 1.1 `tests/lib/host/host-credentials.spec.mjs` :: `quoted refs keys are inherited`

## 2. Implementation

- [x] 2.1 `packages/bizsim-pack/src/host/credentials.mjs`: `refsSectionNames` accepts quoted entry keys and a quoted `refs:` key
- [x] 2.2 the deployment delta: a quoted YAML key resolves like a bare one

## 3. Sighting

- [x] 3.1 Real entry: a fresh home inherits both quoted keys through the real provider
- [x] 3.2 Falsifier: restore the bare-key pattern; the named regression goes red

## 4. Landing

- [x] 4.1 `pnpm test:census`
- [x] 4.2 `pnpm backlog:prove-red BUG-148-credential-inherit-quoted-refs`; record RED then GREEN
- [x] 4.3 `pnpm test:spec`, `pnpm export-dist` re-cut, `pnpm verify:fast`

## Delivery Record

- 外部行为: a fresh home inherits credentials whose names the user's store writes as quoted YAML keys (`"DEEPSEEK_API_KEY":`, `'OPENROUTER_API_KEY':`) and when the section key itself is quoted (`"refs":`); the host provider resolves them exactly as bare keys, and the missing-only/records/one-way rules are unchanged.
- 影响面: `packages/bizsim-pack/src/host/credentials.mjs`, `tests/lib/host/host-credentials.spec.mjs`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `_dist/安装手册.md`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: the new test run by name before the fix (red: the fresh home did not resolve `DEEPSEEK_API_KEY` from a quoted key); after the fix the test passes and the file's 19 tests pass; `pnpm test:census` (174 suites); `pnpm test:spec` (76 files), `pnpm test:checks` (50 files; artifact lag only before the re-cut); `pnpm export-dist` re-cut; `pnpm verify:fast`; `pnpm backlog:prove-red BUG-148-credential-inherit-quoted-refs`.
- 证据坐标: `tests/lib/host/host-credentials.spec.mjs` :: `quoted refs keys are inherited`.
- 先红检查: before the fix `refsSectionNames` returned `[]` for the quoted document (its entry pattern starts with an unquoted `[A-Za-z_]`), so `inheritCredentials` copied nothing and the fresh home's `describe` stayed `configured:false`; the test failed on its first assertion.
- 未执行的检查: full `pnpm verify` (including `pack-install`) is deferred to the branch close; no L1-L4 face (candidate scan).

## Deviation Register

- none: no deviation; the host parser still reads the source, and the missing-only/records/one-way rules are untouched.
