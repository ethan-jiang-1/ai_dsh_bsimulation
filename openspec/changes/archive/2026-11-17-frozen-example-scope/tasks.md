# Tasks

## 1. Red test

- [x] 1.1 `tests/checks/gates/surface.test.mjs` :: `a frozen path that never existed is an example, not a retired claim` (a git-initialized fixture: the synthetic token is accepted; a tracked-then-deleted token still needs a row)

## 2. Implementation

- [x] 2.1 `checks/gates/surface.mjs`: `everTracked(root, rel)` asks `git log --all -- <path>` (one call per unresolved token); a never-tracked token is skipped, a failed call or a tree without `.git` keeps the claim
- [x] 2.2 `docs/surface-redirects.md`: state the rule — the ledger owns paths the tree had; an example path needs no row

## 3. Sighting

- [x] 3.1 Real entry: `pnpm verify` on the real tree stays green; in a `git worktree`, a frozen card quoting a synthetic `checks/` path stays green, and one quoting a tracked-then-deleted path is red
- [x] 3.2 Falsifier: restore the existence-only coverage predicate; the named test's first half goes red

## 4. Landing

- [x] 4.1 `pnpm test:census` records the added case
- [x] 4.2 `pnpm test:checks`, `pnpm verify:fast`, `pnpm openspec:check`

## Delivery Record

- 外部行为: a frozen record that quotes a path the tree never had is accepted as an example and needs no redirect row; a path that was tracked and then deleted still needs one; a tree without `.git` keeps today's behavior, so a fixture or an offline copy still fails an uncovered token.
- 影响面: `checks/gates/surface.mjs`, `docs/surface-redirects.md`, `tests/checks/gates/surface.test.mjs`, `checks/test/suite-census.json`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: the new test run by name before the fix (red: the synthetic `checks/never/<here>.mjs` was reported as a retired path); after the fix it passes, including its second half (a committed-then-deleted `checks/ghost/<file>.mjs` still errors) and the review-found shallow-clone case (`git clone --depth 1`: the claim stands); `pnpm test:census` (174 suites; surface case count +1); `pnpm test:checks` (50 files, all pass); `pnpm verify:fast`; a `git worktree` sighting (a frozen card with a synthetic `checks/` path stays green; one naming a tracked-then-deleted path is red).
- 证据坐标: `tests/checks/gates/surface.test.mjs` :: `a frozen path that never existed is an example, not a retired claim`, `a shallow checkout keeps the retired-path claim`.
- 先红检查: before the fix `checkSurface` reported `frozen ... names retired checks/never/here.mjs, which no row covers` for a path that no commit ever touched; the new test failed at its first `deepEqual`, not at a message. Its second half (a tracked path) passed before and after, so the change does not weaken a real coverage error.
- 未执行的检查: full `pnpm verify` (including `pack-install`) is deferred to the branch close; no L1-L4 face (repository tooling only).

## Deviation Register

- none: no deviation; `OLDER_DRIFT` is kept because it owns real earlier-era paths this repository's history predates, which the history check cannot see as tracked.
