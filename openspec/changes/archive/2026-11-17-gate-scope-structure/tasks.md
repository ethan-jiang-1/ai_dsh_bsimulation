# Tasks

## 1. Red tests

- [x] 1.1 `tests/checks/gates/repo-gates.test.mjs` :: `a dead path in the tracked install manual is red` (BUG-099)
- [x] 1.2 `tests/checks/gates/openspec-flow.test.mjs` :: `a Delivery Record must name a modified release gate or release act` (BUG-100)
- [x] 1.3 `tests/contracts/doc-contract.spec.mjs` :: `the pack CHANGELOG names tests that exist` (BUG-102)

## 2. Implementation

- [x] 2.1 `checks/gates/docs-links.mjs`: discover carriers by exclusion (dot-directories and `node_modules`/`vendor`/`runtime`/`runs` skipped); a zero-carrier scan is red
- [x] 2.2 `checks/gates/openspec.mjs`: core impact = `CHARTER.md` + `packages/bizsim-pack/src/` + `checks/` + `tools/`; `isAllowedCoreDirPrefix` mirrors the face rule
- [x] 2.3 `packages/bizsim-pack/CHANGELOG.md`: the 0.5.4 evidence path names `tests/checks/release/tag-artifact.test.mjs`

## 3. Sighting

- [x] 3.1 Real entry: `pnpm verify` on the real tree stays green (`docs-links`, `openspec`); in a throwaway `git worktree`, a new top-level `probe-carrier.md` with a dead `checks/<gone>.mjs` token turns `docs-links` red; removing it restores green (the main tree is never written)
- [x] 3.2 Falsifier: restore the old `docs-links` roots list; `repo-gates.test.mjs :: a dead path in the tracked install manual is red` must go red; restore the fix

## 4. Landing

- [x] 4.1 `pnpm test:census` records the added cases
- [x] 4.2 `pnpm backlog:prove-red` for BUG-099/100/102; record RED then GREEN per card
- [x] 4.3 `pnpm test:checks`, `pnpm openspec:check`, `pnpm verify:fast`

## Delivery Record

- 外部行为: the link gate judges every live Markdown carrier by default (the tracked install manual and the pack CHANGELOG included), and a `Delivery Record.影响面` must name a modified release verdict or release act; the gates' scope is a class rule, not a path list that can omit a live member.
- 影响面: `checks/gates/docs-links.mjs`, `checks/gates/openspec.mjs`, `packages/bizsim-pack/CHANGELOG.md`, `tests/checks/gates/repo-gates.test.mjs`, `tests/checks/gates/openspec-flow.test.mjs`, `tests/contracts/doc-contract.spec.mjs`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `_dist/安装手册.md`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: the four new tests run by name before the fix (all red: the manual's dead path was green, the release gate/act omission returned `[]`, the pack CHANGELOG's test path did not resolve, and an empty carrier set passed); after the fix `node --test` on the three files (119 pass); `pnpm test:census` (174 suites; `repo-gates`, `openspec-flow`, and `doc-contract` case counts changed); `pnpm verify:fast` (19 gates PASS after the re-cut); `pnpm test:checks` (50 files, 393 tests, all pass after the re-cut); `pnpm backlog:prove-red` for BUG-099/100/102 (each RED then GREEN); a git-worktree sighting: a new top-level `probe-carrier.md` with a dead `checks/<gone>.mjs` token turns docs-links red and removing it restores green; a real-tree check that the manual and the pack CHANGELOG are carriers.
- 证据坐标: `tests/checks/gates/repo-gates.test.mjs` :: `a dead path in the tracked install manual is red`, `an empty carrier set is red, not a clean scan`; `tests/checks/gates/openspec-flow.test.mjs` :: `a Delivery Record must name a modified release gate or release act`; `tests/contracts/doc-contract.spec.mjs` :: `the pack CHANGELOG names tests that exist`.
- 先红检查: before the fix `checkDocsLinks` returned `ok: true` with `_dist/安装手册.md` naming a missing file (the manual was outside the roots list); `impactReconciliationErrors` returned `[]` for a modified `checks/release/artifact.mjs` and `tools/release/export-dist.mjs` (outside the core set); the real-tree changelog check failed with `the changelog names tests/checks/tag-artifact.test.mjs, which does not exist`. Each new test failed at its own assertion.
- 未执行的检查: full `pnpm verify` (including `pack-install`) is deferred to the branch close; no L1-L4 face (repository tooling only).

## Deviation Register

- none: no deviation; the pack CHANGELOG edit forced a `pnpm export-dist` re-cut, which is the documented artifact-lag cycle, not a scope change.
