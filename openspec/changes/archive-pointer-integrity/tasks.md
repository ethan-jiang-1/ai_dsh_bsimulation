# Tasks

## 1. Archive pointer gate

- [ ] 1.1 Red: `tests/checks/repo-gates.test.mjs` :: `archive card pointers resolve without re-checking historical test paths`
- [ ] 1.2 Add the link-only `../issues|bugs|research` archive pass to `checks/gates/docs-links.mjs`
- [ ] 1.3 State the archive-pointer rule and the historical-link exemption in `_backlog/AGENTS.md`

## 2. Pointers

- [ ] 2.1 Fix the three `../issues/...` pointers in BUG-014/BUG-022/BUG-025 to `../../issues/...`
- [ ] 2.2 Fix the five `../research/...` pointers in the two archived issue cards to `../../research/...`

## 3. Sighting

- [ ] 3.1 Real entry: run `node --test tests/checks/repo-gates.test.mjs` and the BUG-083 reproduction script; the stale count goes from 8 to 0 and the gate stays green
- [ ] 3.2 Falsifier: remove the archive pass; the named test must go red; restore the fix

## 4. Landing

- [ ] 4.1 `pnpm backlog:prove-red BUG-083-archive-links-broken-after-move`; record RED/GREEN
- [ ] 4.2 `pnpm test:checks`, `pnpm openspec:check`, `pnpm verify:fast`

## Delivery Record

- 外部行为: `docs-links` rejects a broken archived `../issues|bugs|research/...` pointer when its pre-move location resolves to a live card; the eight archived pointers resolve, while the archive's historical source/test links and inline paths stay exempt.
- 影响面: `checks/gates/docs-links.mjs`, `tests/checks/repo-gates.test.mjs`, `_backlog/AGENTS.md`, `_backlog/_archive/bugs/BUG-014-h0-bind-needs-working-directory.md`, `_backlog/_archive/bugs/BUG-022-session-binding-steals-run.md`, `_backlog/_archive/bugs/BUG-025-settings-locale-retry-after-unmount.md`, `_backlog/_archive/issues/2026-11-14-governance-and-grammar-ratchet.md`, `_backlog/_archive/issues/2026-11-15-lib-group-vocabulary.md`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: the new repo-gates test (RED before the archive pass, GREEN after); `pnpm backlog:prove-red BUG-083-archive-links-broken-after-move`; `pnpm test:checks`; `pnpm openspec:check`; `pnpm verify:fast`
- 证据坐标: `tests/checks/repo-gates.test.mjs` :: `archive card pointers resolve without re-checking historical test paths`; the BUG-083 reproduction script (`stale=0`); prove-red output
- 先红检查: `checkDocsLinks` returned no error for the stale `../issues` pointer because it skips `_backlog/_archive`; the new test's `expectError` failed. After the fix the live pointer and the historical inline path stay green.
- 未执行的检查: full `pnpm verify` (pack-install); no L1-L4 face.

## Deviation Register

- none: no deviation
