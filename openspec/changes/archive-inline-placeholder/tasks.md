# Tasks

## 1. Placeholder

- [ ] 1.1 Red: `tests/checks/repo-gates.test.mjs` :: `an archive inline placeholder is not a card pointer`
- [ ] 1.2 Skip a token containing `...` in the archive inline pass
- [ ] 1.3 State the placeholder rule in `_backlog/AGENTS.md`
- [ ] 1.4 Regenerate the suite census for the new repo-gates case

## 2. Sighting

- [ ] 2.1 Real entry: run the BUG-094 reproduction script; it reports the placeholder before the fix and 0 after
- [ ] 2.2 Falsifier: remove the `...` skip; the named test goes red; restore

## 3. Landing

- [ ] 3.1 `pnpm backlog:prove-red BUG-094-archive-inline-placeholder`; record RED/GREEN
- [ ] 3.2 `pnpm test:checks`, `pnpm openspec:check`, `pnpm verify:fast`

## Delivery Record

- 外部行为: an ellipsis `_backlog/...` placeholder in an archived issue/bug card is skipped by `docs-links`; a real missing inline card pointer still reports, and followed/historical paths stay green.
- 影响面: `checks/gates/docs-links.mjs`, `tests/checks/repo-gates.test.mjs`, `_backlog/AGENTS.md`, `checks/test/suite-census.json`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: the placeholder reproduction (RED before the skip, 0 after); the new repo-gates case (RED before, GREEN after); the reverse patch; `pnpm backlog:prove-red BUG-094-archive-inline-placeholder`; `pnpm test:checks`; `pnpm openspec:check`; `pnpm verify:fast`
- 证据坐标: `tests/checks/repo-gates.test.mjs` :: `an archive inline placeholder is not a card pointer`; the BUG-094 reproduction; prove-red output
- 先红检查: the inline pass matched `_backlog/issues/...` and reported it as missing; the new case failed with `expected: false, actual: true`. The reverse patch removes the `...` skip and the named test fails.
- 未执行的检查: full `pnpm verify` (pack-install); no L1-L4 face.

## Deviation Register

- none: no deviation
