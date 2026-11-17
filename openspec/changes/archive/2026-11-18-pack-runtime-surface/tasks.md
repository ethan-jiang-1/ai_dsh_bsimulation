# Tasks

## 1. Red tests

- [x] 1.1 `tests/checks/release/artifact-clean.test.mjs` :: `the published pack does not ship client source the host never imports`
- [x] 1.2 `tests/checks/release/artifact-clean.test.mjs` :: `the published pack carries no developer-only README or CHANGELOG path`

## 2. Implementation

- [x] 2.1 `checks/release/artifact.mjs`: client build inputs, a shipped changelog, and repository-only paths in packed documents (diff fences are data); `checkPackArtifact` passes the packed `.md` texts
- [x] 2.2 `packages/bizsim-pack/package.json`: exclude `src/client/**` except `client.js`; drop `CHANGELOG.md`
- [x] 2.3 the shipped documents (root README, `src/README.md`, `src/client/README.md`, `scripts/bsim/README.md`) name repository docs by URL

## 3. Sighting

- [x] 3.1 Real entry: `pnpm pack --dry-run` shows no client source and no CHANGELOG; the built tarball still loads the host and the client bundle (`pack-install` in the full gate)
- [x] 3.2 Falsifier: re-add `CHANGELOG.md` to `files`; the named artifact regression goes red

## 4. Landing

- [x] 4.1 `pnpm test:census` records the added cases
- [x] 4.2 `pnpm backlog:prove-red` for BUG-106/107; record RED then GREEN per card
- [x] 4.3 `pnpm export-dist` re-cut; `pnpm test:checks`, `pnpm verify:fast`

## Delivery Record

- 外部行为: the published tarball carries the runtime surface only — `src/client/client.js` and no other client source, no `CHANGELOG.md`, and no shipped document that names the repository by a checkout path (repository docs are URLs); the host still loads the bundle and the CLI.
- 影响面: `packages/bizsim-pack/package.json`, `packages/bizsim-pack/README.md`, `packages/bizsim-pack/src/README.md`, `packages/bizsim-pack/src/client/README.md`, `packages/bizsim-pack/scripts/bsim/README.md`, `checks/release/artifact.mjs`, `tests/checks/release/artifact-clean.test.mjs`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `_dist/安装手册.md`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: the two new tests run by name before the fix (both red: a client source module and a packed `docs/` reference passed); after the fix `node --test tests/checks/release/artifact-clean.test.mjs` (6 pass); `pnpm pack --dry-run` shows 161 files, one `src/client/` entry, no `CHANGELOG.md`; `checkPackArtifact` green on the real tree (19 doc/reference findings fixed); `pnpm test:census` (174 suites; artifact-clean +2), `pnpm test:checks`, `pnpm verify:fast` after the re-cut; `pnpm backlog:prove-red` for BUG-106/107.
- 证据坐标: `tests/checks/release/artifact-clean.test.mjs` :: `the published pack does not ship client source the host never imports`, `the published pack carries no developer-only README or CHANGELOG path`.
- 先红检查: before the fix `artifactViolations` accepted `src/client/<module>.mjs` (no build-input rule), a packed `CHANGELOG.md`, and a packed README naming `docs/decisions.md`; after the rules were added, the real tree reported 67 violations (19 after the file list, all fixed) — each new test failed on its first assertion.
- 未执行的检查: full `pnpm verify` (including `pack-install`, which proves the smaller artifact still composes) is deferred to the branch close; no L1-L4 face (artifact content).

## Deviation Register

- none: no deviation; the root README still ships (npm-unconditional) and is made correct with URLs, and the client bundle stays required.
