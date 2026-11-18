# Tasks

## 1. Red tests

- [x] 1.1 `tests/lib/case/pack-id.spec.mjs` :: `the identity covers shipped dotfiles`
- [x] 1.2 `tests/checks/gates/terms.test.mjs` :: `a retired term in a shipped dot-directory is red`

## 2. Implementation

- [x] 2.1 `packages/bizsim-pack/src/lib/pack-id.mjs`: `walkPack` + `globToRegExp`; `shippedFiles` applies entries in order, dot entries included
- [x] 2.2 `checks/terms.mjs`: `packagedMarkdown` expands a glob via the same walk/match, so dot directories are scanned
- [x] 2.3 the distribution delta: identity covers dot-named shipped entries

## 3. Sighting

- [x] 3.1 Real entry: `packIdentity` moves when `src/.<probe>.mjs` is added and returns when removed; `checkTerms` reports `presets/.<hidden>/SKILL.md`
- [x] 3.2 Falsifier: restore the plain glob; both named regressions go red

## 4. Landing

- [x] 4.1 `pnpm test:census`
- [x] 4.2 `pnpm backlog:prove-red` for BUG-125/126; record RED then GREEN per card
- [x] 4.3 `pnpm test:spec`, `pnpm test:checks`, `pnpm export-dist` re-cut, `pnpm verify:fast`

## Delivery Record

- 外部行为: both shipped-tree scanners enumerate dot-named entries — adding/removing a dot file covered by `files` moves (or restores) `packIdentity`'s digests, and a retired word in a shipped dot-directory fails `checkTerms`; non-dot behavior is unchanged.
- 影响面: `packages/bizsim-pack/src/lib/pack-id.mjs`, `checks/terms.mjs`, `tests/lib/case/pack-id.spec.mjs`, `tests/checks/gates/terms.test.mjs`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `_dist/安装手册.md`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: the two tests run by name before the fix (both red: the digest did not move for `src/.<probe>.mjs`; the dot-directory skill was not scanned); after the fix both pass and their files (17 tests) pass; `pnpm test:census` (174 suites); `pnpm test:spec` (76 files), `pnpm test:checks` (50 files, artifact lag only before the re-cut); `pnpm export-dist` re-cut; `pnpm verify:fast`; `pnpm backlog:prove-red` for BUG-125/126.
- 证据坐标: `tests/lib/case/pack-id.spec.mjs` :: `the identity covers shipped dotfiles`; `tests/checks/gates/terms.test.mjs` :: `a retired term in a shipped dot-directory is red`.
- 先红检查: before the fix `packIdentity` was byte-identical with and without `src/.<probe>.mjs` (the walk skipped it), and `checkTerms` returned `ok:true` for `presets/.<hidden>/SKILL.md` holding a retired word; each test failed at its first assertion.
- 未执行的检查: full `pnpm verify` (including `pack-install`) is deferred to the branch close; no L1-L4 face (enumeration).

## Deviation Register

- none: no deviation; `files`, the digest split, the terms register, and the walkers' non-pack skips are unchanged.
