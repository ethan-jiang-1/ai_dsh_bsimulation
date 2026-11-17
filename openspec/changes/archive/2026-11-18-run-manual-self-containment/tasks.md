# Tasks

## 1. Red tests

- [x] 1.1 `tests/contracts/doc-contract.spec.mjs` :: `the run manual does not instruct the model to use _backlog cards or red tests`
- [x] 1.2 `tests/contracts/doc-contract.spec.mjs` :: `the run manual cites only case-local or pack-local references`
- [x] 1.3 `tests/contracts/doc-contract.spec.mjs` :: `the run manual names only installed or run-local bsim branches`

## 2. Implementation

- [x] 2.1 `reference/OPERATIONS.md`: feedback → `human/FEEDBACK.md` + journal; drop the card/red-test step
- [x] 2.2 `reference/method-library.md`: a missing method is a feedback/journal gap
- [x] 2.3 `reference/PHASES.md`: gate authority = the installed pack's `check.mjs` + `state.json`
- [x] 2.4 the three branch lists (`scaffold/AGENTS.md`, run `README.md`, `reference/OPERATIONS.md`) name `BSIM_PACK` → installed profile → `PATH`

## 3. Sighting

- [x] 3.1 Real entry: `bsim init` a throwaway case and `grep -R '_backlog\|docs/design\|repository copy' <case>/reference` is empty while `human/FEEDBACK.md` and `state.json` references remain
- [x] 3.2 Falsifier: restore the `_backlog` sentence; the named regression goes red

## 4. Landing

- [x] 4.1 `pnpm test:census` records the added cases
- [x] 4.2 `pnpm backlog:prove-red` for BUG-109/110/111; record RED then GREEN per card
- [x] 4.3 `pnpm export-dist` re-cut; `pnpm test:checks`, `pnpm verify:fast`, `pnpm openspec:check`

## Delivery Record

- 外部行为: the run manual `bsim init` copies tells the model where feedback goes (`human/FEEDBACK.md` + journal), which code owns the gate table (the installed pack's `check.mjs` + `state.json`), and which resolver branches exist (`BSIM_PACK` → installed profile → `PATH`); it no longer names `_backlog`, `docs/design`, tests, or a repository copy.
- 影响面: `packages/bizsim-pack/scaffold/AGENTS.md`, `packages/bizsim-pack/scaffold/templates/run/README.md`, `packages/bizsim-pack/scaffold/templates/run/reference/OPERATIONS.md`, `packages/bizsim-pack/scaffold/templates/run/reference/method-library.md`, `packages/bizsim-pack/scaffold/templates/run/reference/PHASES.md`, `tests/contracts/doc-contract.spec.mjs`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `_dist/安装手册.md`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: the three new tests run by name before the fix (all red: `_backlog` instruction, `docs/design` citation, repository-copy branch); after the fix `node --test tests/contracts/doc-contract.spec.mjs` (24 pass); `pnpm test:census` (174 suites; doc-contract +3); `pnpm test:checks` (50 files) and `pnpm verify:fast` after the re-cut; `pnpm backlog:prove-red` for BUG-109/110/111; a real `bsim init` case grep (no `_backlog`/`docs/design`/repository copy in `reference/`).
- 证据坐标: `tests/contracts/doc-contract.spec.mjs` :: `the run manual does not instruct the model to use _backlog cards or red tests`, `the run manual cites only case-local or pack-local references`, `the run manual names only installed or run-local bsim branches`.
- 先红检查: before the fix the three tests failed on `OPERATIONS.md` (`_backlog`), `PHASES.md` (`docs/design/50-run-state.md`), and `scaffold/AGENTS.md` (`repo copy`) respectively; each failure named the offending file, and no assertion was loosened.
- 未执行的检查: full `pnpm verify` (including `pack-install`) is deferred to the branch close; no L1-L4 face (manual text and a contract test).

## Deviation Register

- none: no deviation; the pack text ships, so the 0.5.6 artifact is re-cut in a follow-up commit (version/tag unchanged).
