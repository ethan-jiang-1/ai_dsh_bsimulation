# Tasks

## 1. Red test

- [x] 1.1 `tests/checks/release/artifact-clean.test.mjs` :: `a repo path in a command flag is red in a packed document`

## 2. Implementation

- [x] 2.1 `checks/release/artifact.mjs`: `REPO_ONLY_ANY` boundary class gains `=` and `:`

## 3. Sighting

- [x] 3.1 Real entry: `checkPackArtifact` stays green on the real pack; a fixture token `--out=docs/x.md` is an error
- [x] 3.2 Falsifier: restore the whitespace-only class; the named regression goes red

## 4. Landing

- [x] 4.1 `pnpm test:census`
- [x] 4.2 `pnpm backlog:prove-red BUG-129-artifact-packed-doc-flag`; record RED then GREEN
- [x] 4.3 `pnpm test:checks`, `pnpm test:spec`, `pnpm verify:fast`

## Delivery Record

- 外部行为: a shipped document that names a repository path after `=` or `:` in a backticked command (`--out=docs/x.md`, `--out: docs/x.md`) fails the artifact check like a prose claim; the URL exemption, pack-relative tokens, and diff-fence data stay clean.
- 影响面: `checks/release/artifact.mjs`, `tests/checks/release/artifact-clean.test.mjs`, `checks/test/suite-census.json`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: the new test run by name before the fix (red: the `=` flag was accepted); after the fix `node --test tests/checks/release/artifact-clean.test.mjs` (7 pass); `checkPackArtifact` green on the real pack (the two shipped documents have no flag-shaped repo path); `pnpm test:census` (174 suites); `pnpm test:checks` (50 files), `pnpm test:spec` (76 files); `pnpm verify:fast`; `pnpm backlog:prove-red BUG-129-artifact-packed-doc-flag`.
- 证据坐标: `tests/checks/release/artifact-clean.test.mjs` :: `a repo path in a command flag is red in a packed document`.
- 先红检查: before the fix `artifactViolations` returned `[]` for `Run \`bsim pack --out=docs/x.md\`` (the boundary before `docs/` is `=`); the test failed at its first `assert.match`.
- 未执行的检查: full `pnpm verify` (including `pack-install`) is deferred to the branch close; no L1-L4 face (predicate boundary).

## Deviation Register

- none: no deviation; the root list, the URL exemption, the token grammar, and the diff-fence rule are unchanged.
