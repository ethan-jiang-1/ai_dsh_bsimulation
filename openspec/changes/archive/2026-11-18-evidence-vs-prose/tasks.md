# Tasks

## 1. Red test

- [x] 1.1 `tests/checks/gates/repo-gates.test.mjs` :: `a card's diff-fenced evidence patch is not resolved as prose`

## 2. Implementation

- [x] 2.1 `checks/gates/docs-links.mjs`: drop ```diff blocks before the link and inline-token scans; prose and other fences unchanged

## 3. Sighting

- [x] 3.1 Real entry: `pnpm verify` green with the install-guidance card whose reverse patch quotes `scaffold/AGENTS.md`; a broken prose link in the same card still red
- [x] 3.2 Falsifier: remove the exclusion; the named regression and the install-guidance card go red

## 4. Landing

- [x] 4.1 `pnpm test:census` records the added case
- [x] 4.2 `pnpm backlog:prove-red BUG-117-docs-links-diff-fence-prose`; record RED then GREEN
- [x] 4.3 `pnpm test:checks`, `pnpm verify:fast`, `pnpm openspec:check`

## Delivery Record

- 外部行为: `docs-links` no longer resolves links or inline paths inside a ```diff evidence block (a card's reverse patch is stored data, relative to the patched files); a broken link in the card's prose and a dead path in a ```sh example are still red.
- 影响面: `checks/gates/docs-links.mjs`, `tests/checks/gates/repo-gates.test.mjs`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `_dist/安装手册.md`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: the new test run by name before the fix (red: the patch-relative link `scaffold/AGENTS.md` was reported from the card's directory); after the review findings the stripper leaves an unclosed opener as prose and handles `~~~diff`, both covered by the same test; after the fix `node --test tests/checks/gates/repo-gates.test.mjs` (41 pass), and the install-guidance card whose patch quotes that link passes `docs-links`; `pnpm test:census` (174 suites; repo-gates +1); `pnpm test:checks`, `pnpm verify:fast`; `pnpm backlog:prove-red BUG-117-docs-links-diff-fence-prose`.
- 证据坐标: `tests/checks/gates/repo-gates.test.mjs` :: `a card's diff-fenced evidence patch is not resolved as prose`.
- 先红检查: before the fix `checkDocsLinks` reported `missing scaffold/AGENTS.md` for the link inside the ```diff block (resolved from `_backlog/bugs/`), while the prose link and the ```sh example were already red; the new test failed on its first `deepEqual` (actual: the patch-relative link).
- 未执行的检查: full `pnpm verify` (including `pack-install`) is deferred to the branch close; no L1-L4 face (the link gate's scan scope).

## Deviation Register

- window note: the `install-guidance` change's release re-cut landed in this change's working-tree window (its reverse patch needed this fix); the manifest and manual are listed above so the window reconciles, and they belong to that change.
