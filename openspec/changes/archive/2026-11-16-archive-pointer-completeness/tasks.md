# Tasks

## 1. Markdown `../_archive`

- [x] 1.1 Red: `tests/checks/repo-gates.test.mjs` :: `a stale ../_archive pointer is reported`
- [x] 1.2 Accept `_archive` in the Markdown pool predicate; fix the three pointers

## 2. Inline card pointers

- [x] 2.1 Red: `tests/checks/repo-gates.test.mjs` :: `an archive inline card pointer follows its archived target`
- [x] 2.2 Resolve inline `_backlog/...` card pointers in archived issue/bug cards, following the `_archive` counterpart; keep research materials and historical `tests/...` exempt
- [x] 2.3 State the syntax-independent rule in `_backlog/AGENTS.md`

## 3. Sighting

- [x] 3.1 Real entry: run the two probes against the real archive; the stale `../_archive` count goes to 0 and the inline pointers follow; `checkDocsLinks` stays green
- [x] 3.2 Falsifier: drop `_archive` from the predicate / remove the inline pass; each named test goes red; restore

## 4. Landing

- [x] 4.1 `pnpm backlog:prove-red` for BUG-089 and BUG-091; record each RED/GREEN
- [x] 4.2 `pnpm test:checks`, `pnpm openspec:check`, `pnpm verify:fast`

## Delivery Record

- 外部行为: `docs-links` reports a stale Markdown `../_archive` card pointer and a missing inline `_backlog/...` card pointer, while following an inline pointer to its archived target and leaving historical test/source paths exempt.
- 影响面: `checks/gates/docs-links.mjs`, `tests/checks/repo-gates.test.mjs`, `_backlog/AGENTS.md`, `_backlog/_archive/bugs/BUG-015-h0-run-language-not-following-ui.md`, `_backlog/_archive/bugs/BUG-021-run-settings-entry-label-static.md`, `_backlog/_archive/bugs/BUG-051-utc-date-in-cards.md`, `_backlog/_archive/issues/2026-10-23-cockpit-v2-decision-surface.md`, `_backlog/_archive/issues/2026-10-23-cockpit-projection-ui.md`, `_backlog/_archive/issues/2026-11-13-unrun-proof-closeout.md`, `_backlog/_archive/issues/2026-11-14-decision-ledger-routing.md`, `_backlog/_archive/issues/2026-11-14-governance-and-grammar-ratchet.md`, `_backlog/_archive/issues/2026-11-15-test-tree-carrier-migration.md`, `checks/test/suite-census.json`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: the two new repo-gates cases (RED before the predicate/inline pass, GREEN after); each card's reverse patch re-ran its named test RED and the restored tree GREEN; with the new predicate enabled the real tree exposed 23 archive-pointer shapes; the 14 stale `../_archive` pointers across nine archived issue/bug cards were corrected to `../<pool>/...`, inline scope was limited to issue/bug cards, and `checkDocsLinks(process.cwd())` now reports 0; the inline pass follows its archived target and leaves research materials/historical `tests/...` paths exempt; the census was updated for the two new repo-gates tests (`repo-gates` 30→32); `pnpm backlog:prove-red` for BUG-089/091 (RED then GREEN); `pnpm test:checks` (54 files); `pnpm openspec:check`; `pnpm verify:fast` (18 gates, pack skipped).
- 证据坐标: `tests/checks/repo-gates.test.mjs` :: `a stale ../_archive pointer is reported` / `an archive inline card pointer follows its archived target`; the real `checkDocsLinks` run; prove-red outputs.
- 先红检查: before the fix `checkDocsLinks` reported 0 errors for both shapes; each named test failed on the missing error (`expected: false, actual: true`). The reverse patches disable the `_archive` predicate / inline pass and each named test fails again.
- 未执行的检查: full `pnpm verify` (pack-install); no L1-L4 face.

## Deviation Register

- none: no deviation
