# Tasks

## 1. Red tests

- [x] 1.1 `tests/checks/gates/surface.test.mjs` :: `a directory redirect row names the directory's current product`
- [x] 1.2 `tests/checks/gates/surface.test.mjs` :: `a renamed redirect row names the successor command, not any pnpm script`

## 2. Implementation

- [x] 2.1 `checks/gates/surface.mjs`: pass the declared groups into the redirect check; a directory row's target must be a group or under one
- [x] 2.2 `checks/gates/surface.mjs`: a renamed file row's script closure (node entry + static relative imports) must include the target
- [x] 2.3 the fixture: directory rows land on a declared group; a renamed-row fixture with a real successor

## 3. Sighting

- [x] 3.1 Real entry: the repository's rows stay green (`dev/`→`tools/dev/`, `status-audit.mjs`→`pnpm openspec:check`); `dev/`→`tools/` and `pnpm test` as successor go red
- [x] 3.2 Falsifier: restore the existence-only check; both named regressions go red

## 4. Landing

- [x] 4.1 `pnpm test:census`
- [x] 4.2 `pnpm backlog:prove-red` for BUG-127/128; record RED then GREEN per card
- [x] 4.3 `pnpm test:checks`, `pnpm verify:fast`

## Delivery Record

- 外部行为: `pnpm verify` (surface) now fails a redirect row whose target is not the product — a directory row must land on a directory the contract declares as a group (a face root is not), and a renamed file row's `pnpm <script>` must reach the target through its static import closure (any defined script is not enough).
- 影响面: `checks/gates/surface.mjs`, `tests/checks/gates/surface.test.mjs`, `docs/surface-redirects.md`, `checks/test/suite-census.json`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: the two tests run by name before the fix (both red: `dev/`→`tools/` and a renamed row with `pnpm test` stayed green); after the fix both pass, the file's 53 tests pass; `pnpm test:census` (174 suites); `pnpm test:checks` (50 files); the repository's own rows stay green (`dev/`→`tools/dev/`, `status-audit.mjs`→`pnpm openspec:check` reaches `archive-status.mjs`); `pnpm verify:fast`; `pnpm backlog:prove-red` for BUG-127/128.
- 证据坐标: `tests/checks/gates/surface.test.mjs` :: `a directory redirect row names the directory's current product`, `a renamed redirect row names the successor command, not any pnpm script`.
- 先红检查: before the fix a directory row targeting the face root `tools/` and a renamed row naming `pnpm test` were both accepted (the old check tested `stat.isDirectory()` and `scripts[script]` existence); each test failed at its first `expectError`.
- 未执行的检查: full `pnpm verify` (including `pack-install`) is deferred to the branch close; no L1-L4 face (redirect ledger).

## Review and corrections

The independent review found the ledger doc understating the rule, the BUG-127 card's 先红 command naming the retired test title, the static-closure limitation undocumented, and no fixture for a target equal to a declared group. All fixed before archive: the doc states group membership and reach; the card names the current title; `scriptClosure` documents its static-only read; the directory test covers the equality branch.

## Deviation Register

- none: no deviation; the ledger's rows, the retired-prefix list, the same-basename rule, and the frozen-reference scan are unchanged.
