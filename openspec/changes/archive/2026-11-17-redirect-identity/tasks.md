# Tasks

## 1. Red tests

- [x] 1.1 `tests/checks/gates/surface.test.mjs` :: `a redirect row must point at the retired entry's current product, not any existing file`
- [x] 1.2 `tests/checks/gates/surface.test.mjs` :: `a renamed redirect target must declare its successor command`
- [x] 1.3 `tests/checks/gates/surface.test.mjs`: `validRoot()` keeps each row's type and basename, so the fixture itself satisfies the new rule

## 2. Implementation

- [x] 2.1 `checks/gates/surface.mjs`: parse the current-path cell as path + note; directory row → directory, file row → file with the same basename; a declared replacement must name a live `pnpm <script>`
- [x] 2.2 `docs/surface-redirects.md`: state the move-vs-replacement rule and rewrite the `tools/openspec/<status-audit>.mjs` row as a declared replacement naming `pnpm openspec:check`

## 3. Sighting

- [x] 3.1 Real entry: `pnpm verify` on the real tree stays green; a worktree copy with `dev/` redirected to `tools/README.md` turns `surface` red
- [x] 3.2 Falsifier: restore the existence-only `to` check; the named regression goes red; restore the fix

## 4. Landing

- [x] 4.1 `pnpm test:census` records the added cases
- [x] 4.2 `pnpm backlog:prove-red BUG-101-surface-redirect-identity`; record RED then GREEN
- [x] 4.3 `pnpm test:checks`, `pnpm openspec:check`, `pnpm verify:fast`

## Delivery Record

- 外部行为: a redirect row names the retired path's current product — a directory row a directory, a file row a file with the retired name, or a declared replacement naming a live `pnpm <script>`; the live status-audit row now tells the reader `pnpm openspec:check` instead of a module with no CLI.
- 影响面: `checks/gates/surface.mjs`, `docs/surface-redirects.md`, `tests/checks/gates/surface.test.mjs`, `checks/test/suite-census.json`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: the two new tests run by name before the fix (both red with `true !== false`: the gate returned ok); after the fix `node --test tests/checks/gates/surface.test.mjs` (49 pass); `pnpm test:census` (174 suites; surface case count changed); `pnpm test:checks` (50 files, all pass); `pnpm verify:fast`; `pnpm backlog:prove-red BUG-101-surface-redirect-identity`; a git-worktree sighting (`dev/` → `tools/README.md` turns `surface` red).
- 证据坐标: `tests/checks/gates/surface.test.mjs` :: `a redirect row must point at the retired entry's current product, not any existing file`, `a renamed redirect target must declare its successor command`.
- 先红检查: before the fix `checkSurface` returned `{ ok: true }` for `dev/` → `tools/README.md` (wrong kind), for `checks/release/<dirty-guard>.mjs` → `moved/checks_release/other.mjs` (wrong name), and for a declared replacement naming `pnpm nope:check` (dead script). Each new test failed at its first `expectError` (`true !== false`).
- 未执行的检查: full `pnpm verify` (including `pack-install`) is deferred to the branch close; no L1-L4 face (repository tooling only).

## Deviation Register

- none: no deviation; the ledger row gained a note in its current-path cell (two-column table kept), and the fixture's target shape changed with the rule.
